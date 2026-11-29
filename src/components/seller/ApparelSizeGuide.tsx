import { Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** Универсальная подсказка без выдуманной размерной таблицы продавца. */
export function ApparelSizeGuide({ sizes }: { sizes: string[] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="link" className="h-auto gap-1.5 px-0 py-0 text-[12px] font-medium text-foreground">
          <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
          Как выбрать
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Как выбрать размер</DialogTitle>
          <DialogDescription>
            У каждого бренда своя посадка. Сверяйте мерки с описанием конкретной вещи.
          </DialogDescription>
        </DialogHeader>
        {sizes.length > 0 && (
          <div className="rounded-xl bg-secondary p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Доступные размеры</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{sizes.join(" · ")}</p>
          </div>
        )}
        <ol className="space-y-3 text-[13px] leading-relaxed text-foreground">
          <li className="flex gap-3"><span className="font-semibold">1.</span><span>Измерьте обхват груди, талии и бёдер без натяжения сантиметровой ленты.</span></li>
          <li className="flex gap-3"><span className="font-semibold">2.</span><span>Сравните результат с параметрами в описании товара. Для свободной посадки учитывайте запас на движение.</span></li>
          <li className="flex gap-3"><span className="font-semibold">3.</span><span>Если сомневаетесь между двумя размерами, уточните у продавца измерения вещи перед заказом.</span></li>
        </ol>
      </DialogContent>
    </Dialog>
  );
}
