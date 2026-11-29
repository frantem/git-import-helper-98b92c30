import { Store, Truck, UserRoundCheck } from "lucide-react";
import { getApparelTrustItems, type ApparelTrustItem } from "@/lib/apparelTrust";
import { cn } from "@/lib/utils";

interface SellerApparelTrustProps {
  deliveryEnabled?: boolean | null;
  pickupEnabled?: boolean | null;
  city?: string | null;
}

const ITEM_CONTENT = {
  delivery: { icon: Truck, title: "Доставка", hint: "Условия — при оформлении" },
  pickup: { icon: Store, title: "Самовывоз", hint: "Забрать у продавца" },
  guest: { icon: UserRoundCheck, title: "Без регистрации", hint: "Заказ по контактам" },
} satisfies Record<ApparelTrustItem, { icon: typeof Truck; title: string; hint: string }>;

/** Общий блок доверия: никаких обещаний примерки, обмена или оплаты без настроек. */
export function SellerApparelTrust({ deliveryEnabled, pickupEnabled, city }: SellerApparelTrustProps) {
  const items = getApparelTrustItems({ deliveryEnabled, pickupEnabled });

  return (
    <section aria-label="Преимущества покупки" className="border-y border-border/70 bg-card">
      <div className={cn("mx-auto grid max-w-6xl", items.length === 3 ? "grid-cols-3" : items.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
        {items.map((item, index) => {
          const content = ITEM_CONTENT[item];
          const Icon = content.icon;
          return (
            <div key={item} className={cn("flex min-w-0 flex-col items-center px-2 py-3 text-center", index > 0 && "border-l border-border/70")}>
              <Icon className="h-[18px] w-[18px] shrink-0 text-foreground" strokeWidth={1.5} aria-hidden="true" />
              <p className="mt-1.5 text-[11px] font-semibold leading-tight text-foreground">{content.title}</p>
              <p className="mt-1 line-clamp-2 text-[10px] leading-tight text-muted-foreground">
                {item === "pickup" && city?.trim() ? city.trim() : content.hint}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
