import { useEffect, useRef, useState } from "react";
import { getFirstTouch } from "@/lib/siteVisits";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, ImageIcon, Loader2, Sparkles, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { trackMetaEvent } from "@/lib/metaPixel";
import { compressImage } from "@/lib/imageUtils";
import { ensureReadableBrand } from "@/lib/sellerDesign";
import { extractImageColors, pickBrandColor } from "@/lib/imageColors";
import { parseVisionAnswer, SCREENSHOT_VISION_PROMPT, screenshotToDataUrl } from "@/lib/screenshotVision";
import { ImageCropDialog } from "@/components/ImageCropDialog";
import { generationMinimumWait, MAX_STARTER_PHOTOS, starterDelivery, starterProduct, storefrontWelcomePath } from "@/lib/storeCreation";

type Step = "details" | "code" | "store" | "generating";

const GENERATION_STAGES = [
  "Изучаем ваш бренд…",
  "Подбираем цвета…",
  "Настраиваем шрифты…",
  "Рисуем кнопки и карточки…",
  "Пишем текст о вас…",
  "Готовим витрину…",
];
type StoreType = "food" | "apparel";

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** 9 цифр → «+375 29 123-45-67» */
function formatPhone(digits: string) {
  const d = digits.slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  if (!parts.length) return "+375 ";
  const [code, a, b, c] = [parts[0], parts[1] ?? "", parts[2] ?? "", parts[3] ?? ""];
  let out = `+375 ${code}`;
  if (a) out += ` ${a}`;
  if (b) out += `-${b}`;
  if (c) out += `-${c}`;
  return out;
}

/** «Chocoberry» → «chocoberry», «Своё Подворье» → «svoe-podvore» */
function slugPreview(name: string) {
  const map: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i",
    й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
    у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "",
    э: "e", ю: "yu", я: "ya",
  };
  return name
    .toLowerCase()
    .split("")
    .map((char) => map[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

const STORE_TYPES: { id: StoreType; emoji: string; title: string; hint: string }[] = [
  {
    id: "food",
    emoji: "🍰",
    title: "Еда",
    hint: "Вес, КБЖУ, сроки годности, состав, график выдачи...",
  },
  {
    id: "apparel",
    emoji: "👗",
    title: "Одежда и аксессуары",
    hint: "Размеры, цвета, доставка — для брендов и ручной работы.",
  },
];

/**
 * Онбординг продавца: имя, email и пароль → код на почту → название, тип витрины
 * и брендинг. Никаких заявок и модерации: магазин создаётся сразу.
 */
export function SellerOnboarding() {
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [code, setCode] = useState(["", "", "", ""]);
  const [storeName, setStoreName] = useState("");
  const [storeType, setStoreType] = useState<StoreType>("food");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoColors, setLogoColors] = useState<string[]>([]);
  const [businessDescription, setBusinessDescription] = useState("");
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [screenshotColors, setScreenshotColors] = useState<string[]>([]);
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [createdSlug, setCreatedSlug] = useState("");
  const [productPhotos, setProductPhotos] = useState<Array<{ id: string; url: string; title: string }>>([]);
  const [heroUrl, setHeroUrl] = useState<string | null>(null);
  const [heroCropSrc, setHeroCropSrc] = useState<string | null>(null);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [photoQueue, setPhotoQueue] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const creatingRef = useRef(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  const codeRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Если человек уже вошёл: с витриной — в кабинет, без витрины — сразу к названию
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user || cancelled) return;
      const { data: farmer } = await supabase
        .from("farmers")
        .select("slug")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (cancelled) return;
      if (farmer?.slug) window.location.assign(storefrontWelcomePath(farmer.slug));
      else setStep("store");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const sendCode = async () => {
    setError(null);
    if (name.trim().length < 2) {
      setError("Напишите, как вас зовут");
      return;
    }
    if (!isValidEmail(email.trim())) {
      setError("Введите корректный адрес электронной почты");
      return;
    }
    if (password.length < 6) {
      setError("Пароль должен быть не короче 6 символов");
      return;
    }
    setLoading(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("send-email-otp", {
        body: { email: email.trim().toLowerCase() },
      });
      const response = data as { success?: boolean; error?: string; retry_after?: number } | null;
      if (invokeError || !response?.success) {
        setError(response?.error || "Не удалось отправить код. Попробуйте ещё раз.");
        return;
      }
      setResendIn(response.retry_after ?? 60);
      setCode(["", "", "", ""]);
      setStep("code");
      window.setTimeout(() => codeRefs.current[0]?.focus(), 80);
    } catch {
      setError("Ошибка сети. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (fullCode: string) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("verify-email-otp", {
        body: {
          email: email.trim().toLowerCase(),
          code: fullCode,
          password,
          full_name: name.trim(),
        },
      });
      const response = data as {
        success?: boolean;
        access_token?: string;
        refresh_token?: string;
        error?: string;
      } | null;

      if (invokeError || !response?.success || !response.access_token || !response.refresh_token) {
        setError(response?.error || "Неверный код");
        setCode(["", "", "", ""]);
        return;
      }

      const sessionResult = await Promise.race([
        supabase.auth.setSession({
          access_token: response.access_token,
          refresh_token: response.refresh_token,
        }),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 15000)),
      ]);
      const sessionError = sessionResult === null ? new Error("timeout") : sessionResult.error;
      if (sessionError) {
        setError("Не удалось войти. Обновите страницу — аккаунт уже создан, вы сразу перейдёте к названию магазина.");
        return;
      }

      const { data: existing } = await supabase
        .from("farmers")
        .select("slug")
        .eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "")
        .maybeSingle();

      if (existing?.slug) {
        window.location.assign(storefrontWelcomePath(existing.slug));
        return;
      }

      trackMetaEvent("CompleteRegistration", { method: "email", status: true });
      setStep("store");
    } catch {
      setError("Ошибка сети. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  };

  const onCodeChange = (index: number, value: string) => {
    const digits = value.replace(/\D/g, "");
    if (!digits) {
      setCode((prev) => prev.map((item, i) => (i === index ? "" : item)));
      return;
    }
    const next = [...code];
    digits.split("").forEach((digit, offset) => {
      if (index + offset < 4) next[index + offset] = digit;
    });
    setCode(next);
    const filled = next.join("");
    if (filled.length === 4) void verifyCode(filled);
    else codeRefs.current[Math.min(index + digits.length, 3)]?.focus();
  };

  const uploadLogo = async (file: File) => {
    setError(null);
    setUploadingLogo(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData.user?.id;
      if (!userId) {
        setError("Не удалось загрузить логотип — обновите страницу и попробуйте снова.");
        return;
      }
      const compressed = await compressImage(file, "avatar");
      const ext = compressed.name.split(".").pop() || "jpg";
      const path = `${userId}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, compressed, { upsert: true, contentType: compressed.type });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      setLogoUrl(data.publicUrl);
    } catch {
      setError("Не удалось загрузить логотип. Попробуйте ещё раз.");
    } finally {
      setUploadingLogo(false);
    }
  };

  // Один горизонтальный формат для обрезки, предпросмотра и обложки витрины.
  const heroAspect = 2;
  const heroAspectClass = "aspect-[2/1]";

  const createStore = async () => {
    if (creatingRef.current || uploadingHero || uploadingPhoto || uploadingLogo || photoQueue.length) return;
    setError(null);
    if (storeName.trim().length < 2) {
      setError("Придумайте название витрины");
      return;
    }
    creatingRef.current = true;
    setLoading(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("create_seller_store" as never, {
        p_name: storeName.trim(),
        p_store_type: storeType,
      } as never);
      if (rpcError) {
        const message = (rpcError as { message?: string }).message || "";
        setError(
          message.includes("NAME_TOO_LONG")
            ? "Название слишком длинное — до 60 символов"
            : "Не получилось создать витрину. Попробуйте ещё раз.",
        );
        return;
      }
      const result = data as unknown as { id?: string; slug?: string; created?: boolean };
      if (!result.id || !result.slug) throw new Error("Store missing");
      const palette = [...logoColors, ...screenshotColors];
      const fallbackBrand = ensureReadableBrand(pickBrandColor(palette) || "#2F5D45");

      // Базовый бренд сохраняем сразу: даже если нейросеть не ответит, витрина в цветах логотипа.
      if (result.id) {
        const { error: updateError } = await supabase
          .from("farmers")
          .update({
            photo_url: logoUrl || null,
            theme: fallbackBrand,
            description: businessDescription.trim() || null,
            ...(result.created ? starterDelivery(storeType) : {}),
            ...(result.created ? { acquisition: (getFirstTouch() ?? { source: "direct", at: new Date().toISOString() }) as never } : {}),
            ...(heroUrl ? { hero_media_url: heroUrl, hero_media_type: "image" } : {}),
          })
          .eq("id", result.id);
        if (updateError) throw updateError;
      }

      if (productPhotos.length) {
        const { error: draftsError } = await supabase.from("products").upsert(
          productPhotos.map((photo, index) => starterProduct(result.id as string, photo, index, storeType)),
          { onConflict: "id" },
        );
        if (draftsError) throw draftsError;
      }

      trackMetaEvent("StartTrial", { store_type: storeType });
      void supabase.functions.invoke("send-seller-application-notification", {
        body: {
          name: storeName.trim(),
          phone: "",
          email: email.trim().toLowerCase(),
          store_type: storeType,
          slug: result.slug || slug,
        },
      });

      setCreatedSlug(result.slug || slug);
      setStep("generating");
      void runGeneration(result.slug || slug);

    } catch {
      setError("Ошибка сети. Попробуйте ещё раз.");
    } finally {
      creatingRef.current = false;
      setLoading(false);
    }
  };

  const uploadHeroPhoto = async (blob: Blob) => {
    if (heroCropSrc) URL.revokeObjectURL(heroCropSrc);
    setHeroCropSrc(null);
    const file = new File([blob], "hero.jpg", { type: "image/jpeg" });
    setUploadingHero(true);
    setError(null);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("No session");
      const image = await compressImage(file, "banner");
      const path = `${data.user.id}/hero-${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage.from("product-images").upload(path, image, { contentType: image.type });
      if (uploadError) throw uploadError;
      setHeroUrl(supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl);
    } catch {
      setError("Не удалось загрузить обложку. Попробуйте ещё раз.");
    } finally {
      setUploadingHero(false);
    }
  };

  const uploadProductPhoto = async (blob: Blob) => {
    setUploadingPhoto(true);
    setError(null);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("No session");
      const id = crypto.randomUUID();
      const image = await compressImage(new File([blob], `${id}.jpg`, { type: "image/jpeg" }), "product");
      const path = `${data.user.id}/starter-${id}.jpg`;
      const { error: uploadError } = await supabase.storage.from("product-images").upload(path, image, { contentType: image.type });
      if (uploadError) throw uploadError;
      const { data: uploaded } = supabase.storage.from("product-images").getPublicUrl(path);
      setProductPhotos((current) => [...current, { id, url: uploaded.publicUrl, title: "" }]);
    } catch {
      setError("Не удалось загрузить фото товара. Попробуйте ещё раз.");
    } finally {
      setUploadingPhoto(false);
      setPhotoQueue((current) => {
        if (current[0]) URL.revokeObjectURL(current[0]);
        return current.slice(1);
      });
    }
  };

  /** Нейросеть подбирает стиль; экран ожидания держим не меньше 30/60 секунд. */
  const runGeneration = async (slugOverride?: string) => {
    const targetSlug = slugOverride || createdSlug;
    setGenerationFailed(false);
    setProgress(0);
    setStageIndex(0);
    const minWait = generationMinimumWait(!!screenshotPreview);
    const startedAt = Date.now();
    const ticker = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setProgress(Math.min(96, (elapsed / minWait) * 100));
      setStageIndex(Math.min(GENERATION_STAGES.length - 1, Math.floor((elapsed / minWait) * GENERATION_STAGES.length)));
    }, 500);
    let ok = false;
    try {
      // Нейросеть смотрит скриншот Instagram; при сбое остаются цвета, посчитанные в браузере
      let visionColors: string[] = [];
      let visionStyle = "";
      let visionPalette: ReturnType<typeof parseVisionAnswer>["palette"] = null;
      if (screenshotFile) {
        try {
          const image = await screenshotToDataUrl(screenshotFile);
          if (image) {
            const { data: vision } = await supabase.functions.invoke("vision-deepseek", {
              body: { image, prompt: `${SCREENSHOT_VISION_PROMPT}\nНиша: ${storeType}. Описание бизнеса: ${businessDescription.trim().slice(0, 500)}` },
            });
            const parsedVision = parseVisionAnswer((vision as { text?: string } | null)?.text);
            visionColors = parsedVision.colors;
            visionStyle = parsedVision.style;
            visionPalette = parsedVision.palette;
          }
        } catch {
          /* продолжаем без распознавания */
        }
      }
      const { data, error: fnError } = await supabase.functions.invoke("generate-store-style", {
        body: {
          name: storeName.trim(),
          description: businessDescription.trim(),
          store_type: storeType,
          colors: [...visionColors, ...logoColors, ...screenshotColors].slice(0, 12),
          vision_colors: visionColors,
          vision_style: visionStyle,
          vision_palette: visionPalette,
          has_screenshot: !!screenshotPreview,
          products: productPhotos.map((photo) => ({ id: photo.id, title: photo.title.trim().slice(0, 100) })),
        },
      });
      ok = !fnError && !!data && !(data as { error?: string }).error;
    } catch {
      ok = false;
    }
    const rest = minWait - (Date.now() - startedAt);
    if (rest > 0) await new Promise((resolve) => window.setTimeout(resolve, rest));
    window.clearInterval(ticker);
    if (!ok) {
      setGenerationFailed(true);
      return;
    }
    setProgress(100);
    window.location.assign(storefrontWelcomePath(targetSlug));
  };

  const goBack = () => {
    if (step === "code") setStep("details");
    else navigate(-1);
  };

  const backLabel = step === "code" ? "Изменить данные" : "Назад";

  const slug = slugPreview(storeName);
  const factPlaceholder =
    storeType === "apparel"
      ? "Локальный бренд льняной одежды из Витебска"
      : "Авторские торты и бенто на заказ";

  return (
    <div className="flex min-h-screen flex-col bg-[#FCFBF9]">
      <header className="flex h-16 items-center justify-between px-4">
        <Link to="/" className="font-['Fraunces'] text-[22px] leading-none tracking-[-0.03em] text-[#1A1A1A]">
          Locus<span className="text-[#E5453D]">.</span>
        </Link>
        {(step === "details" || step === "code") && (
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[#6B655C]"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </button>
        )}
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
        {/* Прогресс */}
        <div className="mb-6 flex items-center gap-1.5">
          {["details", "code", "store", "generating"].map((item, index) => (
            <span
              key={item}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors",
                index <= ["details", "code", "store", "generating"].indexOf(step) ? "bg-[#E5453D]" : "bg-[#E7E2D8]",
              )}
            />
          ))}
        </div>

        {step === "details" && (
          <div className="space-y-4">
            <div>
              <h1 className="font-['Fraunces'] text-[28px] leading-[1.1] tracking-[-0.02em] text-[#1A1A1A]">
                Создайте свою витрину
              </h1>
              <p className="mt-2 text-[14px] leading-snug text-[#6B655C]">
                Имя, почта и пароль, код из письма — магазин откроется сразу, без заявок и ожидания.
              </p>
            </div>

            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[#6B655C]">Как вас зовут?</span>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Анна"
                autoComplete="name"
                className="h-12 rounded-xl border-[#E7E2D8] bg-white text-[16px]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[#6B655C]">Электронная почта</span>
              <Input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="example@mail.com"
                className="h-12 rounded-xl border-[#E7E2D8] bg-white text-[16px]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[#6B655C]">Пароль</span>
              <Input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                autoComplete="new-password"
                placeholder="Минимум 6 символов"
                className="h-12 rounded-xl border-[#E7E2D8] bg-white text-[16px]"
              />
            </label>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-600">{error}</p>}

            <Button
              onClick={sendCode}
              disabled={loading}
              className="h-12 w-full rounded-xl bg-[#E5453D] text-[15px] font-semibold hover:bg-[#D43830]"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Получить код на почту"}
            </Button>

            <p className="text-center text-[12px] leading-snug text-[#8A8478]">
              Код придёт письмом. Он нужен, чтобы подтвердить вашу почту.
            </p>
          </div>
        )}

        {step === "code" && (
          <div className="space-y-4">
            <div>
              <h1 className="font-['Fraunces'] text-[28px] leading-[1.1] tracking-[-0.02em] text-[#1A1A1A]">
                Введите код
              </h1>
              <p className="mt-2 text-[14px] leading-snug text-[#6B655C]">
                Мы отправили 4 цифры на {email.trim().toLowerCase()}
              </p>
            </div>

            <div className="flex justify-center gap-2">
              {code.map((digit, index) => (
                <input
                  key={index}
                  ref={(element) => {
                    codeRefs.current[index] = element;
                  }}
                  value={digit}
                  onChange={(event) => onCodeChange(index, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Backspace" && !digit && index > 0) {
                      codeRefs.current[index - 1]?.focus();
                    }
                  }}
                  inputMode="numeric"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  disabled={loading}
                  aria-label={`Цифра ${index + 1}`}
                  className="h-16 w-14 rounded-xl border border-[#E7E2D8] bg-white text-center text-[26px] font-bold text-[#1A1A1A] outline-none focus:border-[#E5453D]"
                />
              ))}
            </div>

            {loading && (
              <p className="flex items-center justify-center gap-2 text-[14px] text-[#6B655C]" role="status">
                <Loader2 className="h-4 w-4 animate-spin" /> Проверяем код…
              </p>
            )}
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-600">{error}</p>}

            <div className="flex items-center justify-between text-[13px] text-[#6B655C]">
              <button type="button" onClick={() => setStep("details")} className="font-medium underline">
                Изменить данные
              </button>
              <button
                type="button"
                disabled={resendIn > 0 || loading}
                onClick={sendCode}
                className="font-medium disabled:text-[#B5AFA3]"
              >
                {resendIn > 0 ? `Отправить ещё раз через ${resendIn} с` : "Отправить код ещё раз"}
              </button>
            </div>
          </div>
        )}

        {step === "store" && (
          <div className="space-y-4">
            <div>
              <h1 className="font-['Fraunces'] text-[28px] leading-[1.1] tracking-[-0.02em] text-[#1A1A1A]">
                Создаём ваш сайт
              </h1>
              <p className="mt-2 text-[14px] leading-snug text-[#6B655C]">
                Расскажите о бизнесе — нейросеть подберёт цвета, шрифты и стиль под ваш бренд.
              </p>
            </div>

            {/* Логотип */}
            <div>
              <span className="mb-1.5 block text-[12px] font-medium text-[#6B655C]">Логотип или аватар</span>
              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#E7E2D8] bg-white/60 p-3">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F1EDE4]">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Логотип" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[24px] font-bold text-[#6B655C]">
                      {storeName.trim().charAt(0).toUpperCase() || "•"}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-[#1A1A1A]">
                    {uploadingLogo ? "Загружаем…" : logoUrl ? "Заменить логотип" : "Загрузить логотип"}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[#8A8478]">Без логотипа сайт выйдет проще</span>
                </span>
                <Upload className="h-4 w-4 shrink-0 text-[#8A8478]" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingLogo}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      void uploadLogo(file);
                      void extractImageColors(file).then(setLogoColors);
                    }
                    event.target.value = "";
                  }}
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[#6B655C]">Название бизнеса</span>
              <Input
                value={storeName}
                onChange={(event) => setStoreName(event.target.value)}
                placeholder="Chocoberry"
                maxLength={60}
                className="h-12 rounded-xl border-[#E7E2D8] bg-white text-[16px]"
              />
              <span className="mt-1.5 block text-[12px] text-[#8A8478]">
                Ваша ссылка будет: locusfood.by/seller/{slug || "nazvanie"}
              </span>
            </label>

            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-[#6B655C]">Описание бизнеса</span>
              <Textarea
                value={businessDescription}
                onChange={(event) => setBusinessDescription(event.target.value)}
                placeholder={factPlaceholder}
                maxLength={500}
                rows={3}
                className="rounded-xl border-[#E7E2D8] bg-white text-[16px]"
              />
              <span className="mt-1.5 block text-[12px] text-[#8A8478]">
                Что продаёте, для кого и какое настроение у бренда.
              </span>
            </label>

            <div>
              <span className="mb-1.5 block text-[12px] font-medium text-[#6B655C]">Ниша</span>
              <div className="space-y-2">
                {STORE_TYPES.map((type) => (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => setStoreType(type.id)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                      storeType === type.id
                        ? "border-[#E5453D] bg-white shadow-[0_6px_20px_-12px_rgba(229,69,61,0.5)]"
                        : "border-[#E7E2D8] bg-white/60",
                    )}
                  >
                    <span className="text-[22px] leading-none">{type.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-[#1A1A1A]">{type.title}</span>
                      <span className="mt-1 block text-[12.5px] leading-snug text-[#6B655C]">{type.hint}</span>
                    </span>
                    {storeType === type.id && (
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E5453D] text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Скриншот Instagram: анализируется только в браузере, на сервер не загружается */}
            <div>
              <span className="mb-1.5 block text-[12px] font-medium text-[#6B655C]">Скриншот профиля Instagram</span>
              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-[#E7E2D8] bg-white/60 p-3">
                <span className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F1EDE4]">
                  {screenshotPreview ? (
                    <img src={screenshotPreview} alt="Скриншот профиля" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-[#8A8478]" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-[#1A1A1A]">
                    {screenshotPreview ? "Заменить скриншот" : "Загрузить скриншот"}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[#8A8478]">
                    По нему подберём стиль. На сайт он не попадёт
                  </span>
                </span>
                <Upload className="h-4 w-4 shrink-0 text-[#8A8478]" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
                      setScreenshotPreview(URL.createObjectURL(file));
                      setScreenshotFile(file);
                      void extractImageColors(file, 8, { screenshot: true }).then(setScreenshotColors);
                    }
                    event.target.value = "";
                  }}
                />
              </label>
            </div>

            <section className="space-y-2">
              <h2 className="text-sm font-medium text-foreground">Обложка витрины</h2>
              {heroUrl ? (
                <div className={`relative ${heroAspectClass} overflow-hidden rounded-lg border border-border bg-muted`}>
                  <img src={heroUrl} alt="Обложка витрины" className="h-full w-full object-cover" />
                  <Button size="icon" variant="secondary" className="absolute right-1 top-1 h-8 w-8" aria-label="Удалить обложку" onClick={() => setHeroUrl(null)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <label className={`flex ${heroAspectClass} cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background text-sm text-foreground`}>
                  {uploadingHero ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {uploadingHero ? "Загружаем обложку…" : "Добавить обложку"}
                  <input type="file" accept="image/*" className="hidden" aria-label="Обложка витрины" disabled={uploadingHero} onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) setError("Выберите изображение размером до 20 МБ.");
                      else setHeroCropSrc(URL.createObjectURL(file));
                    }
                    event.target.value = "";
                  }} />
                </label>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">Фото для шапки сайта: процесс работы, мастерская или атмосферный кадр. После выбора обрежете его под формат витрины. Необязательно.</p>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-foreground">Первые товары</h2>
                <span className="text-xs text-muted-foreground">{productPhotos.length} / {MAX_STARTER_PHOTOS}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {productPhotos.map((photo, index) => (
                  <div key={photo.id} className="space-y-2">
                    <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
                      <img src={photo.url} alt={`Товар ${index + 1}`} className="h-full w-full object-cover" />
                      <Button size="icon" variant="secondary" className="absolute right-1 top-1 h-8 w-8" aria-label={`Удалить фото ${index + 1}`} onClick={() => setProductPhotos((current) => current.filter((item) => item.id !== photo.id))}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <Input aria-label={`Название товара ${index + 1}`} placeholder="Название (необязательно)" maxLength={100} value={photo.title} onChange={(event) => setProductPhotos((current) => current.map((item) => item.id === photo.id ? { ...item, title: event.target.value } : item))} />
                  </div>
                ))}
              </div>
              {productPhotos.length < MAX_STARTER_PHOTOS && (
                <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background text-sm text-foreground">
                  {uploadingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {uploadingPhoto ? "Загружаем фото…" : "Добавить фото товаров"}
                  <input type="file" accept="image/*" multiple className="hidden" aria-label="Фото товаров" disabled={uploadingPhoto || photoQueue.length > 0} onChange={(event) => {
                    const files = Array.from(event.target.files || []);
                    if (files.some((file) => !file.type.startsWith("image/") || file.size > 20 * 1024 * 1024)) {
                      setError("Выберите изображения размером до 20 МБ каждое.");
                    } else {
                      setPhotoQueue(files.slice(0, MAX_STARTER_PHOTOS - productPhotos.length).map((file) => URL.createObjectURL(file)));
                    }
                    event.target.value = "";
                  }} />
                </label>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">Каждое фото станет товаром-черновиком. Карточки сохранятся как черновики — цены, состав и публикацию вы настроите после создания.</p>
            </section>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-600">{error}</p>}

            <Button
              onClick={createStore}
              disabled={loading || uploadingLogo || uploadingHero || uploadingPhoto || photoQueue.length > 0}
              className="h-12 w-full rounded-xl bg-[#E5453D] text-[15px] font-semibold hover:bg-[#D43830]"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Создать"}
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-center text-[12px] text-[#8A8478]">
              <Sparkles className="h-3.5 w-3.5" />
              30 дней бесплатно, карта не нужна
            </p>
          </div>
        )}

        {step === "generating" && (
          <div className="flex min-h-[60vh] flex-col items-center justify-center text-center" role="status">
            {!generationFailed ? (
              <>
                <div className="relative flex h-24 w-24 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#E5453D]/15" />
                  <span className="absolute inset-2 animate-pulse rounded-full bg-[#E5453D]/20" />
                  <Sparkles className="relative h-9 w-9 text-[#E5453D]" />
                </div>
                <h1 className="mt-8 font-['Fraunces'] text-[26px] leading-[1.15] tracking-[-0.02em] text-[#1A1A1A]">
                  Ваш сайт создаётся, подождите
                </h1>
                <p className="mt-3 min-h-[20px] text-[14px] text-[#6B655C]">{GENERATION_STAGES[stageIndex]}</p>
                <div className="mt-6 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[#E7E2D8]">
                  <div
                    className="h-full rounded-full bg-[#E5453D] transition-[width] duration-1000 ease-linear"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </>
            ) : (
              <>
                <h1 className="font-['Fraunces'] text-[24px] leading-[1.15] tracking-[-0.02em] text-[#1A1A1A]">
                  Сейчас нейросеть создаёт сайты другим, попробуйте позже
                </h1>
                <p className="mt-3 text-[14px] text-[#6B655C]">
                  Ваш магазин уже создан — оформление можно настроить в панели в любой момент.
                </p>
                <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
                  <Button
                    onClick={() => void runGeneration()}
                    className="h-12 w-full rounded-xl bg-[#E5453D] text-[15px] font-semibold hover:bg-[#D43830]"
                  >
                    Попробовать ещё раз
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => window.location.assign(storefrontWelcomePath(createdSlug))}
                    className="h-12 w-full rounded-xl text-[15px]"
                  >
                    Перейти на мой сайт
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </main>
      <ImageCropDialog key={heroCropSrc || "no-hero"} open={!!heroCropSrc} imageSrc={heroCropSrc} title="Обложка витрины" aspect={heroAspect} onCropped={(blob) => void uploadHeroPhoto(blob)} onCancel={() => {
        if (heroCropSrc) URL.revokeObjectURL(heroCropSrc);
        setHeroCropSrc(null);
      }} />
      <ImageCropDialog key={photoQueue[0] || "no-photo"} open={!!photoQueue[0] && !uploadingPhoto} imageSrc={photoQueue[0] || null} title="Фото товара" onCropped={(blob) => void uploadProductPhoto(blob)} onCancel={() => setPhotoQueue((current) => {
        if (current[0]) URL.revokeObjectURL(current[0]);
        return current.slice(1);
      })} />
    </div>
  );
}
