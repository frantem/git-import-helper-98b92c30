import { it } from "node:test";
import { deepStrictEqual } from "node:assert/strict";
import { parseApparelSizes } from "./apparelSizes.ts";

it("размеры из поля «единица» становятся кнопками выбора", () => {
  deepStrictEqual(parseApparelSizes("XS S M L XL"), ["XS", "S", "M", "L", "XL"]);
  deepStrictEqual(parseApparelSizes("s, m / 2xl"), ["S", "M", "2XL"]);
  deepStrictEqual(parseApparelSizes("42 44 46"), ["42", "44", "46"]);
});
it("«шт», «кг» и единый размер — не размеры для выбора", () => {
  deepStrictEqual(parseApparelSizes("шт"), []);
  deepStrictEqual(parseApparelSizes("500 г"), []);
  deepStrictEqual(parseApparelSizes("One size"), []);
  deepStrictEqual(parseApparelSizes(null), []);
});
