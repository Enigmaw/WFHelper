<script lang="ts">
  import { tr } from "../../lib/i18n.js";
  import { itemLabel } from "../../lib/itemLabel.js";
  import {
    primeTierRank,
    type PartPlan,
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

  const TIER_KEY = {
    must: "relics.advisor.tier.must",
    S: "relics.advisor.tier.s",
    A: "relics.advisor.tier.a",
    B: "relics.advisor.tier.b",
    "?": "rivens.grade.unrated",
  } as const;
  const TIER_CLASS: Record<PrimeTier, string> = {
    must: "bg-accent-blue/25 text-text-primary",
    S: "bg-success/20 text-text-primary",
    A: "bg-info/20 text-text-primary",
    B: "bg-surface-hover text-text-secondary",
    "?": "bg-surface-hover text-text-muted",
  };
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

  const shown = $derived(
    targets.filter(
      (target) =>
        primeTierRank(target.tier) <= primeTierRank(minTier) &&
        (!nearOnly || target.partsMissing <= 2),
    ),
  );

  function partLabel(part: PartPlan): string {
    return part.component.displayName ?? part.component.name;
  }

  function pct(value: number): string {
    return value >= 10 ? value.toFixed(0) : value.toFixed(1);
  }
</script>

<div class="mb-3 flex flex-wrap items-center gap-3">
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
        <header class="mb-2 flex flex-wrap items-center gap-2">
          <h3 class="m-0 text-base font-semibold text-text-primary">
            {itemLabel(target.item)}
          </h3>
          <span class="rounded px-1.5 py-0.5 text-xs font-semibold {TIER_CLASS[target.tier]}">
            {$tr(TIER_KEY[target.tier])}
          </span>
          {#if target.item.vaulted}
            <span class="text-xs text-text-muted">{$tr("common.vaulted")}</span>
          {/if}
          <span class="ml-auto text-xs text-text-secondary tabular-nums">
            {$tr("relics.advisor.partsMissing", {
              missing: target.partsMissing,
              total: target.partsTotal,
            })}
          </span>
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
              <div class="font-medium text-text-body">
                {partLabel(part)}{part.missing > 1 ? ` ×${part.missing}` : ""}
              </div>
              {#if part.options.length === 0}
                <div class="text-xs text-text-muted">{$tr("relics.advisor.noRelic")}</div>
              {:else}
                <ul class="m-0 mt-1 flex list-none flex-col gap-1 p-0">
                  {#each part.options.slice(0, 3) as option (option.group.key)}
                    <li class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <button
                        type="button"
                        class="btn-secondary btn-sm"
                        onclick={() => openRelic(option.group)}
                      >
                        {option.group.tier}
                        {option.group.code}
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
                      {#if option.group.vaulted}
                        <span class="text-text-muted">{$tr("common.vaulted")}</span>
                      {/if}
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
