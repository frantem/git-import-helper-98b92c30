import { it } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert/strict";
import { parseVisionAnswer } from "./screenshotVision.ts";
import { pickBrandColor } from "./imageColors.ts";

it("серый интерфейс Instagram не становится цветом бренда", () => {
  strictEqual(pickBrandColor(["#FFFFFF", "#908F8C", "#EFEFEF", "#C2185B"]), "#C2185B");
});
it("серый выбирается, только если ярких цветов нет вовсе", () => {
  strictEqual(pickBrandColor(["#908F8C", "#FFFFFF"]), "#908F8C");
});
it("из ответа нейросети берутся только яркие HEX-цвета и стиль", () => {
  const r = parseVisionAnswer('```json\n{"colors":["#c2185b","#FFFFFF","#7A8F3C","#8E8E8E"],"style":"Нежный романтичный"}\n```');
  deepStrictEqual(r.colors, ["#C2185B", "#7A8F3C"]);
  strictEqual(r.style, "Нежный романтичный");
});
