import { Instagram, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cdnImage } from "@/lib/imageCdn";

/** Fixed fashion masthead: the merchant controls content and colors, not layout. */
export function ApparelHero({ name, coverUrl, avatarUrl, description, location, instagram, contactHref, productsCount, loading }: {
  name: string; coverUrl?: string | null; avatarUrl?: string | null; description?: string | null;
  location?: string | null; instagram?: string | null; contactHref?: string | null; productsCount: number; loading: boolean;
}) {
  return <section className="apparel-masthead">
    <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        {avatarUrl && <img src={cdnImage(avatarUrl, "thumb")} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />}
        <span className="truncate text-sm font-semibold text-foreground">{name}</span>
      </div>
      <div className="flex shrink-0 gap-1">
        {instagram && <Button asChild variant="ghost" size="icon" className="rounded-full"><a href={`https://instagram.com/${instagram}`} target="_blank" rel="noreferrer" aria-label={`Instagram @${instagram}`}><Instagram /></a></Button>}
        {contactHref && <Button asChild variant="ghost" size="icon" className="rounded-full"><a href={contactHref} aria-label="Написать продавцу"><MessageCircle /></a></Button>}
      </div>
    </div>
    <div className="apparel-cover relative aspect-[2/1] overflow-hidden">
      {coverUrl && <img src={cdnImage(coverUrl, "banner")} alt={name} className="absolute inset-0 h-full w-full object-cover" loading="eager" decoding="async" />}
      <div className="apparel-cover-shade absolute inset-0" aria-hidden="true" />
      <div className="absolute inset-0 flex flex-col justify-end px-5 py-5 sm:px-8 sm:py-8">
        <h1 className="apparel-brand max-w-[75%] break-words font-serif text-[28px] font-medium leading-tight sm:text-[40px]">{name}</h1>
      </div>
    </div>
    {description && <p className="px-4 pt-3 text-[13px] leading-relaxed text-foreground sm:px-6 sm:text-sm">{description}</p>}
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-[11px] text-muted-foreground sm:px-6">
      <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />{loading ? "Загружаем товары…" : productsCount > 0 ? "Принимает заказы" : "Под заказ"}</span>
      {location && <><span aria-hidden="true">·</span><span>{location}</span></>}
    </div>
  </section>;
}