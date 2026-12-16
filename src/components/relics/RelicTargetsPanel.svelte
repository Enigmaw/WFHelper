<script lang="ts">
  import { tr } from "../../lib/i18n.js";
  import { matchesSearch } from "../../lib/filters.js";
  import { itemLabel } from "../../lib/itemLabel.js";
  import { fissureTierClass, RELIC_ICON_PATHS } from "../../lib/relic.js";
  import { relicMustHaves, toggleRelicMustHave } from "../../stores/relicAdvisor.js";
  import { showVaultedBadges } from "../../stores/preferences.js";
  import ItemImage from "../ItemImage.svelte";
  import {
    primeTierRank,
    type PartPlan,
    type PartPlanState,
    type PrimeTier,
    type SetTarget,
  } from "../../lib/relic/relicAdvisor.js";
  import type { RelicGroup, RelicQuality } from "../../types/relics.js";

  let {
    targets,
    openRelic,
  }: {
    targets: SetTarget[];
    openRelic: (group: RelicGroup) => void;
  } = $props();

  let minTier = $state<PrimeTier>("?");
  let nearOnly = $state(false);
  let search = $state("");
  let category = $state("all");
  let advanceableOnly = $state(false);

  const PART_STATE_KEY: Record<Exclude<PartPlanState, "missing">, string> = {
    owned: "relics.advisor.part.owned",
    blueprint: "common.blueprintOwnedNotBuilt",
    building: "relics.advisor.part.building",
  };

  const TIER_KEY = {
    must: "relics.advisor.tier.must",
    S: "relics.advisor.tier.s",
    A: "relics.advisor.tier.a",
    B: "relics.advisor.tier.b",
    "?": "rivens.grade.unrated",
  } as const;
  const QUALITY_KEY: Record<
    RelicQuality,
    | "relics.quality.intact"
    | "relics.quality.exceptional"
    | "relics.quality.flawless"
    | "relics.quality.radiant"
  > = {
    intact: "relics.quality.intact",
    exceptional: "relics.quality.exceptional",
    flawless: "relics.quality.flawless",
    radiant: "relics.quality.radiant",
  };

  const categories = $derived([...new Set(targets.map((target) => target.item.category))].sort());

  const shown = $derived(
    targets.filter(
      (target) =>
        primeTierRank(target.tier) <= primeTierRank(minTier) &&
        (!nearOnly || target.partsMissing <= 2) &&
        (!advanceableOnly || target.hasRelics) &&
        (category === "all" || target.item.category === category) &&
        matchesSearch(target.item, search),
    ),
  );

  function relicIcon(group: RelicGroup): string {
    const key = fissureTierClass(group.tier);
    return group.imageUrl || RELIC_ICON_PATHS[key] || RELIC_ICON_PATHS.default;
  }

  function partLabel(part: PartPlan): string {
    return part.component.displayName ?? part.component.name;
  }

  function pct(value: number): string {
    return value >= 10 ? value.toFixed(0) : value.toFixed(1);
  }
</script>

<div class="mb-3 flex flex-wrap items-center gap-3">
  <input
    class="min-w-0 w-full rounded border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-accent sm:w-64"
    type="search"
    bind:value={search}
    placeholder={$tr("common.searchPlaceholder")}
    aria-label={$tr("common.searchPlaceholder")}
    data-search-focus
    data-relic-advisor-search
  />
  <label class="shared-filter-sort">
    <span>{$tr("common.category")}</span>
    <select class="shared-filter-select" bind:value={category}>
      <option value="all">{$tr("common.all")}</option>
      {#each categories as cat (cat)}
        <option value={cat}>{cat}</option>
      {/each}
    </select>
  </label>
  <label class="shared-filter-sort">
    <span>{$tr("relics.advisor.minTier")}</span>
    <select class="shared-filter-select" bind:value={minTier}>
      <option value="must">{$tr(TIER_KEY.must)}</option>
      <option value="S">{$tr("relics.advisor.atLeast", { tier: "S" })}</option>
      <option value="A">{$tr("relics.advisor.atLeast", { tier: "A" })}</option>
      <option value="B">{$tr("relics.advisor.atLeast", { tier: "B" })}</option>
      <option value="?">{$tr("common.all")}</option>
    </select>
  </label>
  <label class="flex items-center gap-2 text-sm text-text-secondary">
    <input type="checkbox" bind:checked={advanceableOnly} />
    {$tr("relics.advisor.advanceableOnly")}
  </label>
  <label class="flex items-center gap-2 text-sm text-text-secondary">
    <input type="checkbox" bind:checked={nearOnly} />
    {$tr("relics.advisor.nearOnly")}
  </label>
  <span class="ml-auto text-sm text-text-muted">
    {$tr("relics.advisor.count", { count: shown.length })}
  </span>
</div>

{#if shown.length === 0}
  <div class="empty-state"><p>{$tr("relics.advisor.empty")}</p></div>
{:else}
  <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,26rem),1fr))]">
    {#each shown as target (target.item.name)}
      <article class="rounded border border-border-subtle p-3" data-relic-target={target.item.name}>
        <header class="mb-2 flex items-center gap-3">
          <span class="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <ItemImage
              src={target.item.imageUrl}
              alt={itemLabel(target.item)}
              auditKey={target.item.name}
              cls="max-h-14 max-w-14 object-contain"
            />
            {#if $showVaultedBadges && target.item.vaulted}
              <span class="vault-badge" title={$tr("common.vaulted")}>V</span>
            {/if}
          </span>
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="item-name">{itemLabel(target.item)}</span>
            <span class="item-type tabular-nums">
              {$tr("relics.advisor.partsMissing", {
                missing: target.partsMissing,
                total: target.partsTotal,
              })}
            </span>
          </span>
          <span class="advisor-tier advisor-tier-{target.tier === '?' ? 'none' : target.tier}">
            {$tr(TIER_KEY[target.tier])}
          </span>
          <button
            type="button"
            class="advisor-star"
            class:active={$relicMustHaves.has(target.item.name)}
            aria-pressed={$relicMustHaves.has(target.item.name)}
            title={$tr(
              $relicMustHaves.has(target.item.name)
                ? "relics.advisor.mustHave.remove"
                : "relics.advisor.mustHave.add",
            )}
            onclick={() => toggleRelicMustHave(target.item.name)}>★</button
          >
        </header>

        {#if target.completionChance != null}
          <p class="mb-2 text-xs text-text-secondary">
            {$tr("relics.advisor.completionChance", {
              pct: pct(target.completionChance * 100),
            })}
          </p>
        {/if}

        <ul class="m-0 flex list-none flex-col gap-2 p-0">
          {#each target.parts as part (part.component.uniqueName ?? part.component.name)}
            <li class="text-sm">
              <div class="flex flex-wrap items-center gap-2 font-medium text-text-body">
                <span class:text-text-muted={part.state !== "missing"}>
                  {partLabel(part)}{part.missing > 1 ? ` ×${part.missing}` : ""}
                </span>
                {#if part.state !== "missing"}
                  <span class="advisor-part-state advisor-part-state-{part.state}">
                    {$tr(PART_STATE_KEY[part.state] as never)}
                  </span>
                {/if}
              </div>
              {#if part.state !== "missing"}
                <!-- covered: nothing to open -->
              {:else if part.options.length === 0}
                <div class="text-xs text-text-muted">{$tr("relics.advisor.noRelic")}</div>
              {:else}
                <ul class="m-0 mt-1 flex list-none flex-col gap-1 p-0">
                  {#each part.options.slice(0, 3) as option (option.group.key)}
                    <li class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <button
                        type="button"
                        class="advisor-relic"
                        onclick={() => openRelic(option.group)}
                      >
                        <img
                          src={relicIcon(option.group)}
                          alt=""
                          class="h-6 w-6 object-contain"
                          loading="lazy"
                        />
                        {option.group.name}
                      </button>
                      <span class="text-text-secondary tabular-nums">
                        {$tr("relics.advisor.openNow", {
                          quality: $tr(QUALITY_KEY[option.openQuality]),
                          pct: pct(option.openChance),
                          count: option.ownedTotal,
                        })}
                      </span>
                      {#if option.refine}
                        <span class="text-success">
                          {$tr("relics.advisor.refine", {
                            pct: pct(option.radiantChance ?? 0),
                            traces: option.refine.traces,
                          })}
                        </span>
                      {/if}
                      <span
                        class="vault-badge vault-badge--inline"
                        class:vault-badge--open={!option.group.vaulted}
                        title={option.group.vaulted
                          ? $tr("common.vaulted")
                          : $tr("common.unvaulted")}>{option.group.vaulted ? "V" : "U"}</span
                      >
                    </li>
                  {/each}
                </ul>
              {/if}
            </li>
          {/each}
        </ul>
      </article>
    {/each}
  </div>
{/if}

<style>
  .advisor-part-state {
    border: 1px solid color-mix(in oklab, var(--success) 40%, transparent);
    border-radius: var(--radius-sm);
    background: color-mix(in oklab, var(--success) 13%, transparent);
    color: color-mix(in oklab, var(--success) 85%, white);
    padding: 0.05rem 0.32rem;
    font-family: var(--font-display);
    font-size: 0.62rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    line-height: 1.2;
  }
  .advisor-part-state-blueprint {
    border-color: color-mix(in oklab, var(--info) 44%, transparent);
    background: color-mix(in oklab, var(--info) 14%, transparent);
    color: color-mix(in oklab, var(--info) 84%, white);
  }
  .advisor-tier {
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    padding: 0.08rem 0.32rem;
    font-family: var(--font-display);
    font-size: 0.62rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    line-height: 1.2;
    color: var(--text-secondary);
  }
  .advisor-tier-must {
    border-color: color-mix(in oklab, var(--accent) 55%, transparent);
    background: color-mix(in oklab, var(--accent) 20%, transparent);
    color: var(--text-primary);
  }
  .advisor-tier-S {
    border-color: color-mix(in oklab, var(--success) 45%, transparent);
    background: color-mix(in oklab, var(--success) 15%, transparent);
    color: color-mix(in oklab, var(--success) 85%, white);
  }
  .advisor-tier-A {
    border-color: color-mix(in oklab, var(--info) 44%, transparent);
    background: color-mix(in oklab, var(--info) 14%, transparent);
    color: color-mix(in oklab, var(--info) 84%, white);
  }
  .advisor-tier-B,
  .advisor-tier-none {
    color: var(--text-muted);
  }
  .advisor-star {
    border: 0;
    background: transparent;
    padding: 0 0.2rem;
    font-size: 1.15rem;
    line-height: 1;
    cursor: pointer;
    color: var(--text-muted);
  }
  .advisor-star:hover,
  .advisor-star.active {
    color: var(--accent);
  }
  .advisor-relic {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border: 0;
    background: transparent;
    padding: 0;
    cursor: pointer;
    font-family: var(--font-display);
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--text-primary);
  }
  .advisor-relic:hover {
    text-decoration: underline;
  }
</style>
