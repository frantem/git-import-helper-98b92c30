import type { CSSProperties } from "react";

/**
 * Оформление витрины (`farmers.design`). Только закрытый набор значений:
 * нейросеть и продавец выбирают варианты из списков ниже, разметка корзины,
 * оформления заказа и порядок блоков не меняются никогда.
 */

export const DESIGN_FONTS = {
  system: { label: "Стандартный", family: "", google: "" },
  elegant: { label: "Изящный", family: "'Playfair Display', Georgia, serif", google: "Playfair+Display:wght@600;700" },
  classic: { label: "Классический", family: "'Cormorant Garamond', Georgia, serif", google: "Cormorant+Garamond:wght@600;700" },
  modern: { label: "Современный", family: "'Manrope', system-ui, sans-serif", google: "Manrope:wght@600;700;800" },
  bold: { label: "Смелый", family: "'Unbounded', system-ui, sans-serif", google: "Unbounded:wght@500;700" },
  soft: { label: "Мягкий", family: "'Comfortaa', system-ui, sans-serif", google: "Comfortaa:wght@600;700" },
} as const;

export const DESIGN_SHAPES = {
  pill: { label: "Круглые", button: "9999px", card: "1.25rem" },
  soft: { label: "Мягкие", button: "0.75rem", card: "0.875rem" },
  square: { label: "Прямые", button: "0.25rem", card: "0.25rem" },
} as const;

export const DESIGN_BACKGROUNDS = {
  white: { label: "Белый", hsl: "0 0% 100%", hex: "#FFFFFF" },
  warm: { label: "Тёплый", hsl: "44 60% 95%", hex: "#FAF5E9" },
  cream: { label: "Сливочный", hsl: "36 45% 92%", hex: "#F4ECDF" },
  mist: { label: "Холодный", hsl: "210 20% 96%", hex: "#F3F5F7" },
  blush: { label: "Пудровый", hsl: "350 45% 96%", hex: "#FBF0F2" },
  sage: { label: "Мятный", hsl: "140 20% 94%", hex: "#EDF3EF" },
} as const;

export const DESIGN_HEADERS = {
  gradient: { label: "Пятна цвета" },
  solid: { label: "Однотонная" },
  accent: { label: "Переход цветов" },
} as const;

export type DesignFont = keyof typeof DESIGN_FONTS;
export type DesignShape = keyof typeof DESIGN_SHAPES;
export type DesignBackground = keyof typeof DESIGN_BACKGROUNDS;
export type DesignHeader = keyof typeof DESIGN_HEADERS;

export interface SellerDesign {
  font?: DesignFont;
  button_shape?: DesignShape;
  background?: DesignBackground;
  header_style?: DesignHeader;
  accent2?: string;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

function pick<T extends string>(value: unknown, allowed: Record<T, unknown>): T | undefined {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(allowed, value) ? (value as T) : undefined;
}

/** Оставляет только разрешённые значения; всё остальное отбрасывается. */
export function normalizeDesign(raw: unknown): SellerDesign {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const out: SellerDesign = {};
  const font = pick(r.font, DESIGN_FONTS);
  const shape = pick(r.button_shape, DESIGN_SHAPES);
  const bg = pick(r.background, DESIGN_BACKGROUNDS);
  const header = pick(r.header_style, DESIGN_HEADERS);
  if (font) out.font = font;
  if (shape) out.button_shape = shape;
  if (bg) out.background = bg;
  if (header) out.header_style = header;
  if (typeof r.accent2 === "string" && HEX_RE.test(r.accent2)) out.accent2 = r.accent2.toUpperCase();
  return out;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]: [number, number, number]) {
  const c = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(hexToRgb(a));
  const lb = luminance(hexToRgb(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Делает цвет бренда пригодным для кнопок: на нём белый текст должен читаться
 * (контраст ≥ 4.5). Слишком светлый цвет затемняется шагами.
 */
export function ensureReadableBrand(hex: string): string {
  if (!HEX_RE.test(hex)) return "#2F5D45";
  let [r, g, b] = hexToRgb(hex);
  for (let i = 0; i < 40; i++) {
    const cur = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    if (contrastRatio(cur, "#FFFFFF") >= 4.5) return cur;
    r = Math.round(r * 0.92);
    g = Math.round(g * 0.92);
    b = Math.round(b * 0.92);
  }
  return "#1A1A1A";
}

function hexToHslString(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

/** CSS-переменные оформления для корня витрины. Пустой design → пустой стиль. */
export function sellerDesignStyle(raw: unknown, apparel = false): CSSProperties {
  const d = normalizeDesign(raw);
  const style: Record<string, string> = {};
  if (d.font && DESIGN_FONTS[d.font].family) style["--seller-font-heading"] = DESIGN_FONTS[d.font].family;
  if (d.button_shape) {
    style["--seller-radius-btn"] = DESIGN_SHAPES[d.button_shape].button;
    style["--seller-radius-card"] = DESIGN_SHAPES[d.button_shape].card;
  }
  if (d.background) style["--seller-bg"] = DESIGN_BACKGROUNDS[d.background].hsl;
  if (d.accent2) {
    style["--seller-accent"] = hexToHslString(d.accent2);
    style["--seller-accent-foreground"] = luminance(hexToRgb(d.accent2)) > 0.5 ? "0 0% 8%" : "0 0% 100%";
  }
  if (apparel) {
    if (!d.background || d.background === "white") {
      style["--seller-bg"] = d.accent2 === "#000000" || d.accent2 === "#1A1A1A" ? DESIGN_BACKGROUNDS.white.hsl : "var(--apparel-paper)";
    }
    style["--seller-font-heading"] = DESIGN_FONTS.modern.family;
    style["--seller-radius-btn"] = "9999px";
    style["--seller-radius-card"] = "0.5rem";
  }
  return style as CSSProperties;
}

/** Подключает шрифт Google Fonts один раз, только на витринах, где он выбран. */
export function loadDesignFont(raw: unknown) {
  if (typeof document === "undefined") return;
  const font = normalizeDesign(raw).font;
  if (!font || !DESIGN_FONTS[font].google) return;
  const id = `seller-font-${font}`;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${DESIGN_FONTS[font].google}&display=swap&subset=cyrillic`;
  document.head.appendChild(link);
}
