import { memo, useState } from "react";
import { Minus, Plus, ShoppingCart, Heart, Package, Truck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Product } from "@/data/products";
import { useCart } from "@/contexts/CartContext";
import { parseApparelSizes } from "@/lib/apparelSizes";
import { cn } from "@/lib/utils";
import { isFoodProduct } from "@/lib/storefrontKind";
import { formatPrice, calculateOldPrice } from "@/lib/priceUtils";
import { BynSymbol } from "@/components/ui/byn-symbol";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** «~30мин. / ~3ч. / ~2дн.» — как на главной странице маркетплейса. */
function formatPrepTime(prepMinutes?: number, leadHours?: number): { label: string; isInStock: boolean } {
  const totalMinutes = (prepMinutes || 0) + (leadHours || 0) * 60;
  if (totalMinutes === 0) return { label: "В наличии", isInStock: true };
  if (totalMinutes < 60) return { label: `~${totalMinutes}мин.`, isInStock: false };
  const hours = Math.round(totalMinutes / 60);
  if (hours < 24) return { label: `~${hours}ч.`, isInStock: false };
  const days = Math.round(hours / 24);
  return { label: `~${days}дн.`, isInStock: false };
}

interface SellerProductCardProps {
  product: Product;
  className?: string;
  isFavorite?: boolean;
  onToggleFavorite?: (productId: string) => void;
  hasRequiredFields?: boolean;
  isLowestPrice?: boolean;
  pickupLabel?: string;
  /** Mark above-the-fold cards for eager loading + high fetch priority (LCP). */
  priority?: boolean;
  /** Открыть карточку товара шторкой, не уходя с витрины. */
  onOpen?: () => void;
  /** Витрина одежды/крафта: выбор размера. Фото всегда квадратное 1:1. */
  isApparel?: boolean;
}

/**
 * Карточка товара под импульсивную покупку с телефона.
 *
 * Действие — крупная кнопка во всю ширину карточки (палец попадает без
 * прицеливания). После первого добавления кнопка превращается в счётчик
 * «− 1 +», поэтому количество меняется прямо в каталоге.
 */
export const SellerProductCard = memo(function SellerProductCard({
  product,
  className,
  isFavorite = false,
  onToggleFavorite,
  hasRequiredFields = false,
  isLowestPrice = false,
  pickupLabel,
  priority = false,
  onOpen,
  isApparel = false,
}: SellerProductCardProps) {
  const { items, addToCart, updateQuantity, removeFromCart, getItemKey } = useCart();
  const navigate = useNavigate();
  const [justAdded, setJustAdded] = useState(false);
  const [sizeId, setSizeId] = useState<string | null>(null);
  const sizes = isApparel
    ? (product as Product & { variants?: { id: string; label: string; price: number; unit: string }[] }).variants ?? []
    : [];
  const chosenVariant = sizes.find((variant) => variant.id === sizeId) ?? product.defaultVariant;

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(product.id);

  const cartItem = items.find((item) => item.product.id === product.id);
  const quantity = cartItem?.quantity ?? 0;
  const itemKey = cartItem ? getItemKey(cartItem) : null;

  const toggleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onToggleFavorite?.(product.id);
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (hasRequiredFields) {
      saveAnchor();
      navigate(`/product/${product.slug || product.id}?fill_required=true`);
      return;
    }

    // Размеры записаны текстом («S M L») — выбрать их можно только на странице товара
    if (isApparel && sizes.length === 0 && parseApparelSizes(product.unit).length > 0) {
      if (onOpen) onOpen();
      else navigate(`/product/${product.slug || product.id}`);
      return;
    }
    if (isApparel && sizes.length > 0 && !sizeId) {
      toast.message("Выберите размер");
      return;
    }
    if (chosenVariant) {
      addToCart(product, chosenVariant);
    } else {
      addToCart(product);
    }
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 320);
  };

  const handleDecrease = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!itemKey) return;
    if (quantity <= 1) removeFromCart(itemKey);
    else updateQuantity(itemKey, quantity - 1);
  };

  const handleIncrease = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!itemKey) return;
    updateQuantity(itemKey, quantity + 1);
  };

  const calculatedOld = product.discount ? calculateOldPrice(product.price, product.discount) : null;
  // Данные продавца иногда дают old_price ниже текущей — такую «скидку» не показываем
  const oldPrice = calculatedOld && calculatedOld > product.price ? calculatedOld : null;
  const priceFormatted = formatPrice(product.price);
  const oldPriceFormatted = oldPrice ? formatPrice(oldPrice) : null;

  const showRating =
    product.rating !== null && product.rating !== undefined && product.rating > 0 && product.reviews > 0;

  const unitLabel = product.unit?.replace(/[,\s]+$/, "").trim();
  // У вещей и крафта нет сроков готовки — показываем только наличие
  const food = isFoodProduct(product);
  const StatusIcon = food ? Truck : Package;
  // Единственный текст статуса, который остаётся: товара нет в наличии
  const isOutOfStock = pickupLabel === "Нет в наличии";

  // Время получения: сначала готовый бейдж дня выдачи, иначе расчёт по срокам товара
  const deliveryTimeText =
    pickupLabel && pickupLabel !== "Нет в наличии"
      ? pickupLabel
      : formatPrepTime(product.prep_time_minutes, product.order_lead_time_hours).label;
  const isFast =
    deliveryTimeText === "Сегодня" || deliveryTimeText === "Завтра" || deliveryTimeText === "В наличии";

  const saveAnchor = (e?: React.MouseEvent | React.TouchEvent) => {
    try {
      const listUrl = window.location.pathname + window.location.search;
      const el = (e?.currentTarget as HTMLElement) ?? document.querySelector(`[data-product-id="${product.id}"]`);
      const rect = el?.getBoundingClientRect();
      const anchor = {
        productId: product.id,
        scrollY: window.scrollY,
        viewportOffset: rect ? rect.top : 0,
        ts: Date.now(),
      };
      const raw = sessionStorage.getItem("locus:scroll:anchor");
      const all = raw ? JSON.parse(raw) : {};
      all[listUrl] = anchor;
      sessionStorage.setItem("locus:scroll:anchor", JSON.stringify(all));
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      data-product-id={product.id}
      onClick={() => onOpen?.()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen?.();
        }
      }}
      className={cn(
        "group relative flex flex-col overflow-hidden",
        isApparel ? "apparel-product" : "rounded-[var(--seller-radius-card,0.75rem)] bg-card shadow-sm transition-shadow hover:shadow-md",
        className,
      )}
    >
      <div className="relative">
        <div
          className={cn(
            isApparel ? "overflow-hidden rounded-lg bg-secondary" : "overflow-hidden rounded-t-[var(--seller-radius-card,0.75rem)] bg-secondary",
            "aspect-square",
          )}
        >
          <OptimizedImage
            src={product.image}
            alt={product.name}
            preset="card"
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            className="h-full w-full object-cover"
          />

          {isOutOfStock && (
            <div className="absolute inset-x-0 bottom-0 bg-foreground/75 py-1 text-center text-[10px] font-semibold text-background">
              Распродано
            </div>
          )}

          {product.isNew && !product.discount && !isOutOfStock && (
            <div className="absolute left-2 top-2 rounded-lg bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground">
              NEW
            </div>
          )}

          {isUUID && onToggleFavorite && (
            <button
              onClick={toggleFavorite}
              className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/15 backdrop-blur-sm transition-colors"
              aria-label={isFavorite ? "Удалить из избранного" : "Добавить в избранное"}
            >
              <Heart className={cn("h-3.5 w-3.5", isFavorite ? "fill-primary text-[#9ddc09]" : "text-background")} />
            </button>
          )}

          {product.discount && (
            <div className="absolute bottom-0 left-0 rounded-tr-lg bg-[#be5c41] px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">
              -{product.discount}%
            </div>
          )}
        </div>
      </div>

      <div className={cn("flex flex-1 flex-col", isApparel ? "pb-1 pt-2" : "p-3")}>
        <h3 className={cn("line-clamp-2 font-sans text-[14px] leading-[1.35] text-foreground", isApparel ? "font-medium" : "mt-2 font-semibold")}>
          {product.name}
        </h3>

        {isApparel && sizes.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sizes.slice(0, 6).map((variant) => (
              <Button variant="ghost"
                key={variant.id}
                type="button"
                aria-pressed={sizeId === variant.id}
                aria-label={`Размер ${variant.label}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSizeId(variant.id);
                }}
                className={cn(
                  "min-w-8 rounded-md border px-2 py-1 text-[11.5px] font-medium transition-colors",
                  sizeId === variant.id
                    ? "border-[hsl(var(--seller-accent))] bg-[hsl(var(--seller-accent))] text-[hsl(var(--seller-accent-foreground))]"
                    : "border-border bg-card text-foreground hover:border-[hsl(var(--seller-accent))]",
                )}
              >
                {variant.label}
              </Button>
            ))}
          </div>
        )}

        <div className="mt-1 flex items-baseline gap-1.5">
          <span className={cn("shrink-0 whitespace-nowrap leading-none", isApparel ? "text-[14px] font-semibold" : "text-[16px] font-bold", isLowestPrice ? "text-destructive" : "text-foreground")}>
            {priceFormatted.formatted}
            <BynSymbol />
          </span>
          {unitLabel && !isApparel && (
            <span className="min-w-0 truncate text-[10px] leading-none text-muted-foreground">за {unitLabel}</span>
          )}
        </div>
        {oldPriceFormatted && (
          <span className="mt-0.5 block text-[10px] leading-none text-muted-foreground line-through">
            {oldPriceFormatted.formatted}
            <BynSymbol />
          </span>
        )}

        {!isOutOfStock && !isApparel && (
          <div className="mt-auto flex items-center gap-1 pt-1.5 text-[11px] leading-tight">
            <StatusIcon
              className={cn("h-3 w-3 shrink-0", isFast ? "text-emerald-600" : "text-muted-foreground")}
              aria-hidden="true"
            />
            <span
              className={cn(
                "truncate",
                isFast ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-muted-foreground",
              )}
            >
              {deliveryTimeText}
            </span>
          </div>
        )}

        {quantity === 0 ? (
          <Button variant="ghost"
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className={cn(
              "mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-[var(--seller-radius-btn,0.5rem)] bg-[hsl(var(--seller-deep))] text-[13px] font-semibold text-[hsl(var(--seller-deep-foreground))] transition-transform duration-150 active:scale-[0.97]",
              justAdded && "scale-[0.96]",
              isOutOfStock && "pointer-events-none bg-muted text-muted-foreground",
            )}
          >
            {!isOutOfStock && <ShoppingCart className="h-4 w-4" />}
            {isOutOfStock ? "Нет в наличии" : "В корзину"}
          </Button>
        ) : (
          <div className="cart-pop mt-2 flex h-9 items-center justify-between rounded-[var(--seller-radius-btn,0.5rem)] border border-[hsl(var(--seller-deep))]/15 bg-[hsl(var(--seller-deep))]/[0.06] px-1">
            <Button variant="ghost" size="icon"
              onClick={handleDecrease}
              aria-label="Убрать одну штуку"
              className="flex h-7 w-8 items-center justify-center rounded-lg text-foreground transition-colors active:bg-black/5"
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span className="min-w-4 text-center text-[13px] font-bold tabular-nums text-foreground" aria-live="polite">
              {quantity}
            </span>
            <Button variant="ghost" size="icon"
              onClick={handleIncrease}
              aria-label="Добавить ещё одну штуку"
              className="flex h-7 w-8 items-center justify-center rounded-lg text-foreground transition-colors active:bg-black/5"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
});
