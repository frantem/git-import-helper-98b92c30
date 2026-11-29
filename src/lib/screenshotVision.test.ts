import { it } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert/strict";
import { parseVisionAnswer } from "./screenshotVision.ts";
import { pickBrandColor } from "./imageColors.ts";

it("доминирующий цвет важнее случайного красного элемента", () => {
  strictEqual(pickBrandColor(["#4C574F", "#C2185B"]), "#4C574F");
});
it("серый выбирается, только если ярких цветов нет вовсе", () => {
  strictEqual(pickBrandColor(["#908F8C", "#FFFFFF"]), "#908F8C");
});
it("чёрный и белый из ответа vision сохраняются как цвета бренда", () => {
  const r = parseVisionAnswer('```json\n{"colors":["#c2185b","#FFFFFF","#7A8F3C","#8E8E8E"],"style":"Нежный романтичный"}\n```');
  deepStrictEqual(r.colors, ["#C2185B", "#FFFFFF", "#7A8F3C", "#8E8E8E"]);
  strictEqual(r.style, "Нежный романтичный");
});
