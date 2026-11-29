/// <reference types="node" />
import { it } from "node:test";
import { deepStrictEqual, ok, strictEqual } from "node:assert/strict";
import { contrastRatio, ensureReadableBrand, normalizeDesign, sellerDesignStyle } from "./sellerDesign.ts";

it("оформление: значения не из списка отбрасываются", () => {
  deepStrictEqual(
    normalizeDesign({ font: "comic-sans", button_shape: "pill", background: "neon", header_style: "solid", accent2: "red" }),
    { button_shape: "pill", header_style: "solid" },
  );
  deepStrictEqual(normalizeDesign("<script>"), {});
});

it("цвет бренда: светлый затемняется до читаемого, тёмный не меняется", () => {
  ok(contrastRatio(ensureReadableBrand("#FFE066"), "#FFFFFF") >= 4.5);
  strictEqual(ensureReadableBrand("#2F5D45"), "#2F5D45");
});

it("монохромная одежда сохраняет белый фон с чёрными кнопками", () => {
  strictEqual(sellerDesignStyle({ background: "white", accent2: "#000000" }, true)["--seller-bg" as keyof ReturnType<typeof sellerDesignStyle>], "0 0% 100%");
});
