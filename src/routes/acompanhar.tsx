import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Clock, Search, CheckCircle2, ChefHat, Truck } from "lucide-react";
import { useAppState } from "../lib/app-state";
import { ORDER_STATUS_LABEL, OrderStatus } from "../lib/queue";

export const Route = createFileRoute("/acompanhar")({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search.code === "string" ? search.code : "",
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
  const { code: initialCode } = Route.useSearch();
  const { orders } = useAppState();
  const [query, setQuery] = useState(initialCode || orders[0]?.code || "#101");

  const normalized = query.trim().startsWith("#")
    ? query.trim()
    : `#${query.trim()}`;

  const order = orders.find(
    (o) => o.code.toLowerCase() === normalized.toLowerCase()
  );

  const currentStepIdx = order
    ? STEPS.findIndex((s) => s.status === order.status)
    : -1;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Início
            </Link>
            <h1 className="text-lg font-bold">Acompanhar Pedido</h1>
          </div>
          <Link
            to="/cardapio"
            className="text-xs font-semibold text-orange-600 hover:underline"
          >
            Fazer novo pedido
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Código do pedido
          </label>
          <div className="mt-2 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ex: #101"
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          {!order ? (
            <div className="mt-8 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
              Nenhum pedido encontrado com o código <strong>{normalized}</strong>.
              Tente <strong>#101</strong> ou <strong>#102</strong>.
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-semibold text-slate-500">
                    Pedido {order.code} • {order.customerName}
                  </span>
                  <h2 className="text-xl font-bold text-slate-900">
                    Status: {ORDER_STATUS_LABEL[order.status]}
                  </h2>
                </div>
                <div className="inline-flex items-center gap-2 rounded-xl bg-orange-50 px-4 py-2 text-xs font-semibold text-orange-700">
                  <Clock className="h-4 w-4" />
                  Previsão: ~{order.estimatedWaitMinutes} min
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {STEPS.map((step, idx) => {
                  const done = currentStepIdx >= idx;
                  return (
                    <div key={step.status} className="text-center">
                      <div
                        className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold ${
                          done
                            ? "border-orange-600 bg-orange-600 text-white"
                            : "border-slate-200 bg-white text-slate-400"
                        }`}
                      >
                        {idx === 1 ? (
                          <ChefHat className="h-4 w-4" />
                        ) : idx === 3 ? (
                          <Truck className="h-4 w-4" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                      </div>
                      <p
                        className={`mt-1.5 text-[11px] font-medium ${
                          done ? "text-slate-900" : "text-slate-400"
                        }`}
                      >
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Itens do pedido
                </h3>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {order.items.map((item, idx) => (
                    <li key={idx} className="flex justify-between">
                      <span>
                        {item.quantity}x {item.name}
                        {item.selectedOptions.length > 0 && (
                          <span className="text-xs text-slate-500">
                            {" "}
                            ({item.selectedOptions.join(", ")})
                          </span>
                        )}
                      </span>
                      <span className="font-medium">
                        R$ {(item.unitPrice * item.quantity).toFixed(2)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                  <span>Total</span>
                  <span>R$ {order.total.toFixed(2)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
