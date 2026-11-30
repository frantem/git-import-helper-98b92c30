import { it } from "node:test";
import { strictEqual } from "node:assert/strict";
import { canPublishStarterProduct, generationMinimumWait, starterDelivery, starterProduct, storefrontWelcomePath } from "./storeCreation.ts";

it("после создания открывается личная витрина, а не панель", () => {
  strictEqual(storefrontWelcomePath("rusiniak"), "/seller/rusiniak?welcome=1");
});
it("минимальное ожидание без скриншота — 30 секунд", () => {
  strictEqual(generationMinimumWait(false), 30_000);
});
it("минимальное ожидание со скриншотом — 60 секунд", () => {
  strictEqual(generationMinimumWait(true), 60_000);
});
it("фото товара сразу создаёт видимый на витрине товар с ценой", () => {
  const product = starterProduct("farmer", { id: "photo", url: "photo.jpg", title: "" }, 0, "food");
  strictEqual(product.is_active, true);
  strictEqual(product.price > 0, true);
  strictEqual(product.title, "Товар 1");
});
it("одежда получает размеры по умолчанию", () => {
  strictEqual(starterProduct("f", { id: "p", url: "u", title: "Платье" }, 0, "apparel").unit, "S M L");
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
it("цены заготовок хранятся в копейках: одежда 99 BYN, еда 25 BYN", async () => {
  const { starterDefaults } = await import("./storeCreation.ts");
  strictEqual(starterDefaults("apparel").price, 9900);
  strictEqual(starterDefaults("food").price, 2500);
});
it("новая витрина одежды получает доставку без выдуманного тарифа и срока", () => {
  const draft = starterDelivery("apparel");
  strictEqual(draft.delivery_enabled, true);
  strictEqual(draft.delivery_terms, "Доставка по Беларуси. Способ, стоимость и сроки согласуем при подтверждении заказа.");
});
it("стартовая доставка одежды не меняет настройки продуктовой витрины", () => {
  strictEqual(Object.keys(starterDelivery("food")).length, 0);
});
