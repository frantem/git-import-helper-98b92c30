import { getApparelTrustItems, type ApparelTrustItem } from "@/lib/apparelTrust";

interface SellerApparelTrustProps {
  deliveryEnabled?: boolean | null;
  pickupEnabled?: boolean | null;
  city?: string | null;
}

const ITEM_TITLE: Record<ApparelTrustItem, string> = {
  delivery: "Доставка",
  pickup: "Самовывоз",
  guest: "Без регистрации",
};

/** Тонкая журнальная строка вместо технических карточек под обложкой. */
export function SellerApparelTrust({ deliveryEnabled, pickupEnabled, city }: SellerApparelTrustProps) {
  const items = getApparelTrustItems({ deliveryEnabled, pickupEnabled });

  return (
    <section aria-label="Преимущества покупки" className="border-b border-border/70 px-5 py-3.5">
      <ul className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-center text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        {items.map((item, index) => (
          <li key={item} className="flex items-center gap-2.5">
            {index > 0 && <span className="text-border" aria-hidden="true">•</span>}
            <span>{ITEM_TITLE[item]}{item === "pickup" && city?.trim() ? ` · ${city.trim()}` : ""}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
