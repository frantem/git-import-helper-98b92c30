export type ApparelTrustItem = "delivery" | "pickup" | "guest";

/**
 * Только проверяемые преимущества: способы получения задаёт продавец,
 * оформление без регистрации доступно в едином checkout.
 */
export function getApparelTrustItems({
  deliveryEnabled,
  pickupEnabled,
}: {
  deliveryEnabled?: boolean | null;
  pickupEnabled?: boolean | null;
}): ApparelTrustItem[] {
  return [
    ...(deliveryEnabled === true ? ["delivery" as const] : []),
    ...(pickupEnabled === true ? ["pickup" as const] : []),
    "guest",
  ];
}
