import { it } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert/strict";
import { selectBrandPalette, normalizeVisionPalette } from "../../supabase/functions/_shared/brandPalette.ts";

it("описание чёрно-белой одежды задаёт белый фон и чёрные кнопки даже при красном в палитре", () => {
  deepStrictEqual(selectBrandPalette({ description: "Продаю только чёрно белую одежду", colors: ["#B42030"], aiBrand: "#B42030", apparel: true }), { brand: "#000000", accent: "#000000", background: "white" });
});
it("монохромный скриншот не получает цвет случайной детали", () => {
  deepStrictEqual(selectBrandPalette({ description: "Одежда", colors: ["#FF0000"], vision: { mode: "monochrome", brand: "#000000", accent: "#000000", background: "white" }, apparel: true }), { brand: "#000000", accent: "#000000", background: "white" });
});
it("роль кнопок из vision важнее яркого цвета и текстовой генерации", () => {
  strictEqual(selectBrandPalette({ description: "Авторская одежда", colors: ["#FF0000"], aiBrand: "#FF0000", vision: { mode: "color", brand: "#4C574F", accent: "#908F8C", background: "white" }, apparel: true }).brand, "#4C574F");
});
it("без vision генератор не может добавить красный вне палитры бренда", () => {
  strictEqual(selectBrandPalette({ description: "Авторская одежда", colors: ["#4C574F", "#908F8C"], aiBrand: "#FF0000", apparel: true }).brand, "#4C574F");
});
it("невалидная свободная палитра отбрасывается", () => {
  strictEqual(normalizeVisionPalette({ mode: "color", brand: "red", accent: "#000000" }), null);
});