/** Pure, shared palette guard: only brand evidence can drive a storefront. */
export interface VisionPalette {
  mode: "monochrome" | "color";
  brand: string;
  accent: string;
  background: "white" | "warm" | "cream" | "mist" | "blush" | "sage";
}
const HEX = /^#[0-9a-f]{6}$/i;
const BACKGROUNDS = ["white", "warm", "cream", "mist", "blush", "sage"] as const;
export function normalizeVisionPalette(value: unknown): VisionPalette | null {
  if (!value || typeof value !== "object") return null;
  const p = value as Record<string, unknown>;
  if ((p.mode !== "monochrome" && p.mode !== "color") || typeof p.brand !== "string" || !HEX.test(p.brand) || typeof p.accent !== "string" || !HEX.test(p.accent)) return null;
  const background = BACKGROUNDS.find((b) => b === p.background) ?? "white";
  return { mode: p.mode, brand: p.brand.toUpperCase(), accent: p.accent.toUpperCase(), background };
}
export function describesMonochrome(description: string): boolean {
  return /ч[её]рн[а-яё\s-]{0,20}бел|бел[а-яё\s-]{0,20}ч[её]рн|black[\s\w&-]{0,15}white|monochrome|монохром/i.test(description);
}
export function selectBrandPalette(input: { description: string; colors: string[]; vision?: unknown; aiBrand?: unknown; aiAccent?: unknown; aiBackground?: unknown; apparel: boolean }) {
  const vision = normalizeVisionPalette(input.vision);
  if (describesMonochrome(input.description) || vision?.mode === "monochrome") {
    return { brand: "#000000", accent: "#000000", background: "white" as const };
  }
  // Vision already assigns roles using visual prominence and business context.
  if (vision) return { brand: vision.brand, accent: vision.accent, background: vision.background };
  const colors = input.colors.filter((c) => HEX.test(c)).map((c) => c.toUpperCase());
  const candidate = typeof input.aiBrand === "string" ? input.aiBrand.toUpperCase() : "";
  const brand = colors.length ? (colors.includes(candidate) ? candidate : colors[0]) : (HEX.test(candidate) ? candidate : input.apparel ? "#1A1A1A" : "#2F5D45");
  const accentCandidate = typeof input.aiAccent === "string" ? input.aiAccent.toUpperCase() : "";
  const accent = colors.includes(accentCandidate) ? accentCandidate : brand;
  const background = BACKGROUNDS.find((b) => b === input.aiBackground) ?? "white";
  return { brand, accent, background };
}