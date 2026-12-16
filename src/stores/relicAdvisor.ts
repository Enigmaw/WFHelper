import { derived, type Readable } from "svelte/store";

import { persistedStringList } from "../lib/persistence.js";

// Far above the number of Prime sets in the game; only here to bound a corrupt value.
const MAX_MUST_HAVES = 1000;

const mustHaveList = persistedStringList("relics.advisor.mustHave", MAX_MUST_HAVES);

/** Prime set names the player starred as must-have in the relic advisor. */
export const relicMustHaves: Readable<ReadonlySet<string>> = derived(
  mustHaveList,
  (list) => new Set(list),
);

export function toggleRelicMustHave(itemName: string): void {
  if (!itemName) return;
  mustHaveList.update((list) =>
    list.includes(itemName) ? list.filter((name) => name !== itemName) : [...list, itemName],
  );
}
