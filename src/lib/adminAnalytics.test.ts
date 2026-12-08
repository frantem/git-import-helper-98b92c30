import { describe, it, expect } from "vitest";
import { buildFunnel, storeStage, visitorSources, daysLeft, acquisitionTraffic } from "./adminAnalytics";
import { analyticsPath, detectSource } from "./siteVisits";

describe("admin analytics", () => {
  it("не считает чужие и предшествующие главной посещения входа конверсией", () => {
    const visits = [
      { visitor_id: "a", page_path: "/auth", referrer: null, visited_at: "2026-01-01" },
      { visitor_id: "a", page_path: "/", referrer: null, visited_at: "2026-01-02" },
      { visitor_id: "b", page_path: "/auth", referrer: null, visited_at: "2026-01-03" },
      { visitor_id: "a", page_path: "/auth", referrer: null, visited_at: "2026-01-04" },
      { visitor_id: "a", page_path: "/auth", referrer: null, visited_at: "2026-01-05" },
    ];
    expect(acquisitionTraffic(visits.slice(0, 3))).toEqual({ landing: 1, auth: 0 });
    expect(acquisitionTraffic(visits)).toEqual({ landing: 1, auth: 1 });
  });
  it("не сохраняет секретные параметры входа в посещениях", () => {
    expect(analyticsPath("/auth", "?code=private&token=private&email=private&utm_source=instagram")).toBe("/auth?utm_source=instagram");
  });
  it("не приписывает любой fbclid рекламе Instagram", () => {
    expect(detectSource("?fbclid=example", null)).toEqual({ source: "meta" });
    expect(detectSource("", "https://facebook.com/").source).toBe("facebook");
  });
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
