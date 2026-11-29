/** Prices in kopecks; addons are charged for each unit, not once per line. */
interface PricedCartItem {
  product: { id: string; price: number };
  quantity: number;
  variant?: { id: string; price: number };
  customFields?: Array<{ label: string; value: string }>;
  addons?: Array<{ addonId: string; price: number }>;
}

export function cartItemUnitPrice(item: PricedCartItem): number {
  return (item.variant?.price ?? item.product.price) +
    (item.addons?.reduce((sum, addon) => sum + addon.price, 0) ?? 0);
}

export function cartItemTotal(item: PricedCartItem): number {
  return cartItemUnitPrice(item) * item.quantity;
}

/** Send identities only: the server retrieves addon prices and names itself. */
export function guestOrderItem(item: PricedCartItem) {
  return {
    product_id: item.product.id,
    quantity: item.quantity,
    variant_id: item.variant?.id ?? null,
    addon_ids: [...new Set(item.addons?.map((addon) => addon.addonId) ?? [])],
    fields: (item.customFields ?? [])
      .filter((field) => field.value?.trim())
      .map((field) => ({ label: field.label, value: field.value })),
  };
}