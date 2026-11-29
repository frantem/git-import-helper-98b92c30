import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Settings, X } from "lucide-react";

/** Небольшая плашка для владельца: появляется через 5 секунд и ведёт в панель настройки. */
export function OwnerSetupBar() {
  const [visible, setVisible] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  if (closed) return null;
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
