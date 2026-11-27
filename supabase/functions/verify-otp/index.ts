// Edge Function: verify-otp
// Verifies a 4-digit code for a phone number, then either logs the user in
// (creating a new account if needed) or returns a session.
// Public endpoint (no JWT required).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_ATTEMPTS = 5;
const BY_OPERATOR_CODES = ["25", "29", "33", "44"];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeBYPhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  let normalized = "";
  if (digits.startsWith("375") && digits.length === 12) normalized = digits;
  else if (digits.startsWith("80") && digits.length === 11) normalized = "375" + digits.slice(2);
  else if (digits.length === 9) normalized = "375" + digits;
  else return null;
  const op = normalized.substring(3, 5);
  if (!BY_OPERATOR_CODES.includes(op)) return null;
  return "+" + normalized;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashCode(code: string, phone: string): Promise<string> {
  return await sha256Hex(`${phone}:${code}`);
}

// Build a deterministic virtual email for a phone number
function phoneToEmail(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `${digits}@phone.locusfood.by`;
}

function randomPassword(): string {
  const arr = new Uint8Array(24);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !serviceKey || !anonKey) {
    console.error("Missing required env vars");
    return jsonResponse({ error: "Server configuration error" }, 500);
  }

  let body: { phone?: unknown; code?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const phone = normalizeBYPhone(body.phone);
  if (!phone) return jsonResponse({ success: false, error: "Некорректный номер телефона" });

  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!/^\d{4}$/.test(code)) return jsonResponse({ success: false, error: "Код должен состоять из 4 цифр" });

  const admin = createClient(supabaseUrl, serviceKey);

  // Find latest unverified non-expired OTP
  const nowIso = new Date().toISOString();
  const { data: otpRow, error: otpFetchError } = await admin
    .from("phone_otp_codes")
    .select("id, code_hash, attempts, expires_at, verified")
    .eq("phone", phone)
    .eq("verified", false)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (otpFetchError) {
    console.error("OTP fetch error:", otpFetchError);
    return jsonResponse({ success: false, error: "Ошибка сервера" });
  }

  if (!otpRow) {
    return jsonResponse({ success: false, error: "Код не найден или истёк. Запросите новый." });
  }

  if (otpRow.attempts >= MAX_ATTEMPTS) {
    await admin.from("phone_otp_codes").update({ verified: true }).eq("id", otpRow.id);
    return jsonResponse({ success: false, error: "Превышено число попыток. Запросите новый код." });
  }

  const expectedHash = await hashCode(code, phone);
  if (expectedHash !== otpRow.code_hash) {
    const newAttempts = otpRow.attempts + 1;
    const reachedLimit = newAttempts >= MAX_ATTEMPTS;
    await admin
      .from("phone_otp_codes")
      .update({ attempts: newAttempts, verified: reachedLimit })
      .eq("id", otpRow.id);
    return jsonResponse({
      success: false,
      error: reachedLimit
        ? "Превышено число попыток. Запросите новый код."
        : `Неверный код. Осталось попыток: ${MAX_ATTEMPTS - newAttempts}`,
    });
  }

  // Mark verified
  await admin.from("phone_otp_codes").update({ verified: true }).eq("id", otpRow.id);

  // Find or create user
  const virtualEmail = phoneToEmail(phone);
  let userId: string | null = null;
  let signInEmail = virtualEmail;

  // Existing profiles may belong to email/Google users, so use their real auth email.
  const { data: existingProfile, error: profileLookupError } = await admin
    .from("profiles")
    .select("user_id, email")
    .eq("phone", phone)
    .maybeSingle();

  if (profileLookupError) {
    console.error("Profile lookup error:", profileLookupError);
    return jsonResponse({ success: false, error: "Ошибка сервера. Попробуйте позже." });
  }

  if (existingProfile?.user_id) {
    userId = existingProfile.user_id;
    const { data: authUserData, error: authUserError } = await admin.auth.admin.getUserById(existingProfile.user_id);

    if (authUserError || !authUserData?.user?.email) {
      console.error("getUserById error:", authUserError);
      return jsonResponse({ success: false, error: "Ошибка авторизации" });
    }

    signInEmail = authUserData.user.email;

    // Ensure phone_verified flag is set on the existing profile row.
    await admin
      .from("profiles")
      .update({ phone_verified: true })
      .eq("user_id", userId);
  } else {
    const createResult = await admin.auth.admin.createUser({
      email: virtualEmail,
      email_confirm: true,
      password: randomPassword(),
      user_metadata: { phone, phone_auth: true },
    });

    if (createResult.error) {
      if (createResult.error.message?.toLowerCase().includes("already") || createResult.error.status === 422) {
        let foundId: string | null = null;
        for (let page = 1; page <= 50 && !foundId; page++) {
          const { data: list } = await admin.auth.admin.listUsers({ page, perPage: 200 });
          if (!list?.users || list.users.length === 0) break;
          const found = list.users.find((u) => u.email?.toLowerCase() === virtualEmail.toLowerCase());
          if (found) foundId = found.id;
          if (list.users.length < 200) break;
        }
        if (!foundId) {
          console.error("Could not find user despite duplicate virtual email");
          return jsonResponse({ success: false, error: "Ошибка сервера. Попробуйте позже." });
        }
        userId = foundId;
      } else {
        console.error("createUser error:", createResult.error);
        return jsonResponse({ success: false, error: "Не удалось создать аккаунт" });
      }
    } else {
      userId = createResult.data.user?.id ?? null;
    }

    if (!userId) {
      return jsonResponse({ success: false, error: "Ошибка сервера" });
    }

    // Upsert to guarantee phone is saved even if handle_new_user trigger
    // hasn't inserted the profile row yet (race condition), or if it failed.
    const { error: upsertError } = await admin
      .from("profiles")
      .upsert(
        { user_id: userId, phone, phone_verified: true, email: virtualEmail },
        { onConflict: "user_id" },
      );
    if (upsertError) {
      console.error("Profile upsert error:", upsertError);
    }

    const { data: existingRoles } = await admin
      .from("user_roles")
      .select("id")
      .eq("user_id", userId);
    if (!existingRoles || existingRoles.length === 0) {
      await admin.from("user_roles").insert({ user_id: userId, role: "buyer" });
    }
  }


  // Generate a magic link for the actual auth user email, then verify it server-side to get a session token pair.
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: signInEmail,
  });

  if (linkError || !linkData?.properties?.hashed_token) {
    console.error("generateLink error:", linkError);
    return jsonResponse({ success: false, error: "Ошибка авторизации" });
  }

  const anonClient = createClient(supabaseUrl, anonKey);
  const { data: verifyData, error: verifyError } = await anonClient.auth.verifyOtp({
    type: "magiclink",
    token_hash: linkData.properties.hashed_token,
  });

  if (verifyError || !verifyData?.session) {
    console.error("verifyOtp error:", verifyError);
    return jsonResponse({ success: false, error: "Ошибка авторизации" });
  }

  return jsonResponse({
    success: true,
    access_token: verifyData.session.access_token,
    refresh_token: verifyData.session.refresh_token,
  });
});
