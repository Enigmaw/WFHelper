<script lang="ts">
  import { tr } from "../../lib/i18n.js";
  import { fissureTierClass, QUALITY_MODES, RELIC_ICON_PATHS } from "../../lib/relic.js";
  import type { RewardNeedReason } from "../../lib/relic/rewardNeed.js";
  import type { SurplusRelic } from "../../lib/relic/relicAdvisor.js";
  import type { RelicGroup } from "../../types/relics.js";

  let {
    relics,
    formaCounts,
    onFormaChange,
    openRelic,
  }: {
    relics: SurplusRelic[];
    formaCounts: boolean;
    onFormaChange: (value: boolean) => void;
    openRelic: (group: RelicGroup) => void;
  } = $props();

  let tier = $state("all");

  const REASON_KEY: Record<RewardNeedReason, string> = {
    needed: "relics.surplus.reason.needed",
    owned: "relics.surplus.reason.owned",
    mastered: "common.mastered",
    building: "relics.surplus.reason.building",
    held: "relics.surplus.reason.held",
    covered: "relics.surplus.reason.covered",
  };

  const shown = $derived(relics.filter((entry) => tier === "all" || entry.group.tier === tier));
  const totalCopies = $derived(shown.reduce((sum, entry) => sum + entry.ownedTotal, 0));
  function relicIcon(group: RelicGroup): string {
    return (
      group.imageUrl || RELIC_ICON_PATHS[fissureTierClass(group.tier)] || RELIC_ICON_PATHS.default
    );
  }

  const tiers = ["Lith", "Meso", "Neo", "Axi", "Requiem"];
</script>

<div class="mb-3 flex flex-wrap items-center gap-3">
  <label class="shared-filter-sort">
    <span>{$tr("relics.advisor.tierEra")}</span>
    <select class="shared-filter-select" bind:value={tier}>
      <option value="all">{$tr("common.all")}</option>
      {#each tiers as era (era)}
        <option value={era}>{era}</option>
      {/each}
    </select>
  </label>
  <label class="flex items-center gap-2 text-sm text-text-secondary">
    <input
      type="checkbox"
      checked={formaCounts}
      onchange={(event) => onFormaChange(event.currentTarget.checked)}
    />
    {$tr("relics.surplus.formaCounts")}
  </label>
  <span class="ml-auto text-sm text-text-muted">
    {$tr("relics.surplus.summary", { relics: shown.length, copies: totalCopies })}
  </span>
</div>

{#if shown.length === 0}
  <div class="empty-state"><p>{$tr("relics.surplus.empty")}</p></div>
{:else}
  <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
    {#each shown as entry (entry.group.key)}
      <article class="rounded border border-border-subtle p-3" data-relic-surplus={entry.group.key}>
        <header class="mb-2 flex flex-wrap items-center gap-2">
          <button type="button" class="advisor-relic" onclick={() => openRelic(entry.group)}>
            <img
              src={relicIcon(entry.group)}
              alt=""
              class="h-6 w-6 object-contain"
              loading="lazy"
            />
            {entry.group.name}
          </button>
          <span class="text-sm text-text-secondary tabular-nums">
            {QUALITY_MODES.filter((quality) => entry.ownedByQuality[quality] > 0)
              .map(
                (quality) =>
                  `${$tr(`relics.quality.${quality}`)} ×${entry.ownedByQuality[quality]}`,
              )
              .join(" · ")}
          </span>
          <span
            class="vault-badge vault-badge--inline ml-auto"
            class:vault-badge--open={!entry.group.vaulted}
            title={entry.group.vaulted ? $tr("common.vaulted") : $tr("common.unvaulted")}
            >{entry.group.vaulted ? "V" : "U"}</span
          >
        </header>
        <ul class="m-0 flex list-none flex-col gap-0.5 p-0 text-xs">
          {#each entry.rewards as { reward, reason } (reward.name)}
            <li class="flex justify-between gap-2">
              <span class="text-text-body">{reward.displayName ?? reward.name}</span>
              <span class="text-text-muted">{$tr(REASON_KEY[reason] as never)}</span>
            </li>
          {/each}
        </ul>
      </article>
    {/each}
  </div>
{/if}

<style>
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
