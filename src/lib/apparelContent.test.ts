import { it } from "node:test";
import { strictEqual } from "node:assert/strict";
import { cleanSellerAbout } from "./apparelContent.ts";

it("убирает маркеры и хештеги из Instagram-био без потери описания бренда", () => {
  strictEqual(
    cleanSellerAbout("• Я Татьяна Русиняк\n→ Авторская одежда #мода #витебск"),
    "Я Татьяна Русиняк\nАвторская одежда",
  );
});

it("не оставляет ссылки, телефоны и пустые строки в тексте о бренде", () => {
  strictEqual(
    cleanSellerAbout("Льняная одежда\nhttps://instagram.com/brand\n+375 29 123-45-67"),
    "Льняная одежда",
  );
});

it("обычный текст о бренде не меняет", () => {
  strictEqual(cleanSellerAbout("Создаю одежду из натуральных тканей."), "Создаю одежду из натуральных тканей.");
});
