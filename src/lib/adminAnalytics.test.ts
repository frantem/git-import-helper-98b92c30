import { describe, it, expect } from "vitest";
import { buildFunnel, storeStage, visitorSources, daysLeft } from "./adminAnalytics";

describe("admin analytics", () => {
  it("считает конверсию шага от предыдущего", () => {
    const f = buildFunnel([{ label: "a", count: 1000 }, { label: "b", count: 120 }, { label: "c", count: 0 }, { label: "d", count: 0 }]);
    expect(f.map((s) => s.pctOfPrev)).toEqual([null, 12, 0, 0]);
  });
  it("определяет стадию витрины", () => {
    expect(storeStage(0, 0)).toBe("no_products");
    expect(storeStage(3, 0)).toBe("no_orders");
    expect(storeStage(3, 2)).toBe("active");
  });
  it("источник посетителя берётся из первого визита с UTM", () => {
    const m = visitorSources([
      { visitor_id: "v", page_path: "/auth", referrer: null, visited_at: "2026-01-02" },
      { visitor_id: "v", page_path: "/?utm_source=instagram&utm_campaign=bakers", referrer: null, visited_at: "2026-01-01" },
    ]);
    expect(m.get("v")).toBe("instagram · bakers");
  });
  it("дни до конца пробного периода", () => {
    expect(daysLeft("2026-01-11T00:00:00Z", new Date("2026-01-01T00:00:00Z"))).toBe(10);
  });
});
