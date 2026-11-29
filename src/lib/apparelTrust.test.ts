import { it } from "node:test";
import { deepStrictEqual } from "node:assert/strict";
import { getApparelTrustItems } from "./apparelTrust.ts";

it("показывает доставку и самовывоз только при включённых настройках продавца", () => {
  deepStrictEqual(getApparelTrustItems({ deliveryEnabled: true, pickupEnabled: true }), ["delivery", "pickup", "guest"]);
  deepStrictEqual(getApparelTrustItems({ deliveryEnabled: false, pickupEnabled: true }), ["pickup", "guest"]);
  deepStrictEqual(getApparelTrustItems({ deliveryEnabled: true, pickupEnabled: false }), ["delivery", "guest"]);
  deepStrictEqual(getApparelTrustItems({ deliveryEnabled: null, pickupEnabled: null }), ["guest"]);
});
