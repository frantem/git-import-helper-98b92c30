export const MAX_STARTER_PHOTOS = 4;

export function storefrontWelcomePath(slug: string) {
  return `/seller/${encodeURIComponent(slug)}?welcome=1`;
}

export function generationMinimumWait(hasScreenshot: boolean) {
  return hasScreenshot ? 60_000 : 30_000;
}

/**
 * Стартовый, явно редактируемый текст для новой fashion-витрины.
 * Не обещает конкретный тариф, срок или службу до подтверждения продавцом.
 */
export function starterDelivery(storeType: string) {
  if (storeType !== "apparel" && storeType !== "craft") return {};
  return {
    delivery_enabled: true,
    delivery_terms: "Доставка по Беларуси. Способ, стоимость и сроки согласуем при подтверждении заказа.",
  };
}

export function capitalizeTitle(title: string) {
  const t = title.trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

export function starterProduct(farmerId: string, photo: { id: string; url: string; title: string }, index: number, storeType: string) {
  return {
    id: photo.id,
    farmer_id: farmerId,
    title: capitalizeTitle(photo.title.slice(0, 100)) || `Товар ${index + 1}`,
    image_url: photo.url,
    ...starterDefaults(storeType),
    is_active: true,
    is_deleted: false,
    prep_time_minutes: 0,
    order_lead_time_hours: 0,
  };
}

export function canPublishStarterProduct(product: { price: number; composition?: string | null; shelf_life?: string | null }, isApparel: boolean) {
  return product.price > 0 && (isApparel || (!!product.composition?.trim() && !!product.shelf_life?.trim()));
}
/** Заготовка ниши: товар сразу виден на витрине, продавец потом правит реальные данные. */
export function starterDefaults(storeType: string) {
  if (storeType === "apparel" || storeType === "craft") {
    return { price: 9900, unit: "S M L", description: "Опишите материал, посадку и уход — покупателям важно знать детали.", composition: null, shelf_life: null };
  }
  return { price: 2500, unit: "шт", description: "Опишите вкус, вес и для какого повода подходит.", composition: "Уточните состав", shelf_life: "Уточните срок хранения" };
}
