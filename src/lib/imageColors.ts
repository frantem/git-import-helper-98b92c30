/**
 * Достаёт основные цвета картинки прямо в браузере (Canvas), без загрузки файла
 * на сервер. Используется для логотипа и скриншота Instagram при создании витрины.
 */
export async function extractImageColors(file: File, count = 5): Promise<string[]> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const cur = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      cur.n++; cur.r += r; cur.g += g; cur.b += b;
      buckets.set(key, cur);
    }
    return [...buckets.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, count)
      .map(({ n, r, g, b }) =>
        `#${[r / n, g / n, b / n].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase(),
      );
  } catch {
    return [];
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Самый «брендовый» цвет: насыщенный и не слишком светлый/тёмный. */
export function pickBrandColor(colors: string[]): string | null {
  let best: string | null = null;
  let bestScore = -1;
  for (const hex of colors) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 510;
    const sat = max === min ? 0 : (max - min) / 255;
    if (l > 0.92 || l < 0.06) continue;
    const score = sat * 2 + (1 - Math.abs(l - 0.45));
    if (score > bestScore) { bestScore = score; best = hex; }
  }
  return best;
}
