import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Settings, X } from "lucide-react";

/** Подсказки владельцу: заполнение нового сайта и обычный вход в настройки. */
export function OwnerSetupBar({ isApparel = false }: { isApparel?: boolean }) {
  const [searchParams] = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [closed, setClosed] = useState(false);
  const welcome = searchParams.get("welcome") === "1";

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  if (closed) return null;

  if (welcome) {
    return (
      <aside className="relative border-b border-border bg-card px-5 py-5 sm:px-8" aria-label="Следующие шаги для владельца">
        <button type="button" aria-label="Скрыть подсказку" onClick={() => setClosed(true)} className="absolute right-3 top-3 rounded-full p-2 text-muted-foreground">
          <X className="h-4 w-4" />
        </button>
        <p className="pr-8 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Ваш сайт почти готов</p>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-foreground">
          Проверьте цены, размеры и текст о бренде.
          {isApparel && " Мы добавили черновик доставки по Беларуси — укажите свои способ, стоимость и сроки."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {isApparel && (
            <Link to="/seller/delivery" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-foreground px-4 text-[12px] font-semibold text-background">
              Проверить доставку <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
          <Link to="/seller" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[12px] font-semibold text-foreground">
            <Settings className="h-3.5 w-3.5" /> Настроить сайт
          </Link>
        </div>
      </aside>
    );
  }

  return (
    <div
      className={`fixed inset-x-0 top-2 z-50 flex justify-center px-3 transition-all duration-500 ${visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-16 opacity-0"}`}
      role="status"
    >
      <div className="flex items-center gap-2 rounded-full border border-border bg-background/95 py-1.5 pl-4 pr-1.5 text-sm shadow-lg backdrop-blur">
        <span className="text-foreground">Это ваша витрина</span>
        <Link to="/seller" className="inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background">
          <Settings className="h-3.5 w-3.5" />Настроить сайт
        </Link>
        <button type="button" aria-label="Скрыть" onClick={() => setClosed(true)} className="rounded-full p-1 text-muted-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
