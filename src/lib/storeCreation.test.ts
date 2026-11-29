import { it } from "node:test";
import { strictEqual } from "node:assert/strict";
import { canPublishStarterProduct, generationMinimumWait, starterProduct, storefrontWelcomePath } from "./storeCreation.ts";

it("после создания открывается личная витрина, а не панель", () => {
  strictEqual(storefrontWelcomePath("rusiniak"), "/seller/rusiniak?welcome=1");
});
it("минимальное ожидание без скриншота — 30 секунд", () => {
  strictEqual(generationMinimumWait(false), 30_000);
});
it("минимальное ожидание со скриншотом — 60 секунд", () => {
  strictEqual(generationMinimumWait(true), 60_000);
});
it("фото создаёт неопубликованный черновик без выдуманной цены", () => {
  const product = starterProduct("farmer", { id: "photo", url: "photo.jpg", title: "" }, 0, "food");
  strictEqual(product.is_active, false);
  strictEqual(product.price, 0);
  strictEqual(product.title, "Товар 1");
  strictEqual(canPublishStarterProduct(product, false), false);
});
it("публикация черновика еды требует цену, состав и срок хранения", () => {
  strictEqual(canPublishStarterProduct({ price: 100, composition: "мука", shelf_life: "2 дня" }, false), true);
  strictEqual(canPublishStarterProduct({ price: 100, composition: null, shelf_life: "2 дня" }, false), false);
  strictEqual(canPublishStarterProduct({ price: 100, composition: "мука", shelf_life: null }, false), false);
});
it("одежде нужен подтверждённый продавцом ценник, но не состав еды", () => {
  strictEqual(canPublishStarterProduct({ price: 100 }, true), true);
  strictEqual(canPublishStarterProduct({ price: 0 }, true), false);
});