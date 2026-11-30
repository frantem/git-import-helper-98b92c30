import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { compressImage } from "@/lib/imageUtils";
import { ArrowLeft, Share2, Star, ShoppingCart, Loader2, ChevronRight } from "lucide-react";

import { useSellerNavContext } from "@/hooks/useSellerNavContext";
import { ProductReviews } from "@/components/ProductReviews";
import { useCart } from "@/contexts/CartContext";
import { CartItemCustomField, CartItemAddon } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useState, useEffect, useCallback, useMemo } from "react";
import { cn } from "@/lib/utils";
import { parseApparelSizes } from "@/lib/apparelSizes";
import { sellerThemeStyle } from "@/lib/sellerTheme";
import { sellerDesignStyle } from "@/lib/sellerDesign";
import { formatPrice, calculateOldPrice } from "@/lib/priceUtils";
import { BynSymbol } from "@/components/ui/byn-symbol";

import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { useProduct } from "@/hooks/useProduct";
import { useProductCustomFields } from "@/hooks/useProductCustomFields";
import { SEO } from "@/components/SEO";
import { useSeoTemplates } from "@/hooks/useSeoTemplates";
import { trackMetaEvent } from "@/lib/metaPixel";
import { formatRelativeTime } from "@/lib/pickupUtils";
import { usePickupLabels } from "@/hooks/usePickupLabels";

import { MapPin, Store } from "lucide-react";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { ProductImageLightbox } from "@/components/ProductImageLightbox";
import { ApparelSizeGuide } from "@/components/seller/ApparelSizeGuide";
interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  text: string;
  createdAt: string;
  images?: string[];
}


export default function Product() {
  const {
    id
  } = useParams();
  const [searchParams] = useSearchParams();
  const requestedSize = searchParams.get("size")?.trim().toUpperCase() || null;
  const navigate = useNavigate();
  // Пришли с витрины продавца — держим опыт моно-магазина
  const sellerCtx = useSellerNavContext();
  const sellerSlug = sellerCtx?.sellerSlug ?? null;
  const {
    addToCart,
    items,
    updateQuantity,
    removeFromCart,
    getItemKey
  } = useCart();
  const {
    user
  } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});
  const [selectedCheckboxAddons, setSelectedCheckboxAddons] = useState<Set<string>>(new Set());
  const [selectedRadioAddon, setSelectedRadioAddon] = useState<string | null>(null);
  

  // Show toast if redirected from product card with required fields
  useEffect(() => {
    if (searchParams.get("fill_required") === "true") {
      toast.info("Заполните обязательные поля перед добавлением в корзину");
    }
  }, [searchParams]);

  // Determine if ID is UUID (from database)
  const isUUID = id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  // Use cached product data
  const {
    data: productData,
    isLoading: isLoadingProduct
  } = useProduct(id);

  const dbProduct = productData?.product || null;
  const productImages = productData?.images || [];
  const variants = productData?.variants || [];
  const farmerRating = productData?.farmerRating || null;
  const farmerReviewCount = productData?.farmerReviewCount || 0;

  const addons = productData?.addons || [];
  // Custom fields
  const {
    data: customFields = []
  } = useProductCustomFields(dbProduct?.id);
  const { data: seoTemplates } = useSeoTemplates();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);


  // Build farmer location string. Street/address_details are private and only
  // shared with authenticated buyers at checkout; the public product page shows city only.
  const farmerCity = dbProduct?.farmers?.city;
  const storeType = dbProduct?.farmers?.store_type ?? null;
  const isApparel = storeType === "apparel" || storeType === "craft";
  const pickupLines = (dbProduct?.farmers?.address_details || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const farmerLocation = farmerCity ? `г. ${farmerCity}` : "Уточняйте у продавца";

  // Set default variant when data loads
  useEffect(() => {
    if (variants.length > 0 && !selectedVariantId) {
      const requestedVariant = requestedSize
        ? variants.find((variant) => variant.label.trim().toUpperCase() === requestedSize)
        : null;
      const defaultVariant = requestedVariant || variants.find(v => v.is_default) || variants[0];
      setSelectedVariantId(defaultVariant.id);
    }
  }, [variants, selectedVariantId, requestedSize]);
  const selectedVariant = useMemo(() => variants.find(v => v.id === selectedVariantId) || null, [variants, selectedVariantId]);
  // Одежда без отдельных вариантов: размеры берутся из поля «единица» (например «S M L»)
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const apparelSizes = useMemo(
    () => (isApparel && variants.length === 0 ? parseApparelSizes(dbProduct?.unit) : []),
    [isApparel, variants.length, dbProduct?.unit],
  );
  useEffect(() => {
    if (requestedSize && !selectedSize && apparelSizes.includes(requestedSize)) {
      setSelectedSize(requestedSize);
    }
  }, [apparelSizes, requestedSize, selectedSize]);

  const fetchReviews = useCallback(async () => {
    const productId = dbProduct?.id;
    if (!productId) return;
    const {
      data: reviewsData,
      error: reviewsError
    } = await supabase.from("reviews").select("*").eq("product_id", productId).order("created_at", {
      ascending: false
    });
    if (reviewsError) {
      console.error("Error fetching reviews:", reviewsError);
      return;
    }
    if (reviewsData && reviewsData.length > 0) {
      const userIds = reviewsData.map(r => r.user_id);
      const reviewIds = reviewsData.map(r => r.id);

      // Fetch profiles and images in parallel
      const [profilesRes, imagesRes] = await Promise.all([
        supabase.rpc("get_public_profile_names", { _user_ids: userIds }),
        supabase.from("review_images").select("review_id, image_url, sort_order").in("review_id", reviewIds).order("sort_order"),
      ]);

      const profilesMap = new Map(profilesRes.data?.map(p => [p.user_id, p.full_name]) || []);
      const imagesMap = new Map<string, string[]>();
      imagesRes.data?.forEach(img => {
        const arr = imagesMap.get(img.review_id) || [];
        arr.push(img.image_url);
        imagesMap.set(img.review_id, arr);
      });

      const mappedReviews = reviewsData.map(r => ({
        id: r.id,
        userId: r.user_id,
        userName: profilesMap.get(r.user_id) || "Пользователь",
        rating: r.rating,
        text: r.text || "",
        createdAt: r.created_at,
        images: imagesMap.get(r.id) || [],
      }));
      setReviews(mappedReviews);
      const avg = mappedReviews.reduce((sum, r) => sum + r.rating, 0) / mappedReviews.length;
      setAverageRating(avg);
    } else {
      setReviews([]);
    }
  }, [dbProduct?.id]);
  // Scroll-to-top on navigation is handled centrally by <ScrollManager />.
  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Meta Pixel: ViewContent on product load
  useEffect(() => {
    if (!dbProduct) return;
    trackMetaEvent("ViewContent", {
      content_ids: [dbProduct.id],
      content_name: dbProduct.title,
      content_type: "product",
      content_category: dbProduct.categories?.name,
      value: dbProduct.price / 100,
      currency: "BYN",
    });
  }, [dbProduct?.id]);

  // Build unified product object from database
  const product = dbProduct ? {
    id: dbProduct.id,
    slug: (dbProduct as any).slug as string | null,
    name: dbProduct.title,
    price: dbProduct.price,
    oldPrice: dbProduct.old_price,
    discount: dbProduct.old_price ? Math.round((1 - dbProduct.price / dbProduct.old_price) * 100) : undefined,
    image: dbProduct.image_url || "/placeholder.svg",
    category: dbProduct.categories?.name || "",
    rating: averageRating || null,
    reviews: reviews.length,
    seller: dbProduct.farmers?.name || "Фермер",
    description: dbProduct.description || "",
    inStock: dbProduct.stock > 0 && dbProduct.is_active,
    isActive: dbProduct.is_active,
    deliveryDays: 2,
    unit: dbProduct.unit,
    district: dbProduct.farmers?.district,
    village: dbProduct.farmers?.village,
    isNew: dbProduct.is_new,
    farmer_id: dbProduct.farmer_id,
    prep_time_minutes: dbProduct.prep_time_minutes,
    order_lead_time_hours: (dbProduct as any).order_lead_time_hours || 0
  } as any : null;

  // If user arrived via UUID but the product has a slug, replace URL with slug version (SEO).
  useEffect(() => {
    if (product?.slug && id && isUUID && id !== product.slug) {
      navigate(`/product/${product.slug}`, { replace: true });
    }
  }, [product?.slug, id, isUUID, navigate]);

  const pickupLabelInput = useMemo(
    () => (product ? [{ id: product.id, farmer_id: product.farmer_id, prep_time_minutes: product.prep_time_minutes, order_lead_time_hours: product.order_lead_time_hours }] : []),
    [product?.id, product?.farmer_id, product?.prep_time_minutes, product?.order_lead_time_hours]
  );
  const pickupLabels = usePickupLabels(pickupLabelInput);
  const pickupLabel = product ? pickupLabels.get(product.id) : undefined;

  // Build all images array for carousel
  const allImages = dbProduct ? [dbProduct.image_url || "/placeholder.svg", ...productImages.map(img => img.image_url)] : [];
  const handleAddReview = async (rating: number, text: string, files: File[]) => {
    if (!user || !id) {
      toast.error("Войдите, чтобы оставить отзыв");
      return;
    }
    if (!dbProduct?.id) {
      toast.error("Отзывы доступны только для товаров из каталога");
      return;
    }
    const {
      data: reviewData,
      error
    } = await supabase.from("reviews").insert({
      user_id: user.id,
      product_id: dbProduct.id,
      rating,
      text: text || null
    }).select("id").single();
    if (error || !reviewData) {
      console.error("Error adding review:", error);
      toast.error("Ошибка при добавлении отзыва");
      return;
    }

    // Upload images if any
    if (files.length > 0) {
      const imageRows: { review_id: string; image_url: string; sort_order: number }[] = [];
      for (let i = 0; i < files.length; i++) {
        const compressed = await compressImage(files[i]);
        const ext = compressed.name.split(".").pop() || "jpg";
        const path = `${user.id}/${reviewData.id}/${i}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("review-images")
          .upload(path, compressed, { upsert: true });
        if (uploadErr) {
          console.error("Upload error:", uploadErr);
          continue;
        }
        const { data: urlData } = supabase.storage
          .from("review-images")
          .getPublicUrl(path);
        imageRows.push({
          review_id: reviewData.id,
          image_url: urlData.publicUrl,
          sort_order: i,
        });
      }
      if (imageRows.length > 0) {
        await supabase.from("review_images").insert(imageRows);
      }
    }

    toast.success("Отзыв добавлен!");
    fetchReviews();
  };

  const handleDeleteReview = async (reviewId: string) => {
    // Delete images from storage first
    const review = reviews.find(r => r.id === reviewId);
    if (review?.images?.length) {
      await supabase.from("review_images").delete().eq("review_id", reviewId);
      // Delete files from storage
      const folder = `${user!.id}/${reviewId}/`;
      const { data: files } = await supabase.storage.from("review-images").list(folder.replace(/\/$/, ""));
      if (files?.length) {
        await supabase.storage.from("review-images").remove(files.map(f => `${user!.id}/${reviewId}/${f.name}`));
      }
    }
    const { error } = await supabase.from("reviews").delete().eq("id", reviewId);
    if (error) {
      toast.error("Ошибка при удалении отзыва");
      return;
    }
    toast.success("Отзыв удалён");
    fetchReviews();
  };
  // Check if all custom fields are filled
  const allCustomFieldsFilled = useMemo(() => {
    if (customFields.length === 0) return true;
    return customFields.every(field => {
      const value = customFieldValues[field.id];
      return value && value.trim().length > 0;
    });
  }, [customFields, customFieldValues]);

  // Calculate addons total (must be before early returns)
  const checkboxAddons = addons.filter(a => a.selection_type === 'checkbox');
  const radioAddons = addons.filter(a => a.selection_type === 'radio');
  
  const addonsTotal = useMemo(() => {
    let total = 0;
    checkboxAddons.forEach(a => {
      if (selectedCheckboxAddons.has(a.id)) total += a.price;
    });
    if (selectedRadioAddon) {
      const ra = radioAddons.find(a => a.id === selectedRadioAddon);
      if (ra) total += ra.price;
    }
    return total;
  }, [selectedCheckboxAddons, selectedRadioAddon, checkboxAddons, radioAddons]);

  const buildCustomFieldsData = (): CartItemCustomField[] => {
    return customFields.map(field => ({
      fieldId: field.id,
      label: field.label,
      value: customFieldValues[field.id] || "",
      fieldType: field.field_type
    }));
  };
  const buildAddonsData = (): CartItemAddon[] => {
    const selected: CartItemAddon[] = [];
    checkboxAddons.forEach(a => {
      if (selectedCheckboxAddons.has(a.id)) {
        selected.push({ addonId: a.id, name: a.name, price: a.price });
      }
    });
    if (selectedRadioAddon) {
      const ra = radioAddons.find(a => a.id === selectedRadioAddon);
      if (ra) selected.push({ addonId: ra.id, name: ra.name, price: ra.price });
    }
    return selected;
  };
  const cartVariantData = useMemo(() => selectedVariant ? {
    id: selectedVariant.id,
    label: selectedVariant.label,
    price: selectedVariant.price,
    unit: selectedVariant.unit
  } : undefined, [selectedVariant]);
  const cartCustomFields = useMemo(() => {
    const fields = customFields.length > 0 ? buildCustomFieldsData() : [];
    if (selectedSize) fields.unshift({ fieldId: "size", label: "Размер", value: selectedSize, fieldType: "text" });
    return fields.length > 0 ? fields : undefined;
  }, [customFields, customFieldValues, selectedSize]);
  const cartAddons = useMemo(() => addons.length > 0 ? buildAddonsData() : undefined, [addons, selectedCheckboxAddons, selectedRadioAddon]);
  const sellerName = dbProduct?.farmers?.name ?? product?.seller ?? null;
  const sellerHref = sellerSlug
    ? `/seller/${sellerSlug}`
    : dbProduct?.farmers?.id
      ? `/seller/${dbProduct.farmers.id}`
      : null;

  const currentItemKey = useMemo(() => {
    if (!product) return null;
    return getItemKey({ product: product as any, quantity: 1, variant: cartVariantData, customFields: cartCustomFields, addons: cartAddons });
  }, [product, cartVariantData, cartCustomFields, cartAddons, getItemKey]);
  const currentQuantity = useMemo(() => {
    if (!currentItemKey) return 0;
    const item = items.find(i => getItemKey(i) === currentItemKey);
    return item ? item.quantity : 0;
  }, [items, currentItemKey, getItemKey]);
  if (isLoadingProduct) {
  return <div className="min-h-screen bg-background">
        <main className="container mx-auto flex items-center justify-center px-4 py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </main>
        
      </div>;
  }
  if (!product) {
    return <div className="min-h-screen bg-background">
        <main className="container mx-auto flex flex-col items-center justify-center px-4 py-16">
          <h1 className="mb-2 text-xl font-bold text-foreground">Товар не найден</h1>
          <Link to={sellerHref ?? "/"}>
            <Button variant="default">{sellerHref ? "В магазин" : "На главную"}</Button>
          </Link>
        </main>
      </div>;
  }

  // Check if product is archived/inactive
  const isArchived = dbProduct && !dbProduct.is_active;

  // Price logic - use selected variant if available
  const displayPrice = selectedVariant ? selectedVariant.price : product.price;
  const displayUnit = selectedVariant ? selectedVariant.unit : product.unit;
  const variantDiscount = selectedVariant?.discount_percent || 0;
  const currentPrice = formatPrice(displayPrice + addonsTotal);
  // Calculate old price from variant discount or product discount
  const effectiveDiscount = variantDiscount > 0 ? variantDiscount : product.discount || 0;
  const calculatedOldPrice = effectiveDiscount > 0 ? calculateOldPrice(displayPrice, effectiveDiscount) : null;
  const oldPriceFormatted = calculatedOldPrice ? formatPrice(calculatedOldPrice + addonsTotal) : null;
  const displayRating = reviews.length > 0 ? averageRating : product.rating || null;
  const displayReviewCount = reviews.length > 0 ? reviews.length : product.reviews || 0;

  const handleBuyNow = () => {
    if ((isApparel && variants.length > 0 && !selectedVariantId) || (apparelSizes.length > 0 && !selectedSize)) {
      toast.error("Выберите размер");
      return;
    }
    if (!allCustomFieldsFilled) {
      toast.error("Заполните все обязательные поля");
      return;
    }
    if (product) {
      const added = addToCart(product as any, cartVariantData, cartCustomFields, cartAddons);
      if (!added) return;
    }

    navigate("/checkout");
  };
  const handleAddToCart = () => {
    if (apparelSizes.length > 0 && !selectedSize) {
      toast.error("Выберите размер");
      return;
    }
    if (!allCustomFieldsFilled) {
      toast.error("Заполните все обязательные поля");
      return;
    }
    if (product) {
      const added = addToCart(product as any, cartVariantData, cartCustomFields, cartAddons);
      if (added) toast.success("Добавлено в корзину");
    }
  };
  const handleIncrement = () => {
    if (!product) return;
    if (apparelSizes.length > 0 && !selectedSize) {
      toast.error("Выберите размер");
      return;
    }
    if (currentQuantity > 0 && currentItemKey) {
      updateQuantity(currentItemKey, currentQuantity + 1);
    } else {
      addToCart(product as any, cartVariantData, cartCustomFields, cartAddons);
    }
  };
  const handleDecrement = () => {
    if (!currentItemKey || currentQuantity <= 0) return;
    if (currentQuantity > 1) {
      updateQuantity(currentItemKey, currentQuantity - 1);
    } else {
      removeFromCart(currentItemKey);
    }
  };
  const copyToClipboard = async (text: string): Promise<boolean> => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to fallback
      }
    }
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-9999px";
      textArea.style.top = "-9999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand("copy");
      document.body.removeChild(textArea);
      return successful;
    } catch {
      return false;
    }
  };
  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareTitle = product?.name || "Товар";
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: `Смотрите: ${shareTitle} на Locus`,
          url: shareUrl
        });
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }
    const copied = await copyToClipboard(shareUrl);
    if (copied) {
      toast.success("Ссылка скопирована!");
    } else {
      toast.error("Не удалось скопировать ссылку");
    }
  };
  const productSeoTitle = product
    ? (seoTemplates?.product_title_template || "{name} купить в Витебске — Locus").replace("{name}", product.name)
    : undefined;

  const productJsonLd = product ? {
    "@type": "Product",
    name: product.name,
    sku: product.id,
    mpn: product.id,
    productID: product.id,
    category: product.category || undefined,
    description: product.description || undefined,
    image: product.image !== "/placeholder.svg" ? product.image : undefined,
    brand: {
      "@type": "Brand",
      name: product.seller || "Locus",
    },
    offers: {
      "@type": "Offer",
      price: (displayPrice / 100).toFixed(2),
      priceCurrency: "BYN",
      availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `https://locusfood.by/product/${product.slug || product.id}`,
      priceValidUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      ...(!isApparel ? {
        shippingDetails: {
          "@type": "OfferShippingDetails",
          shippingRate: {
            "@type": "MonetaryAmount",
            value: "6.90",
            currency: "BYN",
          },
          shippingDestination: {
            "@type": "DefinedRegion",
            addressCountry: "BY",
            addressRegion: "Витебская область",
          },
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
            transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
          },
        },
        hasMerchantReturnPolicy: {
          "@type": "MerchantReturnPolicy",
          applicableCountry: "BY",
          returnPolicyCategory: "https://schema.org/MerchantReturnFiniteWindow",
          merchantReturnDays: 14,
          returnMethod: "https://schema.org/ReturnByMail",
          returnFees: "https://schema.org/FreeReturn",
          merchantReturnLink: "https://locusfood.by/delivery",
        },
      } : {}),
    },
    ...(displayRating && displayReviewCount > 0 ? {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: displayRating.toFixed(1),
        reviewCount: displayReviewCount,
      },
    } : {}),
    ...(reviews.length > 0 ? {
      review: reviews.slice(0, 5).map(r => ({
        "@type": "Review",
        author: { "@type": "Person", name: r.userName },
        datePublished: r.createdAt?.split("T")[0],
        reviewRating: {
          "@type": "Rating",
          ratingValue: r.rating,
          bestRating: 5,
        },
        ...(r.text ? { reviewBody: r.text } : {}),
      })),
    } : {}),
  } : undefined;

  const breadcrumbJsonLd = product ? {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: "https://locusfood.by" },
      { "@type": "ListItem", position: 2, name: "Каталог", item: "https://locusfood.by/catalog" },
      { "@type": "ListItem", position: 3, name: product.name, item: `https://locusfood.by/product/${product.slug || product.id}` },
    ],
  } : undefined;

  const allJsonLd = productJsonLd && breadcrumbJsonLd
    ? [
        { "@context": "https://schema.org", ...productJsonLd },
        { "@context": "https://schema.org", ...breadcrumbJsonLd },
      ]
    : productJsonLd;

  const displayName = product.name ? product.name.charAt(0).toUpperCase() + product.name.slice(1) : product.name;
  const productSeoDescription = product
    ? (isApparel
      ? `${displayName} от ${product.seller}. Цена ${(displayPrice / 100).toFixed(2).replace(".", ",")} BYN. Выберите доступный размер и оформите заказ без регистрации.${product.description ? ` ${product.description}` : ""}`
      : `Купить ${product.name.toLowerCase()} в Витебске. Цена ${(displayPrice / 100).toFixed(2).replace(".", ",")} BYN${product.unit ? ` за ${product.unit}` : ""}. ${product.seller ? `Фермер: ${product.seller}. ` : ""}Доставка по Витебску, оплата при получении.${product.description ? ` ${product.description}` : ""}`
    ).slice(0, 160)
    : undefined;

  const nutrition = [
    { label: "К", value: dbProduct?.calories, unit: "ккал" },
    { label: "Б", value: dbProduct?.protein, unit: "г" },
    { label: "Ж", value: dbProduct?.fat, unit: "г" },
    { label: "У", value: dbProduct?.carbs, unit: "г" },
  ];
  const hasNutrition = nutrition.some(n => n.value != null);

    const productThemeStyle = dbProduct?.farmers ? { ...sellerThemeStyle(dbProduct.farmers.theme ?? null), ...sellerDesignStyle(dbProduct.farmers.design, isApparel) } : undefined;

  return <div className={cn("min-h-screen bg-[hsl(var(--seller-bg))]", isApparel && "seller-apparel")} style={productThemeStyle}>
      <SEO
        title={productSeoTitle}
        description={productSeoDescription}
        image={product?.image}
        ogType="product"
        canonical={product ? `https://locusfood.by/product/${product.slug || product.id}` : undefined}
        jsonLd={allJsonLd as unknown as Record<string, unknown> | Record<string, unknown>[]}
        noindex={!!isArchived}
      />

      <div className={cn("border-b border-border bg-card", isApparel && "hidden")}>
        <div className="container mx-auto flex h-12 items-center px-3 md:px-4">
          {sellerHref ? (
            <Link
              to={sellerHref}
              className="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-foreground"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">Назад в магазин{sellerName ? ` ${sellerName}` : ""}</span>
            </Link>
          ) : (
            <Link to="/" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
              <ArrowLeft className="h-4 w-4" />
              На главную
            </Link>
          )}
        </div>
      </div>

      <main className="container mx-auto px-0 pb-6 md:px-4 md:py-6 bg-[hsl(var(--seller-bg))]">
        <div className="flex flex-col lg:flex-row lg:items-start lg:gap-10">
          {/* Product image(s) */}
          <div className="relative lg:flex-1">
            {isApparel && <Button asChild variant="ghost" size="icon" className="absolute left-4 top-4 z-10 rounded-full bg-card/80 text-foreground backdrop-blur-sm" title="Назад в магазин"><Link to={sellerHref ?? '/'} aria-label="Назад в магазин"><ArrowLeft className="h-5 w-5" /></Link></Button>}

            {allImages.length > 1 ? <Carousel className="w-full">
                <CarouselContent>
                  {allImages.map((img, index) => <CarouselItem key={index}>
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(index)}
                        className={cn("relative w-full overflow-hidden bg-card cursor-zoom-in", isApparel ? "apparel-detail-photo aspect-[3/4]" : "aspect-square rounded-b-[28px] lg:rounded-2xl")}
                        aria-label="Открыть фото"
                      >
                        <OptimizedImage src={img} alt={`${product.name} - фото ${index + 1}`} preset="detail" className="h-full w-full" loading={index === 0 ? "eager" : "lazy"} fetchPriority={index === 0 ? "high" : "auto"} />
                      </button>
                    </CarouselItem>)}
                </CarouselContent>
                <CarouselPrevious className="left-2" />
                <CarouselNext className="right-2" />
              </Carousel> : <button
                type="button"
                onClick={() => setLightboxIndex(0)}
                className={cn("relative w-full overflow-hidden bg-card cursor-zoom-in", isApparel ? "apparel-detail-photo aspect-[3/4]" : "aspect-square rounded-b-[28px] lg:rounded-2xl")}
                aria-label="Открыть фото"
              >
                <OptimizedImage src={product.image} alt={product.name} preset="detail" className="h-full w-full" loading="eager" fetchPriority="high" />
              </button>}

            <ProductImageLightbox
              images={allImages.length > 0 ? allImages : [product.image]}
              startIndex={lightboxIndex}
              alt={product.name}
              onClose={() => setLightboxIndex(null)}
            />

            {/* Actions */}
            <div className="absolute right-4 top-4 flex gap-2 z-10">

              <Button variant="ghost" size="icon" onClick={e => {
              e.preventDefault();
              e.stopPropagation();
              handleShare();
            }} aria-label="Поделиться" className="rounded-full bg-card/80 backdrop-blur-sm transition-colors hover:bg-card">
                <Share2 className="h-5 w-5 text-foreground" />
              </Button>
            </div>
          </div>

          {/* Info card */}
          <div className={cn("relative -mt-7 rounded-t-[28px] bg-[hsl(var(--seller-bg))] px-4 pt-5 lg:mt-0 lg:w-96 lg:flex-shrink-0 lg:rounded-2xl lg:px-0 lg:pt-0", isApparel && "apparel-detail-info")}>
            {/* Meta row: rating + availability */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              {displayRating !== null && displayReviewCount > 0 && <span className="flex items-center gap-1">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  <span className="font-bold text-foreground">{displayRating.toFixed(1)}</span>
                  <span className="text-xs text-muted-foreground">({displayReviewCount})</span>
                  <span className="text-muted-foreground">·</span>
                </span>}
              {(() => {
                if (pickupLabel) {
                  const isUnavailable = pickupLabel === "Нет в наличии";
                  const isFast = pickupLabel === "Сегодня" || pickupLabel === "Завтра";
                  return (
                    <span className={cn(isUnavailable ? "text-[#d41111]" : isFast ? "text-green-600" : "text-muted-foreground")}>
                      {isUnavailable ? pickupLabel : `Самовывоз: ${pickupLabel}`}
                    </span>
                  );
                }
                const totalMin = (product.prep_time_minutes || 0) + ((product as any).order_lead_time_hours || 0) * 60;
                const isInStock = totalMin === 0;
                return (
                  <span className={cn(isInStock ? "text-green-600" : "text-muted-foreground")}>
                    {isInStock
                      ? "В наличии"
                      : isApparel
                        ? `Под заказ: ${formatRelativeTime(totalMin).replace("~", "")}`
                        : `Время приготовления: ${formatRelativeTime(totalMin).replace("~", "")}`}
                  </span>
                );
              })()}
            </div>

            {/* Title */}
            <h1 className={cn("mt-1 text-2xl leading-tight text-foreground", isApparel ? "apparel-detail-title font-serif font-normal" : "font-sans font-bold")}>{displayName}</h1>

            {isApparel && product.description && <p className="mt-3 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-muted-foreground">{product.description}</p>}
            {/* Price details (unit + old price) */}
            <div className="mt-1 flex items-baseline gap-2 text-sm">
              {apparelSizes.length === 0 && <span className="text-muted-foreground">{displayUnit}</span>}
              {oldPriceFormatted && <span className="flex items-center gap-1.5">
                  <span className="text-muted-foreground line-through">
                    {oldPriceFormatted.formatted}<BynSymbol />
                  </span>
                  {effectiveDiscount > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#be5c41] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                      −{effectiveDiscount}%
                    </span>
                  )}
                </span>}
            </div>

            {apparelSizes.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-medium uppercase text-muted-foreground">Размер</p>
                  <ApparelSizeGuide sizes={apparelSizes} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {apparelSizes.map((size) => {
                    const active = selectedSize === size;
                    return (
                      <Button variant="ghost"
                        key={size}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedSize(size)}
                        className={cn(
                          "min-w-[52px] rounded-[var(--seller-radius-btn,0.75rem)] border-2 px-3 py-2 text-center text-sm font-semibold transition-colors",
                          active
                            ? "border-[hsl(var(--seller-accent))] bg-[hsl(var(--seller-accent))] text-[hsl(var(--seller-accent-foreground))]"
                            : "border-border bg-card text-foreground hover:border-[hsl(var(--seller-accent))]",
                        )}
                      >
                        {size}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Выбор размера: для одежды — плашки, для еды — варианты фасовки */}
            {(isApparel ? variants.length > 0 : variants.length > 1) && (
              <div className="mt-4">
                {isApparel && (
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-[11px] font-medium uppercase text-muted-foreground">Размер</p>
                    <ApparelSizeGuide sizes={variants.map((variant) => variant.label)} />
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {variants.map((variant) => (
                    <Button variant="ghost"
                      key={variant.id}
                      aria-pressed={selectedVariant?.id === variant.id}
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={cn(
                        "min-w-[52px] rounded-[var(--seller-radius-btn,0.75rem)] border-2 px-3 text-sm font-semibold transition-colors",
                        isApparel ? "py-2.5" : "py-[4px]",
                        selectedVariant?.id === variant.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-secondary text-foreground hover:border-primary/50 hover:bg-secondary/80",
                      )}
                    >
                      {variant.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Custom fields */}
            {customFields.length > 0 && <div className="mt-4 space-y-3">
                {customFields.map(field => <div key={field.id}>
                    <label className="text-sm font-medium text-foreground">
                      {field.label} <span className="text-destructive">*</span>
                    </label>
                    {field.field_type === "text" ? <Input value={customFieldValues[field.id] || ""} onChange={e => setCustomFieldValues(prev => ({
                ...prev,
                [field.id]: e.target.value
              }))} placeholder={field.placeholder || ""} maxLength={field.max_length || 50} className="mt-1" /> : <div className="mt-1 flex flex-wrap gap-2">
                        {field.options.map(option => <button key={option.id} onClick={() => setCustomFieldValues(prev => ({
                  ...prev,
                  [field.id]: option.label
                }))} className={cn("rounded-lg text-sm font-semibold transition-colors border-2 py-[4px] px-[12px]", customFieldValues[field.id] === option.label ? "bg-primary text-primary-foreground border-primary" : "text-foreground border-border hover:border-primary/50 bg-primary-foreground")}>
                            {option.label}
                          </button>)}
                      </div>}
                  </div>)}
              </div>}

            {/* Add-ons block */}
            {addons.length > 0 && (
              <div className="mt-4 space-y-2">
                <span className="text-sm font-medium text-foreground">Добавки:</span>

                {checkboxAddons.map(addon => {
                  const addonPrice = formatPrice(addon.price);
                  return (
                    <label key={addon.id} className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={selectedCheckboxAddons.has(addon.id)}
                        onCheckedChange={(checked) => {
                          setSelectedCheckboxAddons(prev => {
                            const next = new Set(prev);
                            if (checked) next.add(addon.id);
                            else next.delete(addon.id);
                            return next;
                          });
                        }}
                      />
                      <span className="text-sm text-foreground">{addon.name}</span>
                      <span className="text-sm text-muted-foreground">
                        +{addonPrice.formatted}<BynSymbol />
                      </span>
                    </label>
                  );
                })}

                {radioAddons.length > 0 && (
                  <div className="space-y-1">
                    {radioAddons.map(addon => {
                      const addonPrice = formatPrice(addon.price);
                      return (
                        <label key={addon.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="product-addon-radio"
                            checked={selectedRadioAddon === addon.id}
                            onChange={() => setSelectedRadioAddon(prev => prev === addon.id ? null : addon.id)}
                            className="h-4 w-4 accent-primary"
                          />
                          <span className="text-sm text-foreground">{addon.name}</span>
                          <span className="text-sm text-muted-foreground">
                            +{addonPrice.formatted}<BynSymbol />
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Nutrition capsules */}
            {hasNutrition && !isApparel && (
              <div className="mt-5">
                <h2 className="text-base font-bold text-nutrition-label">КБЖУ на 100 г</h2>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {nutrition.map(n => (
                    <div key={n.label} className="flex flex-col items-center rounded-full bg-nutrition px-1 py-3">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-nutrition-value text-lg font-bold text-nutrition-value-foreground">
                        {n.value ?? 0}
                      </span>
                      <span className="mt-1 text-sm font-bold text-foreground">{n.label}</span>
                      <span className="text-[10px] text-muted-foreground">{n.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action buttons */}
            {isArchived ? <div className="mt-4 rounded-lg bg-destructive/10 border border-destructive/20 p-4 text-center">
                <p className="font-medium text-destructive">Товар снят с продажи</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Этот товар больше недоступен для заказа
                </p>
              </div> : (
                <div className={cn("sticky bottom-3 z-30 mt-4 flex items-center gap-2", isApparel ? "apparel-buy-bar bg-background py-3" : "rounded-2xl border border-border bg-card/95 p-2 shadow-lg backdrop-blur")}>
                  <div className="min-w-0 pl-1">
                    {isApparel && <p className="mb-1 text-[10px] uppercase text-muted-foreground">Цена</p>}
                    <p className={cn("font-semibold leading-none text-foreground", isApparel ? "text-xl" : "text-[15px]")}>
                      {currentPrice.formatted}<BynSymbol />
                    </p>
                    <p className="mt-1 truncate text-[11px] text-muted-foreground">
                      {isApparel
                        ? selectedSize ? `Размер ${selectedSize}` : selectedVariant
                          ? `Размер ${selectedVariant.label}`
                          : variants.length > 0 ? "Выберите размер" : ""
                        : displayUnit}
                    </p>
                  </div>
                  <Button
                    variant="buy"
                    size="lg"
                    className="ml-auto flex-1 rounded-[var(--seller-radius-btn,0.75rem)] bg-[hsl(var(--seller-deep))] text-[hsl(var(--seller-deep-foreground))] hover:bg-[hsl(var(--seller-deep))] hover:opacity-90"
                    onClick={handleBuyNow}
                  >
                    {isApparel ? "Оформить заказ" : "Купить сейчас"}
                  </Button>
                </div>
              )}

            {/* Description */}
            {!isApparel && product.description && (
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>
            )}

            {/* Composition & shelf life */}
            {dbProduct?.composition && (
              <p className="mt-4 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{isApparel ? "Материал / состав: " : "Состав: "}</span>
                {dbProduct.composition}
              </p>
            )}
            {!isApparel && dbProduct?.shelf_life && (
              <p className="mt-2 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Срок хранения: </span>
                {dbProduct.shelf_life}
              </p>
            )}

            {/* Реальные условия самовывоза из настроек продавца */}
            {isApparel && dbProduct?.farmers?.pickup_enabled === true && pickupLines.length > 0 && (
              <div className="mt-5 rounded-xl bg-card p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Store className="h-4 w-4" strokeWidth={1.5} />
                  Самовывоз
                </p>
                {pickupLines.length > 0 && (
                  <ul className="mt-1.5 space-y-1">
                    {pickupLines.map((line, index) => (
                      <li key={`${line}-${index}`} className="flex gap-1.5 text-[12.5px] leading-snug text-muted-foreground">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="break-words">{line.replace(/^\d+\.\s*/, "")}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Seller - compact */}
            <div className="mt-4 block">
              <div className="rounded-xl bg-card p-2 px-px mx-0 py-[8px]">
                <div className="flex items-center justify-between gap-2 px-[10px]">
                  <Link to={sellerHref ?? `/seller/${product.farmer_id}`} className="flex items-center gap-1.5 group min-w-0">
                    {dbProduct?.farmers?.photo_url ? <img src={dbProduct.farmers.photo_url} alt={product.seller} className="h-9 w-9 rounded-full object-cover" /> : <span className="text-lg">🧑‍🌾</span>}
                    <span className="font-semibold text-foreground text-sm group-hover:underline truncate">{product.seller}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  </Link>
                  {farmerRating !== null && (
                    <Link
                      to={`/seller/${product.farmer_id}/reviews`}
                      className="flex flex-shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-1 text-xs text-foreground hover:bg-secondary/70"
                      aria-label="Все отзывы о продавце"
                    >
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      <span className="font-medium">{farmerRating.toFixed(1).replace(".", ",")}</span>
                      <span className="text-muted-foreground">({farmerReviewCount})</span>
                      <ChevronRight className="h-3 w-3 text-primary" />
                    </Link>
                  )}
                </div>
                {farmerCity && (!isApparel || dbProduct?.farmers?.pickup_enabled === true) && (
                  <div className="mt-2 px-[10px]">
                    <p className="text-sm text-foreground">📍 Доступен самовывоз: г.{farmerCity}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 ml-5">Точный адрес станет доступен после оформления заказа</p>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>

        {/* Reviews section */}
        <section className="mt-8 px-4 lg:px-0">
            <ProductReviews productId={product.id} reviews={reviews} averageRating={displayRating || 0} totalReviews={displayReviewCount} onAddReview={handleAddReview} onDeleteReview={handleDeleteReview} />
          </section>
      </main>

      

    </div>;
}

