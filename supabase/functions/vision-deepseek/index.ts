// Распознавание изображений через DeepSeek (deepseek-flash).
// Вход: { image: https-ссылка или data:image/...;base64, prompt }. Выход: { text, model }.
// Ключ — только в секрете DEEPSEEK_API_KEY. Картинка нигде не сохраняется.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const MODEL = "deepseek-flash";

const Body = z.object({
  image: z
    .string()
    .max(6_000_000)
    .refine((v) => /^https:\/\//.test(v) || /^data:image\/(png|jpe?g|webp);base64,/.test(v), "image must be https URL or data:image"),
  prompt: z.string().trim().min(3).max(2000),
});

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const apiKey = Deno.env.get("DEEPSEEK_API_KEY");
    if (!supabaseUrl || !anonKey || !apiKey) return json({ error: "configuration_missing" }, 503);

    // Только вошедшие пользователи: иначе любой сможет тратить ключ
    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return json({ error: "unauthorized" }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { image, prompt } = parsed.data;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    try {
      const res = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 600,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: image } },
              ],
            },
          ],
        }),
      });
      if (!res.ok) {
        console.error("deepseek vision error", res.status, (await res.text()).slice(0, 500));
        return json({ error: "ai_failed" }, 502);
      }
      const out = await res.json();
      const text = String(out?.choices?.[0]?.message?.content ?? "");
      return json({ text, model: out?.model || MODEL });
    } catch (e) {
      console.error("deepseek vision request failed", e);
      return json({ error: "ai_failed" }, 502);
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    console.error(e);
    return json({ error: "internal" }, 500);
  }
});
