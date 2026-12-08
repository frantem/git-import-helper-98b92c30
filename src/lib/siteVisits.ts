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
  if (p.get("fbclid")) return { source: "instagram", medium: "cpc" };
  if (p.get("yclid")) return { source: "yandex", medium: "cpc" };
  if (p.get("gclid")) return { source: "google", medium: "cpc" };
  if (!referrer) return { source: "direct" };
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    if (host.includes("locusfood")) return { source: "direct" };
    if (/instagram|facebook|fb\./.test(host)) return { source: "instagram", referrer: host };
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

/** Записывает просмотр страницы и запоминает первый источник посетителя. */
export function logVisit(pathname: string, search: string) {
  if (pathname.startsWith("/admin") || typeof window === "undefined") return;
  const key = pathname + search;
  if (key === lastLogged) return;
  const isFirstHit = lastLogged === "";
  lastLogged = key;
  const referrer = isFirstHit ? document.referrer || null : null;

  try {
    const detected = detectSource(search, referrer);
    const hasCampaign = new URLSearchParams(search).has("utm_source");
    if (!localStorage.getItem(FIRST_TOUCH_KEY) || hasCampaign) {
      if (isFirstHit || hasCampaign) {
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
    page_path: key.slice(0, 500),
    referrer,
    user_agent: navigator.userAgent.slice(0, 300),
  }).then(() => undefined);
}
