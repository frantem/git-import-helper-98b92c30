import { detectSource } from "./siteVisits";

export interface VisitLite { visitor_id: string; page_path: string; referrer: string | null; visited_at: string }
export interface StoreLite {
  id: string;
  created_at: string;
  user_id: string | null;
  acquisition: { source?: string; campaign?: string } | null;
}

/** Первый источник каждого посетителя за период (по самому раннему визиту). */
export function visitorSources(visits: VisitLite[]): Map<string, string> {
  const first = new Map<string, VisitLite>();
  for (const v of visits) {
    const cur = first.get(v.visitor_id);
    if (!cur || v.visited_at < cur.visited_at) first.set(v.visitor_id, v);
  }
  const out = new Map<string, string>();
  first.forEach((v, id) => {
    const q = v.page_path.indexOf("?");
    const search = q >= 0 ? v.page_path.slice(q) : "";
    const { source, campaign } = detectSource(search, v.referrer);
    out.set(id, campaign ? `${source} · ${campaign}` : source);
  });
  return out;
}

export interface FunnelStep { label: string; count: number; pctOfPrev: number | null }

export function buildFunnel(steps: { label: string; count: number }[]): FunnelStep[] {
  return steps.map((s, i) => {
    const prev = i > 0 ? steps[i - 1].count : null;
    return { ...s, pctOfPrev: prev === null ? null : prev === 0 ? 0 : Math.round((s.count / prev) * 100) };
  });
}

export type StoreStage = "no_products" | "no_orders" | "active";

export function storeStage(productCount: number, orderCount: number): StoreStage {
  if (productCount === 0) return "no_products";
  if (orderCount === 0) return "no_orders";
  return "active";
}

export function daysLeft(trialEndsAt: string | null, now = new Date()): number | null {
  if (!trialEndsAt) return null;
  return Math.ceil((new Date(trialEndsAt).getTime() - now.getTime()) / 86400000);
}
