import { useMemo } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, ExternalLink } from "lucide-react";
import { Header } from "@/components/Header";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BynSymbol } from "@/components/ui/byn-symbol";
import { formatPrice } from "@/lib/priceUtils";
import { acquisitionTraffic, buildFunnel, daysLeft, storeStage, visitorSources, type StoreStage, type VisitLite } from "@/lib/adminAnalytics";

const PERIODS = [7, 30, 90] as const;

interface StoreRow {
  id: string; name: string; slug: string | null; store_type: string; created_at: string;
  user_id: string | null; trial_ends_at: string | null; plan: string; is_blocked: boolean | null;
  acquisition: { source?: string; campaign?: string } | null;
}

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const STAGE_LABEL: Record<StoreStage, string> = {
  no_products: "Нет товаров",
  no_orders: "Нет заказов",
  active: "Есть заказы",
};

export default function AdminAnalytics() {
  const { user, role, isLoading } = useAuth();
  const [params, setParams] = useSearchParams();
  const requestedDays = Number(params.get("days"));
  const days = PERIODS.some((p) => p === requestedDays) ? requestedDays : 30;
  const stageFilter = (params.get("stage") as StoreStage | "all") || "all";
  const since = useMemo(() => new Date(Date.now() - days * 86400000).toISOString(), [days]);

  const q = useQuery({
    queryKey: ["admin-analytics", days],
    enabled: role === "admin",
    queryFn: async () => {
      const [visits, stores, products, items, profiles] = await Promise.all([
        fetchAll<VisitLite>((a, b) => supabase.from("site_visits").select("visitor_id, page_path, referrer, visited_at").gte("visited_at", since).order("visited_at").range(a, b)),
        fetchAll<StoreRow>((a, b) => supabase.from("farmers").select("id, name, slug, store_type, created_at, user_id, trial_ends_at, plan, is_blocked, acquisition").order("created_at", { ascending: false }).range(a, b) as never),
        fetchAll<{ farmer_id: string | null }>((a, b) => supabase.from("products").select("farmer_id").eq("is_deleted", false).order("id").range(a, b)),
        fetchAll<{ farmer_id: string; order_id: string; quantity: number; unit_price: number; created_at: string; status: string }>((a, b) => supabase.from("order_items").select("farmer_id, order_id, quantity, unit_price, created_at, status").order("id").range(a, b)),
        fetchAll<{ user_id: string; email: string | null; phone: string | null; full_name: string | null; updated_at: string }>((a, b) => supabase.from("profiles").select("user_id, email, phone, full_name, updated_at").order("id").range(a, b)),
      ]);
      return { visits, stores, products, items, profiles };
    },
  });

  const view = useMemo(() => {
    if (!q.data) return null;
    const { visits, stores, products, items, profiles } = q.data;
    const prodBy = new Map<string, number>();
    products.forEach((p) => p.farmer_id && prodBy.set(p.farmer_id, (prodBy.get(p.farmer_id) ?? 0) + 1));
    const ordersBy = new Map<string, Set<string>>();
    let gmv = 0; const ordersInPeriod = new Set<string>();
    items.forEach((i) => {
      if (i.status === "cancelled") return;
      const storeOrders = ordersBy.get(i.farmer_id) ?? new Set<string>();
      storeOrders.add(i.order_id);
      ordersBy.set(i.farmer_id, storeOrders);
      if (i.created_at >= since && i.status !== "cancelled") { gmv += i.quantity * i.unit_price; ordersInPeriod.add(i.order_id); }
    });
    const profileBy = new Map(profiles.map((p) => [p.user_id, p]));

    const visitors = new Set(visits.map((v) => v.visitor_id));
    const traffic = acquisitionTraffic(visits);
    const newStores = stores.filter((s) => s.created_at >= since);
    const withProducts = newStores.filter((s) => (prodBy.get(s.id) ?? 0) > 0);
    const withOrders = withProducts.filter((s) => (ordersBy.get(s.id)?.size ?? 0) > 0);

    const funnel = buildFunnel([
      { label: "Создали витрину", count: newStores.length },
      { label: "Добавили товар", count: withProducts.length },
      { label: "Получили первый заказ", count: withOrders.length },
    ]);

    const src = visitorSources(visits);
    const bySource = new Map<string, { visitors: number; stores: number }>();
    src.forEach((s) => { const r = bySource.get(s) ?? { visitors: 0, stores: 0 }; r.visitors++; bySource.set(s, r); });
    newStores.forEach((s) => {
      const key = s.acquisition?.source ? (s.acquisition.campaign ? `${s.acquisition.source} · ${s.acquisition.campaign}` : s.acquisition.source) : "неизвестно";
      const r = bySource.get(key) ?? { visitors: 0, stores: 0 }; r.stores++; bySource.set(key, r);
    });
    const sources = [...bySource.entries()].sort((a, b) => b[1].visitors - a[1].visitors);

    const pages = new Map<string, number>();
    visits.forEach((v) => { const p = v.page_path.split("?")[0]; pages.set(p, (pages.get(p) ?? 0) + 1); });
    const topPages = [...pages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

    const merchants = stores.map((s) => {
      const pc = prodBy.get(s.id) ?? 0; const oc = ordersBy.get(s.id)?.size ?? 0;
      return { ...s, products: pc, orders: oc, stage: storeStage(pc, oc), profile: s.user_id ? profileBy.get(s.user_id) : undefined, left: daysLeft(s.trial_ends_at) };
    });
    const now = new Date().toISOString();
    return {
      visitors: visitors.size, views: visits.length, newStores: newStores.length, gmv, orders: ordersInPeriod.size,
      totalStores: stores.length, onTrial: stores.filter((s) => s.trial_ends_at && s.trial_ends_at > now).length,
      funnel, traffic, sources, topPages, merchants,
    };
  }, [q.data, since]);

  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  if (!user) return <Navigate to="/auth" replace />;
  if (role !== "admin") return <Navigate to="/admin" replace />;

  const set = (k: string, v: string) => { const n = new URLSearchParams(params); n.set(k, v); setParams(n, { replace: true }); };
  const rows = view?.merchants.filter((m) => stageFilter === "all" || m.stage === stageFilter) ?? [];

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <Header />
      <main className="container mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/admin" className="text-muted-foreground"><ArrowLeft className="h-5 w-5" /></Link>
          <h1 className="text-2xl font-bold flex-1">Аналитика сервиса</h1>
          <div className="flex gap-1 rounded-full bg-muted p-1">
            {PERIODS.map((p) => (
              <Button variant="ghost" size="sm" aria-pressed={days === p} key={p} onClick={() => set("days", String(p))} className={`px-3 py-1 rounded-full text-sm ${days === p ? "bg-background font-semibold shadow-sm" : "text-muted-foreground"}`}>{p} дн.</Button>
            ))}
          </div>
        </div>

        {q.isError ? (
          <div role="alert" className="py-12 text-center space-y-3">
            <p>Не удалось загрузить аналитику. Проверьте соединение и попробуйте ещё раз.</p>
            <Button variant="outline" onClick={() => void q.refetch()}>Повторить</Button>
          </div>
        ) : q.isLoading || !view ? (
          <div className="py-20 flex justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>
        ) : (
          <>
            <section className="grid grid-cols-2 lg:grid-cols-6 gap-3">
              {[
                ["Посетители", view.visitors], ["Просмотры", view.views], ["Новые витрины", view.newStores],
                ["Всего витрин", view.totalStores], ["На пробном периоде", view.onTrial], ["Заказы у мерчантов", view.orders],
              ].map(([l, v]) => (
                <div key={l as string} className="rounded-xl bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-2xl font-bold">{v}</p></div>
              ))}
              <div className="rounded-xl bg-card p-4 col-span-2 lg:col-span-6"><p className="text-xs text-muted-foreground">Стоимость товаров в неотменённых заказах за период, без доставки</p><p className="text-2xl font-bold flex items-center gap-1">{formatPrice(view.gmv).formatted} <BynSymbol /></p></div>
            </section>

            <section className="border-t pt-6">
              <h2 className="font-bold mb-2">Переходы к регистрации</h2>
              <p className="text-sm">Главная: <strong>{view.traffic.landing}</strong> посетителей → открыли вход после главной: <strong>{view.traffic.auth}</strong> ({view.traffic.landing ? Math.round(view.traffic.auth / view.traffic.landing * 100) : 0}%).</p>
              <p className="text-xs text-muted-foreground mt-2">Открытие входа не означает завершённую регистрацию. Подтверждение почты и ошибки генерации пока отдельно не отслеживаются.</p>
            </section>
            <section className="border-t pt-6">
              <h2 className="font-bold mb-1">Активация новых витрин</h2>
              <p className="text-xs text-muted-foreground mb-4">Витрины, созданные за выбранный период: их состояние сейчас. Посещения и витрины не смешиваются в одну конверсию.</p>
              <div className="space-y-2">
                {view.funnel.map((s, i) => {
                  const max = Math.max(view.funnel[0].count, 1);
                  const weak = s.pctOfPrev !== null && s.pctOfPrev < 100 && s.pctOfPrev === Math.min(...view.funnel.slice(1).map((f) => f.pctOfPrev ?? 100));
                  return (
                    <div key={s.label}>
                      <div className="flex justify-between text-sm"><span>{i + 1}. {s.label}</span><span className="font-semibold">{s.count}{s.pctOfPrev !== null && <span className={`ml-2 ${weak ? "text-destructive" : "text-muted-foreground"}`}>{s.pctOfPrev}%</span>}</span></div>
                      <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${Math.max((s.count / max) * 100, 1)}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl bg-card p-4">
                <h2 className="font-bold mb-3">Откуда приходят (реклама и каналы)</h2>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted-foreground"><th className="py-1">Источник</th><th className="text-right">Посетители</th><th className="text-right">Витрины</th></tr></thead>
                  <tbody>
                    {view.sources.map(([s, r]) => (
                      <tr key={s} className="border-t"><td className="py-1.5 break-all">{s}</td><td className="text-right">{r.visitors}</td><td className="text-right">{r.stores}</td></tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-muted-foreground mt-3">Источники новых витрин сохраняются с момента подключения учёта. Старые данные не восстанавливаются; посетители и витрины здесь не являются одной связанной группой.</p>
              </section>
              <section className="rounded-xl bg-card p-4">
                <h2 className="font-bold mb-3">Популярные страницы</h2>
                <table className="w-full text-sm"><tbody>
                  {view.topPages.map(([p, c]) => <tr key={p} className="border-t"><td className="py-1.5 break-all">{p}</td><td className="text-right">{c}</td></tr>)}
                </tbody></table>
              </section>
            </div>

            <section className="rounded-xl bg-card p-4">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <h2 className="font-bold flex-1">Мерчанты</h2>
                {(["all", "no_products", "no_orders", "active"] as const).map((s) => (
                  <Button variant={stageFilter === s ? "default" : "outline"} size="sm" aria-pressed={stageFilter === s} key={s} onClick={() => set("stage", s)} className="px-3 py-1 rounded-full text-xs">
                    {s === "all" ? "Все" : STAGE_LABEL[s]} ({s === "all" ? view.merchants.length : view.merchants.filter((m) => m.stage === s).length})
                  </Button>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[760px]">
                  <thead><tr className="text-left text-muted-foreground"><th className="py-1">Витрина</th><th>Контакт</th><th>Ниша</th><th>Источник</th><th className="text-right">Товары</th><th className="text-right">Заказы</th><th>Статус</th><th className="text-right">Пробный</th><th>Создана</th></tr></thead>
                  <tbody>
                    {rows.map((m) => (
                      <tr key={m.id} className="border-t align-top">
                        <td className="py-1.5">{m.slug ? <Link to={`/seller/${m.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:underline">{m.name}<ExternalLink className="h-3 w-3" /></Link> : m.name}</td>
                        <td className="text-xs">{m.profile?.email ?? "—"}{m.profile?.phone && <div>{m.profile.phone}</div>}</td>
                        <td>{m.store_type}</td>
                        <td className="text-xs">{m.acquisition?.source ?? "—"}{m.acquisition?.campaign && <div>{m.acquisition.campaign}</div>}</td>
                        <td className="text-right">{m.products}</td>
                        <td className="text-right">{m.orders}</td>
                        <td><span className={`text-xs px-2 py-0.5 rounded-full ${m.stage === "active" ? "bg-primary/20" : m.stage === "no_products" ? "bg-destructive/15 text-destructive" : "bg-muted"}`}>{STAGE_LABEL[m.stage]}</span></td>
                        <td className="text-right">{m.left === null ? "—" : m.left > 0 ? `${m.left} дн.` : "закончился"}</td>
                        <td className="text-xs whitespace-nowrap">{new Date(m.created_at).toLocaleDateString("ru-RU", { timeZone: "Europe/Minsk" })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
