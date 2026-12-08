import { detectSource } from "./siteVisits";

export interface VisitLite { visitor_id: string; page_path: string; referrer: string | null; visited_at: string }

/** Считаем только переходы на вход после главной у тех же посетителей. */
export function acquisitionTraffic(visits: VisitLite[]): { landing: number; auth: number } {
  const firstLanding = new Map<string, string>();
  for (const v of visits) {
    if (v.page_path.split("?")[0] !== "/") continue;
    const previous = firstLanding.get(v.visitor_id);
    if (!previous || v.visited_at < previous) firstLanding.set(v.visitor_id, v.visited_at);
  }
  const auth = new Set(visits.filter((v) => {
    const first = firstLanding.get(v.visitor_id);
    return first !== undefined && v.page_path.split("?")[0] === "/auth" && v.visited_at >= first;
  }).map((v) => v.visitor_id));
  return { landing: firstLanding.size, auth: auth.size };
}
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
