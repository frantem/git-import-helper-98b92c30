/// <reference types="node" />
import { describe, it } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert/strict";
import { cartItemTotal, cartItemUnitPrice, guestOrderItem } from "./orderPricing";

const item = {
  product: { id: "product", price: 12000 }, quantity: 2,
  addons: [{ addonId: "box", name: "Коробка", price: 250 }, { addonId: "ribbon", price: 50 }],
};

describe("paid product addons", () => {
  it("adds every selected addon to the price of each unit", () => {
    strictEqual(cartItemUnitPrice(item), 12300);
    strictEqual(cartItemTotal(item), 24600);
  });
  it("adds supplements to the chosen variant price", () => {
    strictEqual(cartItemTotal({ ...item, variant: { id: "size", price: 9500 } }), 19600);
  });
  it("sends addon identities in the order, never buyer-supplied prices or names", () => {
    deepStrictEqual(guestOrderItem(item), {
      product_id: "product", quantity: 2, variant_id: null, addon_ids: ["box", "ribbon"], fields: [],
    });
  });
  it("keeps fields and variants when addons are present", () => {
    deepStrictEqual(guestOrderItem({ ...item, variant: { id: "size", price: 9500 }, customFields: [{ label: "Размер", value: "M" }] }), {
      product_id: "product", quantity: 2, variant_id: "size", addon_ids: ["box", "ribbon"], fields: [{ label: "Размер", value: "M" }],
    });
  });
  it("does not charge for unselected addons", () => {
    strictEqual(cartItemTotal({ product: item.product, quantity: 2 }), 24000);
  });
});