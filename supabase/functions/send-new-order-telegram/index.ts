// Telegram notifications for new orders (admin + per-seller with confirm button)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");

async function tg(method: string, body: any) {
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.ok) console.error(`Telegram ${method} failed:`, json);
  return json;
}

function formatBYN(cents: number): string {
  const r = Math.floor(cents / 100);
  const k = cents % 100;
  return `${r},${k.toString().padStart(2, "0")} BYN`;
}

function formatFarmerAddress(f: { city?: string | null; street?: string | null; address_details?: string | null }): string {
  return [f.city, f.street, f.address_details].map(s => (s || "").trim()).filter(Boolean).join(", ");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!TELEGRAM_BOT_TOKEN) {
      return new Response(JSON.stringify({ error: "TELEGRAM_BOT_TOKEN not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { orderId, seller_times } = await req.json();
    const sellerTimes: Record<string, string> = seller_times || {};
    if (!orderId) {
      return new Response(JSON.stringify({ error: "orderId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Order
    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select(`id, buyer_id, total_amount, delivery_type, delivery_address, delivery_cost, delivery_date,
        estimated_delivery_time, payment_method, notes,
        guest_name, guest_phone, guest_contact_method`)
      .eq("id", orderId)
      .single();
    if (orderErr || !order) throw orderErr || new Error("Order not found");

    // Покупатель: авторизованный или гость с витрины продавца
    const { data: buyer } = order.buyer_id
      ? await supabase.from("profiles").select("full_name, phone").eq("user_id", order.buyer_id).maybeSingle()
      : { data: null };
    const buyerName = (((order as any).guest_name) || buyer?.full_name || "клиент").trim();
    // гость вводит телефон в форме, у авторизованного он лежит в профиле
    const buyerPhone = String((order as any).guest_phone || buyer?.phone || "").trim();
    const contactMethod = String((order as any).guest_contact_method || "").trim();
    const contactLabel =
      contactMethod === "telegram" ? "Telegram" :
      contactMethod === "viber" ? "Viber" :
      contactMethod === "whatsapp" ? "WhatsApp" :
      contactMethod === "call" ? "звонок" : "";

    // Items
    const { data: items } = await supabase
      .from("order_items")
      .select(`id, quantity, unit_price, farmer_id, variant_label, custom_fields,
        product:products(title, unit)`)
      .eq("order_id", orderId);
    const allItems = (items || []) as any[];

    // Farmers (chat_ids + names + addresses)
    const farmerIds = [...new Set(allItems.map(i => i.farmer_id))];
    const { data: farmers } = await supabase
      .from("farmers")
      .select("id, name, user_id, city, street, address_details, telegram_chat_id")
      .in("id", farmerIds);

    const chatByFarmer = new Map<string, string>();
    const farmerById = new Map<string, any>();
    (farmers || []).forEach(f => {
      farmerById.set(f.id, f);
      if (f.telegram_chat_id) chatByFarmer.set(f.id, f.telegram_chat_id);
    });

    // Admin chat ids
    const { data: adminSetting } = await supabase
      .from("app_settings").select("value").eq("key", "admin_telegram_chat_id").maybeSingle();
    const adminChatIds = (adminSetting?.value || "")
      .split(",").map((s: string) => s.trim()).filter(Boolean);

    // Format item line
    const itemLine = (it: any): string => {
      const title = it.product?.title || "Товар";
      const variant = it.variant_label ? `(${it.variant_label})` : "";
      const qtySuffix = it.quantity > 1 ? ` × ${it.quantity}` : "";
      const total = it.unit_price * it.quantity;
      const fields = Array.isArray(it.custom_fields?.fields)
        ? it.custom_fields.fields
            .filter((f: any) => f?.label && f?.value)
            .map((f: any) => `\n    ${String(f.label)}: ${String(f.value)}`)
            .join("")
        : "";
      const addons = Array.isArray(it.custom_fields?.addons)
        ? it.custom_fields.addons
            .map((addon: { name: string; price: number }) => `\n    + ${addon.name} (${formatBYN(addon.price)} за шт.)`)
            .join("")
        : "";
      return `- ${title}${variant ? " " + variant : ""}${qtySuffix} = ${formatBYN(total)}${fields}${addons}`;
    };

    const paymentLine =
      order.payment_method === "erip"
        ? "Способ оплаты: ЕРИП — выставьте счёт покупателю."
        : order.payment_method === "card"
          ? "Способ оплаты: карта."
          : "Способ оплаты: наличные при получении.";
    const dateTimeLine = order.estimated_delivery_time
      ? String(order.estimated_delivery_time)
      : "";

    // ============ ADMIN MESSAGE ============
    const adminLines: string[] = [];
    adminLines.push(`Здравствуйте ${buyerName}! Это locusfood`);
    adminLines.push(``);

    if (order.delivery_type === "self") {
      adminLines.push(`Мы получили ваш заказ!`);
      adminLines.push(`Вы выбрали самовывоз:`);
      for (const fid of farmerIds) {
        const f = farmerById.get(fid);
        const myItems = allItems.filter(i => i.farmer_id === fid);
        adminLines.push(``);
        adminLines.push(f?.name || "Продавец");
        const addr = f ? formatFarmerAddress(f) : "";
        if (addr) adminLines.push(addr);
        const t = sellerTimes[fid];
        if (t) adminLines.push(t);
        myItems.forEach(it => adminLines.push(itemLine(it)));
      }
      adminLines.push(``);
      adminLines.push(`Всего: ${formatBYN(order.total_amount)}`);
      adminLines.push(``);
      adminLines.push(paymentLine);
    } else {
      adminLines.push(`Мы получили ваш заказ:`);
      allItems.forEach(it => adminLines.push(itemLine(it)));
      if (order.delivery_cost && order.delivery_cost > 0) {
        adminLines.push(`- Курьер ${formatBYN(order.delivery_cost)}`);
      }
      adminLines.push(`Всего: ${formatBYN(order.total_amount)}`);
      adminLines.push(``);
      if (order.delivery_type === "courier") {
        adminLines.push(`Вы выбрали доставку.`);
        if (order.delivery_address) adminLines.push(`Адрес доставки: ${order.delivery_address}`);
      } else if (order.delivery_type === "europochta" || order.delivery_type === "belpost") {
        adminLines.push(`Вы выбрали ${order.delivery_type === "europochta" ? "Европочту" : "Белпочту"}.`);
        if (order.delivery_address) adminLines.push(`Отделение: ${order.delivery_address}`);
      } else {
        adminLines.push(`Вы выбрали самовывоз.`);
      }
      if (dateTimeLine) adminLines.push(dateTimeLine);
      adminLines.push(paymentLine);
    }

    if (buyerPhone) {
      adminLines.push(``);
      adminLines.push(`Телефон покупателя: ${buyerPhone}`);
    }

    if (order.notes) {
      adminLines.push(``);
      adminLines.push(`Комментарий: ${order.notes}`);
    }
    adminLines.push(``);
    adminLines.push(`Подскажите:`);
    adminLines.push(`1. Всё верно?`);
    if (order.payment_method === "cash") {
      adminLines.push(`2. С какой суммы нужна будет сдача?`);
    }
    const adminText = adminLines.join("\n");

    for (const chatId of adminChatIds) {
      await tg("sendMessage", { chat_id: chatId, text: adminText });
    }

    // ============ SELLER MESSAGES ============
    const sellerDeliveryWord =
      order.delivery_type === "courier" ? "Курьер" :
      order.delivery_type === "europochta" ? `Европочта${order.delivery_address ? `: ${order.delivery_address}` : ""}` :
      order.delivery_type === "belpost" ? `Белпочта${order.delivery_address ? `: ${order.delivery_address}` : ""}` :
      order.delivery_type === "pickup" ? "Самовывоз из ПВЗ" :
      "Самовывоз у продавца";

    for (const farmerId of farmerIds) {
      const chatId = chatByFarmer.get(farmerId);
      if (!chatId) continue;

      const myItems = allItems.filter(i => i.farmer_id === farmerId);
      const timeForSeller = order.delivery_type === "self"
        ? (sellerTimes[farmerId] || "")
        : dateTimeLine;

      const sellerLines = [
        `Новый заказ!`,
        `Покупатель: ${buyerName}${buyerPhone ? `, ${buyerPhone}` : ""}`,
        ...(contactLabel ? [`Связь: ${contactLabel}`] : []),
        ...myItems.map(itemLine),
        ``,
        sellerDeliveryWord,
      ];
      if (timeForSeller) sellerLines.push(timeForSeller);
      if (order.payment_method === "erip") sellerLines.push("Оплата: ЕРИП — выставьте счёт покупателю");
      sellerLines.push(``);
      sellerLines.push(`Пожалуйста, подтвердите заказ`);

      const cbData = `c:${orderId.replace(/-/g, "")}:${farmerId.slice(0, 8)}`;
      const res = await tg("sendMessage", {
        chat_id: chatId,
        text: sellerLines.join("\n"),
        reply_markup: {
          inline_keyboard: [[
            { text: "✅ Подтверждаю", callback_data: cbData },
          ]],
        },
      });
      console.log(`Seller ${farmerId} → chat ${chatId}: ok=${res?.ok} cb_len=${cbData.length}`);
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("send-new-order-telegram error:", e);
    return new Response(JSON.stringify({ error: e?.message || "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
