import { describe, expect, it } from "vitest";

import {
  buildWeaponSummary,
  dispositionDots,
  summarizeMarket,
} from "../../services/rivenWeaponSummary";

const listing = (buyoutPrice: number | null) => ({ buyoutPrice });
const prices = (values: Array<number | null>) => values.map(listing);

describe("dispositionDots", () => {
  it("follows the wiki bands", () => {
    expect(dispositionDots(0.55)).toBe(1);
    expect(dispositionDots(0.85)).toBe(2);
    expect(dispositionDots(1.0)).toBe(3);
    expect(dispositionDots(1.2)).toBe(4);
    expect(dispositionDots(1.55)).toBe(5);
    expect(dispositionDots(null)).toBeNull();
  });
});

describe("summarizeMarket", () => {
  it("reads low, typical and high from the buyout prices", () => {
    const market = summarizeMarket(prices([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, null]), 11);
    expect(market).toMatchObject({ listings: 11, capped: false, priced: 10, median: 60 });
    expect(market?.low).toBeLessThan(market?.median ?? 0);
    expect(market?.high).toBeGreaterThan(market?.median ?? 0);
  });

  it("takes the typical price from the cheap page when the market is cut off", () => {
    const cheap = Array.from({ length: 500 }, (_, i) => 10 + (i % 20));
    const dear = Array.from({ length: 500 }, () => 900);
    const market = summarizeMarket(prices([...cheap, ...dear]), 500);
    expect(market?.capped).toBe(true);
    expect(market?.median).toBeLessThan(40);
    expect(market?.high).toBe(900);
  });

  it("returns null without listings and no figures without buyouts", () => {
    expect(summarizeMarket([], 0)).toBeNull();
    expect(summarizeMarket(prices([null, null]), 2)).toMatchObject({ priced: 0, median: 0 });
  });
});

describe("buildWeaponSummary", () => {
  const market = (median: number, priced = 50) => ({
    listings: priced,
    capped: false,
    priced,
    low: median / 2,
    median,
    high: median * 2,
  });

  it("calls a pricey high-disposition weapon strong", () => {
    expect(buildWeaponSummary("Soma", 1.35, market(120)).verdict).toBe("strong");
  });

  it("marks a cheap low-disposition weapon as transmute fodder", () => {
    expect(buildWeaponSummary("Skana", 0.6, market(12)).verdict).toBe("transmute");
  });

  it("lets disposition move a borderline price up or down", () => {
    expect(buildWeaponSummary("A", 1.2, market(20)).verdict).toBe("decent");
    expect(buildWeaponSummary("B", 0.8, market(20)).verdict).toBe("transmute");
  });

  it("withholds a verdict on thin data or no market", () => {
    expect(buildWeaponSummary("C", 1.0, market(200, 3)).verdict).toBe("unknown");
    const noMarket = buildWeaponSummary("D", 1.0, null);
    expect(noMarket.verdict).toBe("unknown");
    expect(noMarket.dots).toBe(3);
  });
});
