import { componentUniqueNameAliases } from "../../../config/shared/componentNames.js";
import primeTiers from "../../data/primeTiers.json";
import {
  calculateOwnedRelicCompletion,
  buildOwnedRelicPools,
  componentMatcher,
  matchingComponentIndex,
  missingMasteryComponents,
  type MasteryRoadmapSourceItem,
} from "../masteryRoadmap.js";
import { rewardNeedReason, type RewardNeedContext, type RewardNeedReason } from "./rewardNeed.js";
import { QUALITY_MODES } from "./relicConstants.js";
import type { ComponentInfo } from "../../types/inventory.js";
import type {
  OwnedCounts,
  RelicDatabase,
  RelicGroup,
  RelicQuality,
  RelicReward,
} from "../../types/relics.js";

export type PrimeTier = "must" | "S" | "A" | "B" | "?";

/** Void Traces a refinement costs in total, from an intact relic. */
const REFINE_TRACE_COST: Record<RelicQuality, number> = {
  intact: 0,
  exceptional: 25,
  flawless: 50,
  radiant: 100,
};

const TIER_WEIGHT: Record<PrimeTier, number> = { must: 6, S: 4, A: 2.5, B: 1.4, "?": 1 };
const TIER_ORDER: PrimeTier[] = ["must", "S", "A", "B", "?"];

/** A radiant refine must at least add this many points of drop chance, or the
 *  traces buy nothing (a radiant common is worse than an intact one). */
const MIN_REFINE_GAIN = 3;

const tierTable = primeTiers.tiers as Record<string, string>;

/** The shipped tier, or "must" when the player starred the item themselves. */
export function primeTierOf(
  itemName: string,
  mustHave: ReadonlySet<string> = new Set(),
): PrimeTier {
  if (mustHave.has(itemName)) return "must";
  const raw = tierTable[itemName];
  return raw === "S" || raw === "A" || raw === "B" ? raw : "?";
}

export function primeTierRank(tier: PrimeTier): number {
  return TIER_ORDER.indexOf(tier);
}

export interface AdvisorItem extends MasteryRoadmapSourceItem {
  isPrime: boolean;
}

interface RelicOption {
  group: RelicGroup;
  ownedByQuality: Record<RelicQuality, number>;
  ownedTotal: number;
  /** The quality the player should open now, the best chance among owned ones. */
  openQuality: RelicQuality;
  openChance: number;
  /** Radiant chance for the same part; null when the relic has no radiant data. */
  radiantChance: number | null;
  /** Set when refining a copy to radiant pays off. */
  refine: { to: RelicQuality; traces: number; gain: number } | null;
}

/** Where a part stands: still to find, or already covered one way or another. */
export type PartPlanState = "missing" | "building" | "blueprint" | "owned";

export interface PartPlan {
  component: ComponentInfo;
  state: PartPlanState;
  /** Copies still to find; 0 once the part is covered. */
  missing: number;
  /** Relics to open for it; empty for a part that is already covered. */
  options: RelicOption[];
}

export interface SetTarget {
  item: AdvisorItem;
  tier: PrimeTier;
  score: number;
  partsTotal: number;
  partsMissing: number;
  /** Missing parts with no owned relic to open for them. */
  uncoveredParts: number;
  /** At least one missing part has an owned relic to open. */
  hasRelics: boolean;
  /** Chance the owned relics finish the set, one open each. */
  completionChance: number | null;
  parts: PartPlan[];
}

function isResourceComponent(component: ComponentInfo): boolean {
  return /^orokin cell$/i.test(component.name.trim());
}

export function hydrateAdvisorComponents(
  components: readonly ComponentInfo[],
  building: ReadonlySet<string>,
  blueprintHeld: (component: ComponentInfo) => boolean,
): ComponentInfo[] {
  return components.map((component) => ({
    ...component,
    building: component.uniqueName
      ? componentUniqueNameAliases(component.uniqueName).some((alias) => building.has(alias))
      : false,
    blueprintHeld: blueprintHeld(component),
  }));
}

function rewardChanceFor(
  group: RelicGroup,
  quality: RelicQuality,
  matchesPart: (reward: RelicReward) => boolean,
): number {
  const rewards = group.qualities[quality]?.rewards ?? [];
  return rewards.filter(matchesPart).reduce((sum, reward) => sum + reward.chance, 0);
}

function planOptions(
  relicDb: RelicDatabase,
  ownedCounts: OwnedCounts,
  matchesPart: (reward: RelicReward) => boolean,
): RelicOption[] {
  const options: RelicOption[] = [];
  for (const [groupKey, owned] of Object.entries(ownedCounts)) {
    const group = relicDb.groups[groupKey];
    if (!group) continue;
    const ownedQualities = QUALITY_MODES.filter((quality) => (owned[quality] ?? 0) > 0);
    if (ownedQualities.length === 0) continue;

    let best: { quality: RelicQuality; chance: number } | null = null;
    for (const quality of ownedQualities) {
      const chance = rewardChanceFor(group, quality, matchesPart);
      if (chance > 0 && (!best || chance > best.chance)) best = { quality, chance };
    }
    if (!best) continue;

    const radiant = group.qualities.radiant ? rewardChanceFor(group, "radiant", matchesPart) : null;
    const gain = radiant != null ? radiant - best.chance : 0;
    const canRefine = best.quality !== "radiant" && radiant != null && gain >= MIN_REFINE_GAIN;
    options.push({
      group,
      ownedByQuality: { ...owned },
      ownedTotal: QUALITY_MODES.reduce((sum, quality) => sum + (owned[quality] ?? 0), 0),
      openQuality: best.quality,
      openChance: best.chance,
      radiantChance: radiant,
      refine: canRefine
        ? {
            to: "radiant",
            traces: REFINE_TRACE_COST.radiant - REFINE_TRACE_COST[best.quality],
            gain,
          }
        : null,
    });
  }
  return options.sort((a, b) => b.openChance - a.openChance || b.ownedTotal - a.ownedTotal);
}

function easeWeight(partsMissing: number): number {
  if (partsMissing <= 1) return 1;
  if (partsMissing === 2) return 0.7;
  if (partsMissing === 3) return 0.45;
  return 0.3;
}

/** Sets worth opening relics for, best first: tier and nearness to done both
 *  count, so a one-part S set outranks a four-part A set. */
export function buildRelicTargets(
  items: readonly AdvisorItem[],
  relicDb: RelicDatabase | null,
  ownedCounts: OwnedCounts,
  mustHave: ReadonlySet<string> = new Set(),
): SetTarget[] {
  if (!relicDb) return [];
  const pools = buildOwnedRelicPools(relicDb, ownedCounts);
  const targets: SetTarget[] = [];

  for (const source of items) {
    if (!source.isPrime) continue;
    // Orokin Cells are a resource every Warframe asks for, not a part to farm.
    const components = source.components.filter((component) => !isResourceComponent(component));
    if (components.length === 0) continue;
    if (source.status === "mastered" || source.owned || source.currentlyOwned) continue;
    const item: AdvisorItem = { ...source, components };

    const missing = missingMasteryComponents(item.components);
    if (missing.length === 0) continue;

    const missingBy = new Map(missing.map((entry) => [entry.component, entry.count]));
    const matchers = missing.map((entry) => componentMatcher(item, entry.component));
    const parts: PartPlan[] = item.components.map((component) => {
      const count = missingBy.get(component) ?? 0;
      if (count === 0) {
        const state: PartPlanState = component.blueprintHeld
          ? "blueprint"
          : component.building
            ? "building"
            : "owned";
        return { component, state, missing: 0, options: [] };
      }
      const index = missing.findIndex((entry) => entry.component === component);
      return {
        component,
        state: "missing",
        missing: count,
        options: planOptions(
          relicDb,
          ownedCounts,
          (reward) => matchingComponentIndex(reward, matchers) === index,
        ),
      };
    });
    // Parts still to find come first, covered ones close the list.
    parts.sort((a, b) => Number(b.missing > 0) - Number(a.missing > 0));

    const missingParts = parts.filter((part) => part.missing > 0);
    const coveredParts = missingParts.filter((part) => part.options.length > 0).length;

    const partsMissing = missing.reduce((sum, entry) => sum + entry.count, 0);
    const tier = primeTierOf(item.name, mustHave);
    const coverage = coveredParts / missingParts.length;
    const completion = coveredParts > 0 ? calculateOwnedRelicCompletion(item, pools) : null;

    targets.push({
      item,
      tier,
      score: TIER_WEIGHT[tier] * easeWeight(partsMissing) * (0.4 + 0.6 * coverage),
      partsTotal: components.reduce(
        (sum, component) => sum + Math.max(1, component.itemCount || 1),
        0,
      ),
      partsMissing,
      uncoveredParts: missingParts.length - coveredParts,
      hasRelics: coveredParts > 0,
      completionChance: completion?.probability ?? null,
      parts,
    });
  }

  // Sets with nothing to open stay listed, but below every set that can advance.
  return targets.sort(
    (a, b) =>
      Number(b.hasRelics) - Number(a.hasRelics) ||
      b.score - a.score ||
      a.partsMissing - b.partsMissing ||
      a.item.name.localeCompare(b.item.name),
  );
}

interface SurplusReward {
  reward: RelicReward;
  reason: RewardNeedReason;
}

export interface SurplusRelic {
  group: RelicGroup;
  ownedTotal: number;
  ownedByQuality: Record<RelicQuality, number>;
  rewards: SurplusReward[];
}

const IGNORABLE_REWARD = /^(?:\d+x\s*)?(?:forma blueprint|riven sliver)$/i;

/** Owned relics with nothing left to want in them: every reward is owned,
 *  built, mastered, in the foundry or asked for by no remaining build. Forma is
 *  left out of the verdict unless `formaCounts`, since nearly every era drops it. */
export function buildSurplusRelics(
  relicDb: RelicDatabase | null,
  ownedCounts: OwnedCounts,
  ctx: RewardNeedContext,
  formaCounts = false,
): SurplusRelic[] {
  if (!relicDb) return [];
  const out: SurplusRelic[] = [];

  for (const [groupKey, owned] of Object.entries(ownedCounts)) {
    const group = relicDb.groups[groupKey];
    if (!group) continue;
    const ownedTotal = QUALITY_MODES.reduce((sum, quality) => sum + (owned[quality] ?? 0), 0);
    if (ownedTotal <= 0) continue;

    const source =
      QUALITY_MODES.map((quality) => group.qualities[quality]?.rewards).find(
        (rewards) => rewards && rewards.length > 0,
      ) ?? [];
    if (source.length === 0) continue;

    const rewards = source.map((reward) => ({ reward, reason: rewardNeedReason(reward, ctx) }));
    const wanted = rewards.some(
      ({ reward, reason }) =>
        reason === "needed" && (formaCounts || !IGNORABLE_REWARD.test(reward.name.trim())),
    );
    if (!wanted) out.push({ group, ownedTotal, ownedByQuality: { ...owned }, rewards });
  }

  return out.sort(
    (a, b) => b.ownedTotal - a.ownedTotal || a.group.name.localeCompare(b.group.name),
  );
}
