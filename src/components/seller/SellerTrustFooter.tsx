import { memo } from "react";
import { Link } from "react-router-dom";
import { Star, ChevronRight } from "lucide-react";
import { cleanSellerName } from "@/lib/sellerName";
import { cn } from "@/lib/utils";

export interface SellerContacts {
  phone?: string | null;
  instagram?: string | null;
  telegram?: string | null;
  viber?: string | null;
  whatsapp?: string | null;
}

interface SellerTrustFooterProps {
  name: string;
  sellerSlug: string;
  rating?: number | null;
  reviewCount?: number;
  isApparel?: boolean;
}

/** Отзывы остаются в общем разделе бренда, без тяжёлой контрастной плашки. */
export const SellerTrustFooter = memo(function SellerTrustFooter({
  name,
  sellerSlug,
  rating,
  reviewCount = 0,
  isApparel = false,
}: SellerTrustFooterProps) {
  return (
    <section className={isApparel ? "mt-2" : "mb-4"}>
      <Link
        to={`/seller/${encodeURIComponent(sellerSlug)}/reviews`}
        className={cn(
          "flex items-center gap-3",
          isApparel
            ? "border-y border-border py-4 text-foreground"
            : "rounded-2xl bg-[hsl(var(--seller-deep))] p-4 text-[hsl(var(--seller-deep-foreground))]",
        )}
      >
        <Star className={cn("h-5 w-5 flex-shrink-0", isApparel ? "text-foreground" : "fill-accent text-accent")} strokeWidth={1.5} />
        <div className="flex-1">
          <p className="text-[14px] font-medium">Отзывы покупателей</p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {rating != null && reviewCount > 0
              ? `${rating.toFixed(1)} · ${reviewCount} ${reviewCount === 1 ? "отзыв" : "отзывов"}`
              : "Впечатления о товарах и заказах"}
          </p>
        </div>
        <ChevronRight className="h-5 w-5 flex-shrink-0" />
      </Link>

      {!isApparel && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {cleanSellerName(name)} — витрина продавца на площадке LOCUS.
        </p>
      )}
    </section>
  );
});
