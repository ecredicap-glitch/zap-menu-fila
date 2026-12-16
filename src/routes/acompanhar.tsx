import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Clock, Search, CheckCircle2, ChefHat, Truck, ShoppingBag } from "lucide-react";
import { useAppState } from "../lib/app-state";
import { ORDER_STATUS_LABEL, OrderStatus } from "../lib/queue";
import { Order } from "../lib/demo-store";
import { ThemeToggle } from "../components/theme-toggle";

export const Route = createFileRoute("/acompanhar")({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search["code"] === "string" ? search["code"] : "",
    token: typeof search["token"] === "string" ? search["token"] : "",
  }),
  component: AcompanharPage,
});

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: "recebido", label: "Recebido" },
  { status: "em_preparo", label: "Em preparo" },
  { status: "pronto", label: "Pronto" },
  { status: "saiu_entrega", label: "Saiu p/ entrega" },
  { status: "entregue", label: "Entregue" },
];

function AcompanharPage() {
  const { code: initialCode, token } = Route.useSearch();
  const { orders } = useAppState();
  const [query, setQuery] = useState(initialCode || orders[0]?.code || "");
  const [remoteOrder, setRemoteOrder] = useState<Order | null>(null);
  const [trackingError, setTrackingError] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(Boolean(token));

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/orders/tracking/${encodeURIComponent(token)}`, { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Não foi possível localizar este pedido.");
        const source = payload.order;
        const statusMap: Record<string, OrderStatus> = {
          received: "recebido", confirmed: "recebido", preparing: "em_preparo",
          ready: "pronto", out_for_delivery: "saiu_entrega", completed: "entregue", cancelled: "cancelado",
        };
        if (!active) return;
        setRemoteOrder({
          id: token,
          code: source.code,
          customerName: source.customerName,
          customerPhone: "",
          deliveryType: source.fulfillment === "delivery" ? "entrega" : "retirada",
          status: statusMap[source.status] ?? "recebido",
          items: source.items.map((item: { name: string; quantity: number; unitPrice: number; options?: Array<{ name: string }> }) => ({
            menuItemId: item.name,
            name: item.name,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            selectedOptions: (item.options ?? []).map((option) => option.name),
          })),
          total: source.total,
          prepMinutes: 15,
          estimatedWaitMinutes: source.estimatedWaitMax,
          createdAt: source.createdAt,
          source: "cardapio",
        });
        setTrackingError("");
      } catch (error) {
        if (active) setTrackingError(error instanceof Error ? error.message : "Não foi possível carregar o pedido.");
      } finally {
        if (active) setTrackingLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(load, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [token]);

  const normalized = query.trim().startsWith("#")
    ? query.trim()
    : `#${query.trim()}`;

  const order = token ? remoteOrder : orders.find(
    (o) => o.code.toLowerCase() === normalized.toLowerCase()
  );

  const currentStepIdx = order
    ? STEPS.findIndex((s) => s.status === order.status)
    : -1;

  return (
    <div className="fp-page">
      <header className="fp-topbar">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-3">
            <span className="fp-brand-mark">FP</span>
            <span><span className="fp-brand-name block leading-none">FilaPronta</span><span className="mt-1 block text-[9px] font-extrabold uppercase tracking-[0.2em] text-luxury-text-body">acompanhe seu pedido</span></span>
          </Link>
          <div className="flex items-center gap-2"><ThemeToggle compact /><Link to="/loja/$slug" params={{ slug: "forno-e-fila" }} className="fp-button-secondary !px-3.5 !py-2.5"><ArrowLeft className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Voltar ao cardápio</span><span className="sm:hidden">Cardápio</span></Link></div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12">
        <div className="mb-7 max-w-2xl">
          <p className="fp-kicker">Do forno até você</p>
          <h1 className="mt-2 text-3xl font-black tracking-[-0.06em] sm:text-4xl">Seu pedido está a caminho.</h1>
          <p className="mt-2 text-sm leading-6 text-luxury-text-body">Consulte a etapa atual e a previsão de chegada sem precisar perguntar no WhatsApp.</p>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[0.72fr_1.28fr]">
          <section className="fp-card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-md bg-luxury-accent-subtle text-luxury-accent"><Search className="h-5 w-5" /></span>
              <div><h2 className="text-base font-extrabold">Localizar pedido</h2><p className="mt-1 text-xs leading-5 text-luxury-text-body">Digite o código que recebeu na confirmação.</p></div>
            </div>
            <label className="mt-6 block text-[10px] font-extrabold uppercase tracking-[0.16em] text-luxury-text-body" htmlFor="order-code">Código do pedido</label>
            <div className="relative mt-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-luxury-text-body" />
              <input id="order-code" type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ex.: #101" className="fp-input pl-10 text-sm" />
            </div>
            <div className="mt-5 flex items-center gap-2 rounded-md bg-luxury-success-layer px-3.5 py-3 text-xs font-semibold text-luxury-success-strong">
              <span className="h-2 w-2 rounded-md bg-luxury-support-success" />
              A atualização acompanha o status informado pela cozinha.
            </div>
            {trackingLoading && <div className="mt-5 rounded-md bg-luxury-surface-base p-4 text-xs font-semibold text-luxury-text-body">Carregando acompanhamento seguro do pedido…</div>}
            {trackingError && <div className="mt-5 rounded-md bg-luxury-error-layer p-4 text-xs leading-5 text-luxury-support-error">{trackingError}</div>}
            {!token && !order && <div className="mt-5 rounded-md bg-luxury-error-layer p-4 text-xs leading-5 text-luxury-support-error">Nenhum pedido encontrado com o código <strong>{normalized || "informado"}</strong>.</div>}
          </section>

          {order && (
            <div className="space-y-5">
              <section className="fp-card relative isolate overflow-hidden p-5 text-luxury-text-primary sm:p-7">
                <div className="absolute -right-12 -top-16 -z-10 h-56 w-56 rounded-md bg-luxury-accent/20 blur-2xl" />
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.19em] text-luxury-accent">Pedido {order.code}</span>
                    <h2 className="mt-2 text-2xl font-black tracking-[-0.045em]">{ORDER_STATUS_LABEL[order.status]}</h2>
                    <p className="mt-1 text-xs text-luxury-text-body">Para {order.customerName}</p>
                  </div>
                  <div className="border border-luxury-border-subtle bg-luxury-surface-card px-4 py-3">
                    <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-luxury-text-body"><Clock className="h-3.5 w-3.5 text-luxury-accent" /> Previsão</span>
                    <p className="mt-1 text-xl font-semibold">~{order.estimatedWaitMinutes} <span className="text-xs font-semibold text-luxury-text-body">min</span></p>
                  </div>
                </div>
                <div className="mt-6 h-2 overflow-hidden rounded-md bg-luxury-border-subtle">
                  <div className="h-full rounded-md bg-gradient-to-r from-luxury-accent to-luxury-support-warning transition-all" style={{ width: `${Math.max(8, ((currentStepIdx + 1) / STEPS.length) * 100)}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-[9px] font-semibold uppercase tracking-wider text-luxury-text-body"><span>Recebido</span><span>Entrega</span></div>
              </section>

              <section className="fp-card p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div><p className="fp-kicker">Etapas do pedido</p><h3 className="mt-1 text-lg font-extrabold">Acompanhe cada passo</h3></div>
                  <span className="rounded-md bg-luxury-success-layer px-3 py-1.5 text-[10px] font-extrabold text-luxury-success-strong">AO VIVO</span>
                </div>
                <div className="mt-6 grid gap-3 sm:grid-cols-5">
                  {STEPS.map((step, idx) => {
                    const done = currentStepIdx >= idx;
                    const Icon = idx === 1 ? ChefHat : idx === 3 ? Truck : CheckCircle2;
                    return (
                      <div key={step.status} className={`relative flex gap-3 rounded-md p-3 sm:flex-col sm:items-center sm:text-center ${done ? "bg-luxury-surface-base" : "bg-luxury-surface-card"}`}>
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${done ? "bg-luxury-support-success text-luxury-text-primary" : "border border-luxury-border-subtle bg-luxury-surface-card text-luxury-text-tertiary"}`}><Icon className="h-4 w-4" /></span>
                        <span className={`self-center text-[11px] font-extrabold leading-4 sm:self-auto ${done ? "text-luxury-text-primary" : "text-luxury-text-body"}`}>{step.label}</span>
                        {idx < STEPS.length - 1 && <span className={`absolute bottom-[-.45rem] left-7 h-2 w-[2px] sm:bottom-auto sm:left-auto sm:right-[-.45rem] sm:top-1/2 sm:h-[2px] sm:w-2 ${currentStepIdx > idx ? "bg-luxury-support-success" : "bg-luxury-border-subtle"}`} />}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="fp-card p-5 sm:p-6">
                <div className="flex items-center gap-3 border-b border-luxury-border-subtle pb-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-luxury-surface-base text-luxury-text-body"><ShoppingBag className="h-4 w-4" /></span>
                  <div><h3 className="text-sm font-extrabold">Resumo do pedido</h3><p className="text-[10px] text-luxury-text-body">Preparado com carinho</p></div>
                </div>
                <ul className="mt-4 space-y-3 text-xs">
                  {order.items.map((item, idx) => (
                    <li key={idx} className="flex justify-between gap-3">
                      <span className="font-semibold text-luxury-text-primary">{item.quantity}× {item.name}{item.selectedOptions.length > 0 && <span className="block pl-5 pt-1 text-[10px] font-medium text-luxury-text-body">+ {item.selectedOptions.join(", ")}</span>}</span>
                      <span className="shrink-0 font-bold">R$ {(item.unitPrice * item.quantity).toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex justify-between border-t border-luxury-border-subtle pt-4 text-sm font-extrabold"><span>Total</span><span>R$ {order.total.toFixed(2)}</span></div>
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
