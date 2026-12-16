import { describe, expect, it } from "vitest";

import {
  buildRelicTargets,
  buildSurplusRelics,
  primeTierOf,
  type AdvisorItem,
} from "../../../../src/lib/relic/relicAdvisor.js";
import type { RewardNeedContext } from "../../../../src/lib/relic/rewardNeed.js";
import type { ComponentInfo } from "../../../../src/types/inventory.js";
import type {
  OwnedCounts,
  RelicDatabase,
  RelicGroup,
  RelicQuality,
  RelicReward,
} from "../../../../src/types/relics.js";

const reward = (name: string, chance: number): RelicReward => ({
  name,
  rarity: "x",
  chance,
  urlName: null,
  ducats: null,
});

const INTACT = [25.33, 25.33, 25.33, 11, 11, 2];
const RADIANT = [16.67, 16.67, 16.67, 20, 20, 10];

function group(key: string, names: string[]): RelicGroup {
  const qualities: RelicGroup["qualities"] = {};
  const table: Record<RelicQuality, number[]> = {
    intact: INTACT,
    exceptional: [23.33, 23.33, 23.33, 13, 13, 4],
    flawless: [20, 20, 20, 17, 17, 6],
    radiant: RADIANT,
  };
  for (const quality of Object.keys(table) as RelicQuality[]) {
    qualities[quality] = {
      uniqueName: null,
      rewards: names.map((name, i) => reward(name, table[quality][i])),
    };
  }
  return { key, name: key, tier: "Lith", code: key, imageUrl: null, qualities };
}

const part = (name: string, extra: Partial<ComponentInfo> = {}): ComponentInfo => ({
  name,
  uniqueName: `/P/${name}`,
  itemCount: 1,
  ownedCount: 0,
  ...extra,
});

function setItem(name: string, components: ComponentInfo[]): AdvisorItem {
  return {
    name,
    internalName: `/${name}`,
    imageUrl: null,
    category: "Warframes",
    categoryLabel: "Warframes",
    status: "missing",
    rank: 0,
    maxRank: 30,
    isPrime: true,
    masteryReq: 0,
    vaulted: false,
    tradable: true,
    description: "",
    masteryXpRemaining: 1000,
    platinum: null,
    estimatedCost: null,
    owned: false,
    foundryState: undefined,
    components,
    drops: [],
    wikiaUrl: null,
  };
}

const NOISE = ["Forma Blueprint", "Filler A", "Filler B", "Filler C", "Filler D"];

describe("primeTierOf", () => {
  it("ranks must-haves above S and defaults to unrated", () => {
    expect(primeTierOf("Saryn Prime")).toBe("S");
    expect(primeTierOf("Saryn Prime", new Set(["Saryn Prime"]))).toBe("must");
    expect(primeTierOf("Rhino Prime")).toBe("A");
    expect(primeTierOf("Nobody Prime")).toBe("?");
  });
});

describe("buildRelicTargets", () => {
  const db: RelicDatabase = {
    groups: {
      L1: group("L1", ["Rhino Prime Chassis Blueprint", ...NOISE]),
      L2: group("L2", ["Rhino Prime Systems Blueprint", ...NOISE]),
      L3: group("L3", ["Zephyr Prime Neuroptics Blueprint", ...NOISE]),
    },
    byUniqueName: {},
  };
  const owned = (key: string, quality: RelicQuality = "intact"): OwnedCounts[string] => ({
    intact: 0,
    exceptional: 0,
    flawless: 0,
    radiant: 0,
    [quality]: 2,
  });

  it("ranks a nearly done A set above a far B set and lists sets with no owned relic last", () => {
    const rhino = setItem("Rhino Prime", [
      part("Rhino Prime Chassis Blueprint"),
      part("Rhino Prime Systems Blueprint"),
      part("Rhino Prime Neuroptics Blueprint", { ownedCount: 1, owned: true }),
    ]);
    const zephyr = setItem("Zephyr Prime", [
      part("Zephyr Prime Neuroptics Blueprint"),
      part("Zephyr Prime Chassis Blueprint"),
      part("Zephyr Prime Systems Blueprint"),
      part("Zephyr Prime Blueprint"),
    ]);
    const nothing = setItem("Excalibur Prime", [part("Excalibur Prime Chassis Blueprint")]);

    const targets = buildRelicTargets([zephyr, nothing, rhino], db, {
      L1: owned("L1"),
      L2: owned("L2"),
      L3: owned("L3"),
    });

    expect(targets.map((t) => t.item.name)).toEqual([
      "Rhino Prime",
      "Zephyr Prime",
      "Excalibur Prime",
    ]);
    expect(targets[2].hasRelics).toBe(false);
    // The part already held stays listed, marked as owned, after the missing ones.
    expect(targets[0].parts.map((p) => [p.component.name, p.state])).toEqual([
      ["Rhino Prime Chassis Blueprint", "missing"],
      ["Rhino Prime Systems Blueprint", "missing"],
      ["Rhino Prime Neuroptics Blueprint", "owned"],
    ]);
    expect(targets[0].tier).toBe("A");
    expect(targets[0].partsMissing).toBe(2);
    expect(targets[1].uncoveredParts).toBe(3);
  });

  it("advises a radiant refine only for a rare part", () => {
    const rareDb: RelicDatabase = {
      groups: { R: group("R", [...NOISE.slice(0, 5), "Rhino Prime Chassis Blueprint"]) },
      byUniqueName: {},
    };
    const commonDb: RelicDatabase = {
      groups: { C: group("C", ["Rhino Prime Chassis Blueprint", ...NOISE]) },
      byUniqueName: {},
    };
    const rhino = setItem("Rhino Prime", [part("Rhino Prime Chassis Blueprint")]);

    const rare = buildRelicTargets([rhino], rareDb, { R: owned("R") })[0].parts[0].options[0];
    expect(rare.refine).toEqual({ to: "radiant", traces: 100, gain: 8 });

    const common = buildRelicTargets([rhino], commonDb, { C: owned("C") })[0].parts[0].options[0];
    expect(common.refine).toBeNull();
  });

  it("opens the best owned quality rather than the intact one", () => {
    const rareDb: RelicDatabase = {
      groups: { R: group("R", [...NOISE.slice(0, 5), "Rhino Prime Chassis Blueprint"]) },
      byUniqueName: {},
    };
    const rhino = setItem("Rhino Prime", [part("Rhino Prime Chassis Blueprint")]);
    const counts: OwnedCounts = { R: { intact: 3, exceptional: 0, flawless: 1, radiant: 0 } };
    const option = buildRelicTargets([rhino], rareDb, counts)[0].parts[0].options[0];
    expect(option.openQuality).toBe("flawless");
    expect(option.openChance).toBe(6);
  });

  it("ignores Orokin Cells and counts every copy a weapon part needs", () => {
    const kamas = setItem("Dual Kamas Prime", [
      part("Dual Kamas Prime Blueprint"),
      part("Dual Kamas Prime Blade", { itemCount: 2 }),
      part("Dual Kamas Prime Handle"),
      part("Orokin Cell"),
    ]);
    const kamasDb: RelicDatabase = {
      groups: { K: group("K", ["Dual Kamas Prime Blade", ...NOISE]) },
      byUniqueName: {},
    };
    const [target] = buildRelicTargets([kamas], kamasDb, { K: owned("K") });
    expect(target.partsTotal).toBe(4);
    expect(target.partsMissing).toBe(4);
    expect(target.parts.map((p) => p.component.name)).not.toContain("Orokin Cell");
  });

  it("promotes a starred set to must-have", () => {
    const rhino = setItem("Rhino Prime", [part("Rhino Prime Chassis Blueprint")]);
    const [target] = buildRelicTargets([rhino], db, { L1: owned("L1") }, new Set(["Rhino Prime"]));
    expect(target.tier).toBe("must");
  });

  it("leaves finished and mastered sets out", () => {
    const done = setItem("Rhino Prime", [part("Rhino Prime Chassis Blueprint", { owned: true })]);
    const mastered = {
      ...setItem("Saryn Prime", [part("Saryn Prime Chassis Blueprint")]),
      status: "mastered" as const,
    };
    expect(buildRelicTargets([done, mastered], db, { L1: owned("L1") })).toEqual([]);
  });
});

describe("buildSurplusRelics", () => {
  const db: RelicDatabase = {
    groups: {
      DEAD: group("DEAD", [
        "Done Prime Blueprint",
        "Forma Blueprint",
        "Mastered Prime Blueprint",
        "X",
        "Y",
        "Z",
      ]),
      LIVE: group("LIVE", ["Done Prime Blueprint", "Wanted Prime Blueprint", "X", "Y", "Z", "W"]),
    },
    byUniqueName: {},
  };
  const counts: OwnedCounts = {
    DEAD: { intact: 3, exceptional: 0, flawless: 0, radiant: 0 },
    LIVE: { intact: 1, exceptional: 0, flawless: 0, radiant: 0 },
  };
  const fakeCtx = (wanted: (name: string) => boolean): RewardNeedContext =>
    ({
      safety: { ownedCounts: new Map(), degradedRules: ["unmasteredRecipe"], itemDb: {} },
      building: new Set(),
      mastery: new Map(),
      uniqueNameOf: () => null,
      ownedByName: (r: RelicReward) => !wanted(r.name),
    }) as unknown as RewardNeedContext;

  it("lists relics holding nothing wanted and ignores Forma by default", () => {
    const ctx = fakeCtx((name) => name === "Wanted Prime Blueprint" || name === "Forma Blueprint");
    // Forma reads as wanted, but the default verdict skips it.
    expect(buildSurplusRelics(db, counts, ctx).map((r) => r.group.key)).toEqual(["DEAD"]);
    expect(buildSurplusRelics(db, counts, ctx, true)).toEqual([]);
  });
});
