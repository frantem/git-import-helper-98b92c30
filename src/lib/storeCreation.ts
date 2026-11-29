export const MAX_STARTER_PHOTOS = 4;

export function storefrontWelcomePath(slug: string) {
  return `/seller/${encodeURIComponent(slug)}?welcome=1`;
}

export function generationMinimumWait(hasScreenshot: boolean) {
  return hasScreenshot ? 60_000 : 30_000;
}

export function starterProduct(farmerId: string, photo: { id: string; url: string; title: string }, index: number, storeType: string) {
  return {
    id: photo.id,
    farmer_id: farmerId,
    title: photo.title.trim().slice(0, 100) || `Товар ${index + 1}`,
    image_url: photo.url,
    price: 0,
    unit: storeType === "apparel" ? "шт" : "",
    is_active: false,
    is_deleted: false,
    prep_time_minutes: 0,
    order_lead_time_hours: 0,
  };
}

export function canPublishStarterProduct(product: { price: number; composition?: string | null; shelf_life?: string | null }, isApparel: boolean) {
  return product.price > 0 && (isApparel || (!!product.composition?.trim() && !!product.shelf_life?.trim()));
}