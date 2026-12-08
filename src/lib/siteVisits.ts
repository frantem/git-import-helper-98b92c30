import { supabase } from "@/integrations/supabase/client";

const VISITOR_KEY = "locus_visitor_id";
const FIRST_TOUCH_KEY = "locus_first_touch";

export interface Acquisition {
  source: string;
  medium?: string;
  campaign?: string;
  referrer?: string;
  landing?: string;
  at: string;
}

function visitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Определяет источник по UTM-меткам или домену реферера. */
export function detectSource(search: string, referrer: string | null): Omit<Acquisition, "at" | "landing"> {
  const p = new URLSearchParams(search);
  const utm = p.get("utm_source");
  if (utm) {
    return { source: utm.toLowerCase(), medium: p.get("utm_medium") || undefined, campaign: p.get("utm_campaign") || undefined };
  }
  if (p.get("fbclid")) return { source: "meta" };
  if (p.get("yclid")) return { source: "yandex", medium: "cpc" };
  if (p.get("gclid")) return { source: "google", medium: "cpc" };
  if (!referrer) return { source: "direct" };
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    if (host === "locusfood.by" || host === "localhost") return { source: "direct" };
    if (/instagram/.test(host)) return { source: "instagram", referrer: host };
    if (/facebook|fb\./.test(host)) return { source: "facebook", referrer: host };
    if (/t\.me|telegram/.test(host)) return { source: "telegram", referrer: host };
    if (/yandex|ya\.ru/.test(host)) return { source: "yandex", medium: "organic", referrer: host };
    if (/google/.test(host)) return { source: "google", medium: "organic", referrer: host };
    if (/tiktok/.test(host)) return { source: "tiktok", referrer: host };
    if (/vk\.com/.test(host)) return { source: "vk", referrer: host };
    return { source: host, referrer: host };
  } catch {
    return { source: "direct" };
  }
}

export function getFirstTouch(): Acquisition | null {
  try {
    const raw = localStorage.getItem(FIRST_TOUCH_KEY);
    return raw ? (JSON.parse(raw) as Acquisition) : null;
  } catch {
    return null;
  }
}

let lastLogged = "";

/** Не сохраняем коды входа, токены и произвольные параметры URL. */
export function analyticsPath(pathname: string, search: string): string {
  const incoming = new URLSearchParams(search);
  const safe = new URLSearchParams();
  for (const name of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const value = incoming.get(name);
    if (value) safe.set(name, value.slice(0, 100));
  }
  const query = safe.toString();
  return `${pathname}${query ? `?${query}` : ""}`.slice(0, 1000);
}

/** Записывает просмотр страницы и запоминает первый источник посетителя. */
export function logVisit(pathname: string, search: string) {
  if (pathname.startsWith("/admin") || typeof window === "undefined") return;
  const key = analyticsPath(pathname, search);
  if (key === lastLogged) return;
  const isFirstHit = lastLogged === "";
  lastLogged = key;
  let referrer: string | null = null;
  if (isFirstHit && document.referrer) {
    try { referrer = new URL(document.referrer).origin; } catch { /* некорректный URL */ }
  }

  try {
    const detected = detectSource(search, referrer);
    if (!localStorage.getItem(FIRST_TOUCH_KEY)) {
      if (isFirstHit) {
        localStorage.setItem(
          FIRST_TOUCH_KEY,
          JSON.stringify({ ...detected, landing: pathname, at: new Date().toISOString() }),
        );
      }
    }
  } catch {
    /* приватный режим */
  }

  void supabase.from("site_visits").insert({
    visitor_id: visitorId(),
    page_path: key,
    referrer,
    user_agent: navigator.userAgent.slice(0, 300),
  }).then(() => undefined);
}
