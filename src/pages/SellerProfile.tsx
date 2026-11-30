import { useParams, Link, useNavigate } from "react-router-dom";
import { Header } from "@/components/Header";
import { SellerProductCard } from "@/components/seller/SellerProductCard";
import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { SEO } from "@/components/SEO";
import { usePickupLabels } from "@/hooks/usePickupLabels";
import { useProductsRequiredFields } from "@/hooks/useProductsRequiredFields";
import { compareSellerCategories } from "@/lib/sellerCategoryOrder";
import { SellerHero } from "@/components/seller/SellerHero";
import { SellerAbout } from "@/components/seller/SellerAbout";
import { SellerContactIcons } from "@/components/seller/SellerContactIcons";
import { SellerDelivery } from "@/components/seller/SellerDelivery";
import { SellerApparelTrust } from "@/components/seller/SellerApparelTrust";
import { SellerTrustFooter, type SellerContacts } from "@/components/seller/SellerTrustFooter";
import { SellerStickyCart } from "@/components/seller/SellerStickyCart";
import { isApparelStore } from "@/lib/storefrontKind";
import { isLegacyTheme, sellerThemeStyle } from "@/lib/sellerTheme";
import { loadDesignFont, normalizeDesign, sellerDesignStyle } from "@/lib/sellerDesign";
import { SellerCategoryTabs, catSectionId } from "@/components/seller/SellerCategoryTabs";
import { useAuth } from "@/contexts/AuthContext";
import { OwnerSetupBar } from "@/components/seller/OwnerSetupBar";
import { Input } from "@/components/ui/input";

/** Одна ссылка для быстрой связи: мессенджер важнее телефона. */
function sellerContactHref(contacts?: SellerContacts | null): string | null {
  if (!contacts) return null;
  const telegram = contacts.telegram?.trim();
  if (telegram) return `https://t.me/${telegram.replace(/^@/, "")}`;
  const whatsapp = contacts.whatsapp?.trim();
  if (whatsapp) return `https://wa.me/${whatsapp.replace(/\D/g, "")}`;
  const viber = contacts.viber?.trim();
  if (viber) return `viber://chat?number=${viber.replace(/\D/g, "")}`;
  const phone = contacts.phone?.trim();
  if (phone) return `tel:${phone.replace(/[^\d+]/g, "")}`;
  return null;
}

interface Farmer {
  id: string;
  user_id?: string | null;
  slug?: string | null;
  name: string;
  description: string | null;
  about_text?: string | null;
  district: string;
  village: string | null;
  city?: string | null;
  photo_url: string | null;
  rating?: number | null;
  hero_media_url?: string | null;
  hero_media_type?: string | null;
  unique_fact?: string | null;
  delivery_terms?: string | null;
  delivery_enabled?: boolean | null;
  pickup_enabled?: boolean | null;
  street?: string | null;
  address_details?: string | null;
  contacts?: SellerContacts | null;
  theme?: string | null;
  design?: unknown;
  plan?: string | null;
  store_type?: string | null;
  trial_ends_at?: string | null;
}

interface Product {
  id: string;
  name: string;
  price: number;
  oldPrice?: number;
  discount?: number;
  image: string;
  category: string;
  categoryName?: string;
  categoryEmoji?: string | null;
  categorySort?: number;
  rating: number | null;
  reviews: number;
  seller: string;
  description: string;
  inStock: boolean;
  deliveryDays: number;
  unit: string;
  slug?: string;
  isNew?: boolean;
  farmer_id?: string;
  prep_time_minutes?: number;
  order_lead_time_hours?: number;
}

export default function SellerProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [farmer, setFarmer] = useState<Farmer | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [totalReviewCount, setTotalReviewCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsLoadError, setProductsLoadError] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const pickupLabels = usePickupLabels(products as never);
  const productIds = useMemo(() => products.map((product) => product.id), [products]);
  const { data: requiredFieldIds = new Set<string>() } = useProductsRequiredFields(productIds);

  /** Наборы первыми, остальные категории — в существующем порядке. */
  const groupedProducts = useMemo(() => {
    const map = new Map<
      string,
      { slug: string; name: string; emoji: string | null; sort: number; items: Product[] }
    >();
    products.forEach((p) => {
      const slug = p.category || "other";
      if (!map.has(slug)) {
        map.set(slug, {
          slug,
          name: p.categoryName || "Другое",
          emoji: p.categoryEmoji || null,
          sort: p.categorySort ?? 999,
          items: [],
        });
      }
      const group = map.get(slug);
      if (group) group.items.push(p);
    });
    return Array.from(map.values()).sort(compareSellerCategories);
  }, [products]);

  useScrollRestoration();

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      if (!id) {
        setIsLoading(false);
        setProductsLoading(false);
        return;
      }

      setIsLoading(true);
      setProductsLoading(true);
      setProductsLoadError(false);
      setFarmer(null);
      setProducts([]);
      setAverageRating(null);
      setTotalReviewCount(0);

      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      let farmerData: any = null;
      let farmerError: any = null;

      // Only request columns visible to anonymous visitors.
      const safeCols =
        "id, name, description, about_text, district, village, photo_url, city, slug, rating, is_blocked, created_at, user_id, hero_media_url, hero_media_type, unique_fact, delivery_terms, delivery_enabled, pickup_enabled, street, address_details, contacts, theme, plan, trial_ends_at, store_type, design";

      if (!isUUID) {
        const res = await supabase.from("farmers").select(safeCols).eq("slug", id).single();
        farmerData = res.data;
        farmerError = res.error;
      }

      if (!farmerData) {
        const res = await supabase.from("farmers").select(safeCols).eq("id", id).single();
        farmerData = res.data;
        farmerError = res.error;
      }

      if (cancelled) return;
      if (farmerError || !farmerData) {
        console.error("Error fetching farmer:", farmerError);
        setIsLoading(false);
        setProductsLoading(false);
        return;
      }

      // Старая UUID-ссылка → заменяем на slug-версию (склейка дублей для SEO).
      if (isUUID && farmerData.slug && farmerData.slug !== id) {
        navigate(`/seller/${farmerData.slug}${window.location.search}`, { replace: true });
        return;
      }

      // Шапка появляется сразу; товары, отзывы и статистика не ждут друг друга.
      setFarmer(farmerData);
      setIsLoading(false);

      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get("ref")) {
        localStorage.setItem("referrer_farmer_id", farmerData.id);
        localStorage.setItem("referrer_farmer_slug", farmerData.slug || farmerData.id);
        localStorage.setItem("referrer_farmer_ts", Date.now().toString());
      }

            const { data: productsData, error: productsError } = await supabase
        .from("products")
        .select(`
          id, title, slug, price, old_price, image_url, unit, is_new, farmer_id,
          category_id, category_label, prep_time_minutes, order_lead_time_hours,
          description, composition, shelf_life
        `)
        .eq("farmer_id", farmerData.id)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (cancelled) return;
      if (productsError) {
        console.error("Error fetching seller products:", productsError);
        setProductsLoadError(true);
        setProductsLoading(false);
        return;
      }

      const productRows = productsData || [];

      const productIds = productRows.map((p) => p.id);
      const { data: variantsData } = productIds.length
        ? await supabase
            .from("product_variants")
            .select("id, product_id, label, price, unit, sort_order")
            .in("product_id", productIds)
            .order("sort_order")
        : { data: [] as { id: string; product_id: string; label: string; price: number; unit: string }[] };

      const variantsByProduct = new Map<string, { id: string; label: string; price: number; unit: string }[]>();
      (variantsData ?? []).forEach((v) => {
        const list = variantsByProduct.get(v.product_id) ?? [];
        list.push({ id: v.id, label: v.label, price: v.price, unit: v.unit });
        variantsByProduct.set(v.product_id, list);
      });
      const mappedProducts: Product[] = productRows.map((p) => ({
        id: p.id,
        name: p.title,
        slug: (p as any).slug || undefined,
        price: p.price,
        oldPrice: p.old_price || undefined,
        discount: p.old_price ? Math.round((1 - p.price / p.old_price) * 100) : undefined,
        image:
          p.image_url ||
          "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=400&h=400&fit=crop",
        category: (p as { category_label?: string | null }).category_label || "all",
        categoryName: (p as { category_label?: string | null }).category_label || "Все товары",
        categoryEmoji: null,
        categorySort: 0,
        variants: variantsByProduct.get(p.id) ?? [],
        rating: null,
        reviews: 0,
        seller: farmerData.name,
        description: (p as any).description || "",
        composition: (p as any).composition ?? null,
        shelfLife: (p as any).shelf_life ?? null,
        inStock: true,
        deliveryDays: 2,
        unit: p.unit,
        isNew: p.is_new || false,
        farmer_id: p.farmer_id,
        prep_time_minutes: p.prep_time_minutes || 0,
        order_lead_time_hours: (p as any).order_lead_time_hours || 0,
      }));

      // Карточки не блокируются запросом отзывов.
      setProducts(mappedProducts);
      setProductsLoading(false);

      if (!productRows.length) return;

      const { data: reviewsData, error: reviewsError } = await supabase
        .from("reviews")
        .select("product_id, rating")
        .in("product_id", productRows.map((p) => p.id));

      if (cancelled) return;
      if (reviewsError) {
        console.error("Error fetching seller reviews:", reviewsError);
        return;
      }

      const productRatings: Record<string, { sum: number; count: number }> = {};
      reviewsData?.forEach((r) => {
        if (!productRatings[r.product_id]) {
          productRatings[r.product_id] = { sum: 0, count: 0 };
        }
        productRatings[r.product_id].sum += r.rating;
        productRatings[r.product_id].count += 1;
      });

      const allSum = Object.values(productRatings).reduce((sum, rating) => sum + rating.sum, 0);
      const allCount = Object.values(productRatings).reduce((sum, rating) => sum + rating.count, 0);
      setTotalReviewCount(allCount);
      setAverageRating(allCount > 0 ? allSum / allCount : null);
      setProducts((current) => current.map((product) => {
        const rating = productRatings[product.id];
        return {
          ...product,
          rating: rating ? rating.sum / rating.count : null,
          reviews: rating?.count || 0,
        };
      }));
    };

    void fetchData().catch((loadError) => {
      if (cancelled) return;
      console.error("Error loading seller storefront:", loadError);
      setIsLoading(false);
      setProductsLoading(false);
      setProductsLoadError(true);
    });

    return () => {
      cancelled = true;
    };
  }, [id, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="mx-auto w-full max-w-3xl animate-pulse px-3 pt-2" aria-busy="true">
          <span className="sr-only" role="status">Загружаем магазин…</span>
          <div className="h-[190px] rounded-3xl bg-secondary sm:h-56" />
          <div className="mx-auto mt-4 h-4 w-2/3 rounded-full bg-secondary" />
          <div className="mx-auto mt-3 h-9 w-40 rounded-full bg-secondary" />
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="overflow-hidden rounded-xl bg-card">
                <div className="aspect-square bg-secondary" />
                <div className="space-y-2 p-3">
                  <div className="h-4 w-4/5 rounded bg-secondary" />
                  <div className="h-4 w-1/2 rounded bg-secondary" />
                  <div className="h-9 rounded-lg bg-secondary" />
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (!farmer) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-16 text-center">
          <h1 className="text-xl font-bold text-foreground mb-2">Продавец не найден</h1>
          <Link to="/" className="text-primary hover:underline">
            На главную Locus
          </Link>
        </main>
      </div>
    );
  }

  const themeName = isLegacyTheme(farmer.theme) ? (farmer.theme as string) : "forest";
  const apparelTemplate = farmer.store_type === "apparel" || farmer.store_type === "craft" || isApparelStore(products);
  const themeStyle = { ...sellerThemeStyle(farmer.theme), ...sellerDesignStyle(farmer.design, apparelTemplate) };
  loadDesignFont(farmer.design);
  const headerStyle = normalizeDesign(farmer.design).header_style || "gradient";
  const themeClassName = isLegacyTheme(farmer.theme) ? `seller-theme-${themeName}` : "";
  const sellerSlug = farmer.slug || farmer.id;
  const isOwner = !!user && user.id === farmer.user_id;

  // Карточка товара — та же, что на главной странице маркетплейса
  const openProduct = (product: { slug?: string | null; id: string }) => {
    navigate(`/product/${product.slug || product.id}`);
  };
  const locationLabel = farmer.city?.trim() || farmer.village?.trim() || null;

  // Шаблон одежды: только реальные способы получения и адреса продавца
  const storefrontIsApparel =
    farmer.store_type === "apparel" || farmer.store_type === "craft" || isApparelStore(products);
  const canShowContacts = true;

  return (
    <div className={`${themeClassName} ${storefrontIsApparel ? "seller-apparel" : ""} min-h-screen bg-background pb-0`} style={themeStyle} data-seller-header={headerStyle}>
      {!storefrontIsApparel && <Header />}
      <SEO
        title={
          storefrontIsApparel
            ? `${farmer.name} — одежда и аксессуары${locationLabel ? ` в ${locationLabel}` : ""}`
            : `${farmer.name} — фермерские продукты на Locus`
        }
        description={
          storefrontIsApparel
            ? farmer.unique_fact ||
              farmer.description ||
              `${farmer.name}: одежда и аксессуары${locationLabel ? ` в ${locationLabel}` : ""}. Заказ без регистрации.`
            : farmer.unique_fact || farmer.description || `Продукты от ${farmer.name}. ${farmer.district}.`
        }
        image={farmer.hero_media_type === "image" ? farmer.hero_media_url || undefined : farmer.photo_url || undefined}
        canonical={`https://locusfood.by/seller/${sellerSlug}`}
        jsonLd={
          storefrontIsApparel
            ? {
                "@context": "https://schema.org",
                "@type": "ClothingStore",
                name: farmer.name,
                address: farmer.city || undefined,
                image: farmer.hero_media_url || undefined,
              }
            : undefined
        }
      />
      <div className="mx-auto w-full max-w-6xl bg-[hsl(var(--seller-bg))]">
      {isOwner && <OwnerSetupBar isApparel={storefrontIsApparel} />}
      {/* 1. Компактная шапка: имя, статус, рейтинг, связь */}
      <SellerHero
        name={farmer.name}
        coverUrl={
          farmer.hero_media_url && farmer.hero_media_type !== "video"
            ? farmer.hero_media_url
            : products[0]?.image ?? null
        }
        description={farmer.unique_fact || farmer.description}
        locationLabel={locationLabel}
        rating={averageRating ?? farmer.rating}
        reviewCount={totalReviewCount}
        productsCount={products.length}
        productsLoading={productsLoading}
        avatarUrl={farmer.photo_url}
        sellerSlug={sellerSlug}
        contactHref={canShowContacts ? sellerContactHref(farmer.contacts) : null}
        instagram={farmer.contacts?.instagram}
        isApparel={storefrontIsApparel}
        onSearch={() => setSearchOpen(open => !open)}
      />

      {storefrontIsApparel && (
        <SellerApparelTrust
          deliveryEnabled={farmer.delivery_enabled}
          pickupEnabled={farmer.pickup_enabled}
          city={locationLabel}
        />
      )}

      <main className="mx-auto w-full bg-[hsl(var(--seller-bg))] pb-2 pt-1.5">
        {/* 2. Условия получения — до каталога, чтобы снять страх доставки */}
        {!storefrontIsApparel && <SellerDelivery
          deliveryEnabled={farmer.delivery_enabled}
          deliveryTerms={farmer.delivery_terms}
          pickupEnabled={farmer.pickup_enabled}
          city={farmer.city}
          street={farmer.street}
          addressDetails={farmer.address_details}
          isApparel={farmer.store_type === "apparel" || farmer.store_type === "craft" || isApparelStore(products)}
        />}

        {storefrontIsApparel && <div className="flex items-baseline justify-between px-5 pb-2 pt-5"><h2 className="font-serif text-[26px] font-normal text-foreground">Коллекция</h2><span className="text-[11px] text-muted-foreground">{products.length} {products.length === 1 ? "товар" : "товара"}</span></div>}
        {storefrontIsApparel && searchOpen && <div className="px-5 pb-3"><Input autoFocus type="search" aria-label="Найти товар" placeholder="Название товара" value={search} onChange={e => setSearch(e.target.value)} /></div>}

        <SellerCategoryTabs
          categories={groupedProducts.map((g) => ({ slug: g.slug, name: g.name, emoji: g.emoji }))}
          isApparel={storefrontIsApparel}
          onSelect={storefrontIsApparel ? setCategory : undefined}
        />

        <div className={storefrontIsApparel ? "px-5 pt-1" : "px-3 pt-2"}>
          {/* 4. Каталог по категориям */}
          <div id="seller-catalog" className="scroll-mt-2">
            {productsLoading ? (
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3" aria-busy="true">
                <span className="sr-only" role="status">Загружаем товары…</span>
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="animate-pulse overflow-hidden rounded-xl bg-card">
                    <div className="aspect-square bg-secondary" />
                    <div className="space-y-2 p-3">
                      <div className="h-4 w-4/5 rounded bg-secondary" />
                      <div className="h-4 w-1/2 rounded bg-secondary" />
                      <div className="h-9 rounded-lg bg-secondary" />
                    </div>
                  </div>
                ))}
              </div>
            ) : productsLoadError ? (
              <div className="py-8 text-center text-muted-foreground" role="alert">
                Не удалось загрузить товары. Обновите страницу.
              </div>
            ) : products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-300 px-4 py-10 text-center">
                <p className="text-[15px] font-medium text-neutral-900">Скоро здесь появятся вещи</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] leading-relaxed text-neutral-500">
                  {storefrontIsApparel
                    ? "Магазин готовит первую коллекцию. Загляните позже или напишите продавцу — подскажем, когда будет готово."
                    : "Продавец ещё не добавил товары."}
                </p>
              </div>
            ) : (
              groupedProducts.filter(group => !storefrontIsApparel || category === 'all' || category === group.slug).map((group, groupIndex) => (
                <section key={group.slug} id={catSectionId(group.slug)} className="mb-5 scroll-mt-3">
                  {(!storefrontIsApparel || groupedProducts.length > 1) && <h2
                    className={
                      storefrontIsApparel
                        ? "mb-3 font-serif text-[23px] font-medium text-foreground"
                        : "mb-2 font-sans text-[18px] font-bold tracking-tight text-foreground md:text-2xl"
                    }
                  >
                    {group.emoji ? `${group.emoji} ` : ""}
                    {group.name}
                  </h2>}
                  <div
                    className={
                      storefrontIsApparel
                        ? "grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 md:gap-x-5 md:gap-y-7"
                        : "grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3"
                    }
                  >
                    {group.items.filter(product => !storefrontIsApparel || product.name.toLowerCase().includes(search.toLowerCase())).map((product, index) => (
                      <SellerProductCard
                        key={product.id}
                        product={product as never}
                        pickupLabel={pickupLabels.get(product.id)}
                        hasRequiredFields={requiredFieldIds.has(product.id)}
                        priority={groupIndex === 0 && index < 2}
                        isApparel={farmer.store_type === "apparel" || farmer.store_type === "craft" || isApparelStore(products)}
                        onOpen={() => openProduct(product)}
                      />
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>

          {storefrontIsApparel && search && !products.some(p => p.name.toLowerCase().includes(search.toLowerCase()) && (category === 'all' || p.category === category)) && <p role="status" className="py-8 text-center text-sm text-muted-foreground">Товары не найдены</p>}

          {storefrontIsApparel ? (
            <section className="mt-10 border-t border-border pt-7" aria-label="О бренде и сервисе">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">О бренде и сервисе</p>
              <h2 className="mt-2 font-serif text-[28px] font-normal leading-tight text-foreground">{farmer.name}</h2>
              <SellerAbout
                name={farmer.name}
                aboutText={farmer.about_text || farmer.description}
                photoUrl={farmer.photo_url}
                isApparel
              />
              <SellerDelivery
                deliveryEnabled={farmer.delivery_enabled}
                deliveryTerms={farmer.delivery_terms}
                pickupEnabled={farmer.pickup_enabled}
                city={farmer.city}
                street={farmer.street}
                addressDetails={farmer.address_details}
                isApparel
              />
              {canShowContacts && <SellerContactIcons contacts={farmer.contacts} />}
              <SellerTrustFooter
                name={farmer.name}
                sellerSlug={sellerSlug}
                rating={averageRating}
                reviewCount={totalReviewCount}
                isApparel
              />
            </section>
          ) : (
            <>
              <SellerAbout
                name={farmer.name}
                aboutText={farmer.about_text || farmer.description}
                photoUrl={farmer.photo_url}
              />
              {canShowContacts && <SellerContactIcons contacts={farmer.contacts} />}
              <SellerTrustFooter
                name={farmer.name}
                sellerSlug={sellerSlug}
                rating={averageRating}
                reviewCount={totalReviewCount}
              />
            </>
          )}

          {/* 9. Плашка платформы: витрина — на Locus */}
          <p className="pt-1 text-center text-[11.5px] leading-relaxed text-muted-foreground">
            Сайт работает на платформе{" "}
            <Link to="/" className="font-semibold text-foreground/80 hover:text-foreground">
              Locus
            </Link>
            <span className="mx-1.5 text-border">•</span>
            <Link to="/seller-application" className="hover:text-foreground">
              Создать свою витрину
            </Link>
          </p>
        </div>
      </main>
      </div>

      {/* 9. Плавающая корзина ведёт на единый checkout для всего сайта */}
      <SellerStickyCart farmerId={farmer.id} onCheckout={() => navigate("/checkout")} />
    </div>
  );
}
