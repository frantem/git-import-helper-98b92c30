import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** id секции каталога: слаг категории может содержать пробелы и кириллицу. */
export function catSectionId(slug: string) {
  return `cat-${slug.replace(/[^A-Za-z0-9_-]/g, "-")}`;
}

interface Category {
  slug: string;
  name: string;
  emoji?: string | null;
}

/**
 * Табы категорий под тизером доставки.
 *
 * Быстрый серфинг: тап плавно прокручивает к нужной секции каталога,
 * «Все» возвращает к началу каталога. Названия — из категорий продавца.
 */
export function SellerCategoryTabs({ categories, isApparel = false, onSelect }: { categories: Category[]; isApparel?: boolean; onSelect?: (slug: string) => void }) {
  const [active, setActive] = useState<string>("all");

  if (!isApparel && categories.length < 2) return null;

  const go = (slug: string) => {
    setActive(slug);
    if (onSelect) { onSelect(slug); return; }
    const id = slug === "all" ? "seller-catalog" : catSectionId(slug);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className={cn("scrollbar-hide overflow-x-auto pt-2", isApparel ? "px-5 pb-3" : "-mx-3 px-3")}>
      <div className="flex w-max gap-1.5">
        {[{ slug: "all", name: "Все", emoji: null }, ...categories.filter(c => !isApparel || c.slug !== 'all')].map((category) => {
          const isActive = active === category.slug;
          return (
            <Button
              key={category.slug}
              variant="ghost"
              type="button"
              aria-pressed={isActive}
              onClick={() => go(category.slug)}
              className={cn(
                "h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[12px] font-medium transition-colors",
                isActive
                  ? "bg-[hsl(var(--seller-deep))] text-[hsl(var(--seller-deep-foreground))]"
                  : "bg-card text-foreground/80 ring-1 ring-border",
              )}
            >
              {category.emoji ? `${category.emoji} ` : ""}
              {category.name}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
