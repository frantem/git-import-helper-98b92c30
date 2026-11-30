import { memo, useState } from "react";
import { ArrowRight, Minus, Plus, ShoppingCart, Heart, Package, Truck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Product } from "@/data/products";
import { useCart } from "@/contexts/CartContext";
import { apparelSizeCartSelection, parseApparelSizes } from "@/lib/apparelSizes";
import { cn } from "@/lib/utils";
import { isFoodProduct } from "@/lib/storefrontKind";
import { formatPrice, calculateOldPrice } from "@/lib/priceUtils";
import { BynSymbol } from "@/components/ui/byn-symbol";
import { OptimizedImage } from "@/components/ui/optimized-image";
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
  const variants = isApparel
    ? (product as Product & { variants?: { id: string; label: string; price: number; unit: string }[] }).variants ?? []
    : [];
  const availableSizes = isApparel
    ? (variants.length > 0 ? variants.map((variant) => variant.label) : parseApparelSizes(product.unit))
    : [];

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(product.id);

  const cartItem = items.find((item) => item.product.id === product.id);
  const quantity = cartItem?.quantity ?? 0;
  const itemKey = cartItem ? getItemKey(cartItem) : null;

  const toggleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onToggleFavorite?.(product.id);
  };

  const openDetails = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (onOpen) onOpen();
    else navigate(`/product/${product.slug || product.id}`);
  };

  const handleSizeOrder = (e: React.MouseEvent, size: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (hasRequiredFields) {
      saveAnchor(e);
      const query = new URLSearchParams({ fill_required: "true", size });
      navigate(`/product/${product.slug || product.id}?${query.toString()}`);
      return;
    }
    const selection = apparelSizeCartSelection(size, variants);
    const added = addToCart(product, selection.variant, selection.customFields);
    if (added) navigate("/checkout");
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (hasRequiredFields) {
      saveAnchor();
      navigate(`/product/${product.slug || product.id}?fill_required=true`);
      return;
    }

    if (product.defaultVariant) {
      addToCart(product, product.defaultVariant);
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
            isApparel ? "aspect-[3/4]" : "aspect-square",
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
            <div className={cn("absolute left-2 top-2 rounded-full px-2.5 py-1 text-[10px] font-semibold", isApparel ? "bg-card/90 text-foreground backdrop-blur-sm" : "bg-accent text-accent-foreground")}>
              Новинка
            </div>
          )}

          {isUUID && onToggleFavorite && (
            <Button variant="ghost" size="icon"
              onClick={toggleFavorite}
              className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-card/70 text-foreground backdrop-blur-sm"
              aria-label={isFavorite ? "Удалить из избранного" : "Добавить в избранное"}
              aria-pressed={isFavorite}
              title={isFavorite ? "Удалить из избранного" : "Добавить в избранное"}
            >
              <Heart className={cn("h-4 w-4", isFavorite && "fill-current")} />
            </Button>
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

        {isApparel && availableSizes.length > 0 && !isOutOfStock && (
          <div className="mt-2 flex flex-wrap gap-1" aria-label="Быстрый заказ по размеру">
            {availableSizes.slice(0, 5).map((size) => (
              <Button
                key={size}
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Оформить заказ, размер ${size}`}
                title={`Размер ${size} — сразу к оформлению`}
                onClick={(event) => handleSizeOrder(event, size)}
                className="h-8 min-w-8 rounded-full border border-border bg-transparent px-2 text-[10px] font-semibold text-foreground"
              >
                {size}
              </Button>
            ))}
            {availableSizes.length > 5 && (
              <Button type="button" variant="ghost" size="sm" onClick={openDetails} className="h-8 rounded-full px-1.5 text-[10px] text-muted-foreground" aria-label="Показать все размеры">
                +{availableSizes.length - 5}
              </Button>
            )}
          </div>
        )}

        {isApparel && (
          <Button
            type="button"
            variant="outline"
            disabled={isOutOfStock}
            onClick={openDetails}
            className="mt-3 h-9 w-full gap-1.5 rounded-full border-foreground/20 bg-transparent text-[12px] font-semibold text-foreground"
          >
            {isOutOfStock ? "Нет в наличии" : availableSizes.length > 0 ? "О товаре" : "Подробнее"}
            {!isOutOfStock && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          </Button>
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

        {!isApparel && (quantity === 0 ? (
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
        ))}
      </div>
    </div>
  );
});
