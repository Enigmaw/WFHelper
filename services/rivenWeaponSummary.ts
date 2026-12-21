/** How good a weapon's riven is to keep, from its disposition and WFM asking prices. */

type WeaponVerdict = "strong" | "decent" | "weak" | "transmute" | "unknown";

interface WeaponMarketStats {
  /** Listings seen; a floor when `capped`. */
  listings: number;
  /** WFM returns the cheapest 500 plus the dearest 500, so a big market is cut off. */
  capped: boolean;
  /** Listings with a buyout price, the ones the figures come from. */
  priced: number;
  low: number;
  median: number;
  high: number;
}

interface WeaponSummary {
  weapon: string;
  disposition: number | null;
  /** Wiki disposition dots, 1 to 5. */
  dots: number | null;
  market: WeaponMarketStats | null;
  verdict: WeaponVerdict;
}

interface PricedListing {
  buyoutPrice: number | null;
}

/** The search returns up to 500 per page; a page this full means more exist. */
const FULL_PAGE_MIN = 490;
/** Below this many priced listings the figures are noise, so no verdict. */
const MIN_PRICED_FOR_VERDICT = 5;

// Platinum asked at the median, by verdict step. Asking prices run above sales,
// so these sit low; tune them here.
const MEDIAN_STRONG = 100;
const MEDIAN_DECENT = 40;
const MEDIAN_WEAK = 15;

export function dispositionDots(disposition: number | null): number | null {
  if (disposition == null || !Number.isFinite(disposition) || disposition <= 0) return null;
  if (disposition < 0.7) return 1;
  if (disposition < 0.9) return 2;
  if (disposition <= 1.1) return 3;
  if (disposition <= 1.3) return 4;
  return 5;
}

function percentile(sorted: readonly number[], fraction: number): number {
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.round((sorted.length - 1) * fraction)),
  );
  return sorted[index];
}

function sortedPrices(listings: readonly PricedListing[]): number[] {
  return listings
    .map((listing) => listing.buyoutPrice)
    .filter((price): price is number => typeof price === "number" && price > 0)
    .sort((a, b) => a - b);
}

/** `cheapestCount` is how many leading listings came from the price-ascending page. */
export function summarizeMarket(
  listings: readonly PricedListing[],
  cheapestCount: number,
): WeaponMarketStats | null {
  if (listings.length === 0) return null;
  const capped = cheapestCount >= FULL_PAGE_MIN;
  const all = sortedPrices(listings);
  if (all.length === 0) {
    return { listings: listings.length, capped, priced: 0, low: 0, median: 0, high: 0 };
  }
  // In a capped market the middle of the union is meaningless (cheap end plus
  // dear end), so the typical price comes from the cheap page alone.
  const typical = capped ? sortedPrices(listings.slice(0, cheapestCount)) : all;
  const base = typical.length > 0 ? typical : all;
  return {
    listings: listings.length,
    capped,
    priced: all.length,
    low: percentile(base, 0.25),
    median: percentile(base, 0.5),
    high: percentile(all, 0.9),
  };
}

function weaponVerdict(dots: number | null, market: WeaponMarketStats | null): WeaponVerdict {
  if (!market || market.priced < MIN_PRICED_FOR_VERDICT) return "unknown";
  let score = 0;
  if (market.median >= MEDIAN_STRONG) score = 3;
  else if (market.median >= MEDIAN_DECENT) score = 2;
  else if (market.median >= MEDIAN_WEAK) score = 1;
  if (dots != null && dots >= 4) score += 1;
  if (dots != null && dots <= 2) score -= 1;
  if (score >= 3) return "strong";
  if (score === 2) return "decent";
  if (score === 1) return "weak";
  return "transmute";
}

export function buildWeaponSummary(
  weapon: string,
  disposition: number | null,
  market: WeaponMarketStats | null,
): WeaponSummary {
  const dots = dispositionDots(disposition);
  return { weapon, disposition, dots, market, verdict: weaponVerdict(dots, market) };
}
