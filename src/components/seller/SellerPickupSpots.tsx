import { MapPin } from "lucide-react";

interface SellerPickupSpotsProps {
  lines: string[];
  city?: string | null;
}

/** Общий блок самовывоза для любой витрины одежды, без обещаний примерки. */
export function SellerPickupSpots({ lines, city }: SellerPickupSpotsProps) {
  if (lines.length === 0) return null;

  return (
    <section className="mt-8 border-t border-border px-4 pb-2 pt-6">
      <p className="text-[10.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
        Самовывоз{city ? ` · ${city}` : ""}
      </p>
      <h2 className="mt-2 text-[24px] font-normal leading-[1.15] tracking-[-0.02em] text-foreground sm:text-[28px]">
        Где забрать заказ
      </h2>
      <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">
        Выберите самовывоз при оформлении — продавец подтвердит заказ и удобную точку.
      </p>

      <ul className="mt-4 divide-y divide-border border-y border-border">
        {lines.map((line, index) => (
          <li key={`${line}-${index}`} className="flex items-start gap-2.5 py-3 text-[13.5px] leading-snug text-foreground">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
            <span className="break-words">{line.replace(/^\d+\.\s*/, "")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
