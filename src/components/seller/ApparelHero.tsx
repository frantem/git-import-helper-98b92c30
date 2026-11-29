import { ArrowDown, Search, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cdnImage } from "@/lib/imageCdn";
import { useCart } from "@/contexts/CartContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

/** Fixed fashion masthead: the merchant controls content and colors, not layout. */
export function ApparelHero({ name, coverUrl, description, onSearch }: {
  name: string; coverUrl?: string | null; avatarUrl?: string | null; description?: string | null;
  location?: string | null; instagram?: string | null; contactHref?: string | null; productsCount: number; loading: boolean; onSearch?: () => void;
}) {
  const { totalItems } = useCart();
  const navigate = useNavigate();
  return <section className="apparel-masthead">
    <div className="apparel-cover relative overflow-hidden">
      {coverUrl && <img src={cdnImage(coverUrl, "banner")} alt={name} className="absolute inset-0 h-full w-full object-cover" loading="eager" decoding="async" />}
      <div className="apparel-cover-shade absolute inset-0" aria-hidden="true" />
      <div className="absolute left-5 top-5 z-10 flex gap-2">
        <Button variant="ghost" size="icon" className="apparel-cover-action rounded-full" aria-label="Поиск товаров" title="Поиск товаров" onClick={onSearch}><Search className="h-5 w-5" /></Button>
        <Button variant="ghost" size="icon" className="apparel-cover-action relative rounded-full" aria-label="Корзина" title="Корзина" onClick={() => totalItems ? navigate('/checkout') : toast.message('Корзина пока пуста')}><ShoppingBag className="h-5 w-5" />{totalItems > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] text-primary-foreground">{totalItems}</span>}</Button>
      </div>
      <div className="absolute inset-0 flex flex-col justify-end px-5 pb-8 sm:px-10 sm:pb-10">
        <h1 className="apparel-brand max-w-[85%] break-words font-serif text-[36px] font-normal leading-tight sm:text-[48px]">{name}</h1>
        {description && <p className="apparel-brand mt-2 line-clamp-2 max-w-[280px] text-[13px] leading-relaxed sm:max-w-md sm:text-base">{description}</p>}
        <a href="#seller-catalog" className="apparel-cover-cta mt-5 inline-flex h-11 w-fit items-center gap-2 rounded-full px-5 text-[13px] font-semibold transition-transform active:scale-[0.98]">
          Смотреть коллекцию
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </div>
  </section>;
}