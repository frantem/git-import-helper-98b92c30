/**
 * Размеры одежды, записанные текстом в поле «единица» товара (например «XS S M L XL»).
 * Возвращает только то, что похоже на размер, чтобы «шт» или «кг» не стали кнопками.
 */
const SIZE_TOKEN = /^(\d?X{0,3}S|M|\d?X{0,3}L|\d{2,3}(-\d{2,3})?)$/i;

export function parseApparelSizes(unit: string | null | undefined): string[] {
  const text = String(unit ?? "").trim();
  if (!text) return [];
  if (/^one\s*size$|^единый( размер)?$|^универсальный$/i.test(text)) return [];
  const tokens = text.split(/[\s,;/|]+/).map((t) => t.trim()).filter(Boolean);
  if (tokens.length === 0 || !tokens.every((t) => SIZE_TOKEN.test(t))) return [];
  const seen = new Set<string>();
  return tokens
    .map((t) => (/\d/.test(t) && !/[a-z]/i.test(t) ? t : t.toUpperCase()))
    .filter((t) => (seen.has(t) ? false : (seen.add(t), true)));
}

interface SizeVariant {
  id: string;
  label: string;
  price: number;
  unit: string;
}

/** Быстрый заказ: вариант сохраняет свою цену, текстовый размер — поле «Размер». */
export function apparelSizeCartSelection(size: string, variants: SizeVariant[]) {
  const variant = variants.find((item) => item.label === size);
  if (variant) return { variant, customFields: undefined };
  return {
    variant: undefined,
    customFields: [{ fieldId: "size", label: "Размер", value: size, fieldType: "text" as const }],
  };
}
