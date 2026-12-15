import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Clock,
  ChefHat,
  MessageSquare,
  ShoppingBag,
  ArrowRight,
  Search,
  Sparkles,
} from "lucide-react";
import { useAppState } from "../lib/app-state";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { getQueueEstimate, orders } = useAppState();
  const estimate = getQueueEstimate(20);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 text-white font-bold">
              FP
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">FilaPronta</span>
              <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700">
                MVP
              </span>
            </div>
          </div>
          <nav className="flex items-center gap-3 text-sm font-medium">
            <Link
              to="/cardapio"
              className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100"
            >
              Cardápio Digital
            </Link>
            <Link
              to="/acompanhar"
              className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100"
            >
              Acompanhar Pedido
            </Link>
            <Link
              to="/login"
              className="rounded-lg bg-slate-900 px-4 py-2 text-white hover:bg-slate-800"
            >
              Área da Empresa
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
              <Sparkles className="h-3.5 w-3.5" />
              WhatsApp + Cardápio Digital + Fila em Tempo Real
            </div>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Pedidos organizados da conversa no WhatsApp até a cozinha.
            </h1>
            <p className="mt-4 text-lg text-slate-600">
              Conecte sua pizzaria ou lanchonete a um cardápio digital rápido,
              estime o tempo de espera automaticamente e atenda clientes com IA
              e transferência humana.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/cardapio"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-orange-700"
              >
                <ShoppingBag className="h-4 w-4" />
                Abrir Cardápio Digital
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/painel"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                <ChefHat className="h-4 w-4" />
                Acessar Painel da Cozinha
              </Link>
              <Link
                to="/acompanhar"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Search className="h-4 w-4" />
                Acompanhar Pedido
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Operação ao vivo (Demo)
                </p>
                <h2 className="text-lg font-bold text-slate-900">
                  Pizzaria & Burger Demo
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Aberto agora
              </span>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-orange-600" />
                  Espera estimada
                </div>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {estimate.estimatedWaitMinutes} min
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <ChefHat className="h-3.5 w-3.5 text-orange-600" />
                  Na fila
                </div>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {estimate.activeOrdersCount} pedidos
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <MessageSquare className="h-3.5 w-3.5 text-orange-600" />
                  Total hoje
                </div>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {orders.length}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-600">
              <p className="font-semibold text-slate-800">
                Fluxo completo pronto para testar:
              </p>
              <ul className="mt-2 space-y-1.5 text-xs">
                <li>1. Faça um pedido no Cardápio Digital com adicionais.</li>
                <li>2. Veja o pedido cair instantaneamente no Painel / Cozinha.</li>
                <li>3. Avance o status e acompanhe na tela do cliente.</li>
                <li>4. Teste o atendimento WhatsApp + IA com transferência humana.</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
