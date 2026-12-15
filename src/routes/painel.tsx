import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChefHat,
  Clock,
  LogOut,
  MessageSquare,
  Send,
  UtensilsCrossed,
  UserCheck,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { useAppState } from "../lib/app-state";
import { getNextOrderStatus, ORDER_STATUS_LABEL } from "../lib/queue";
import { supabase } from "../integrations/supabase/client";

export const Route = createFileRoute("/painel")({
  component: PainelPage,
});

function PainelPage() {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        navigate({ to: "/login" });
      } else {
        setAuthChecked(true);
      }
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  const {
    orders,
    menuItems,
    conversations,
    advanceOrderStatus,
    toggleMenuItemAvailability,
    sendHumanMessage,
    transferToHuman,
    resolveConversation,
    getQueueEstimate,
  } = useAppState();

  const [tab, setTab] = useState<"cozinha" | "cardapio" | "whatsapp">("cozinha");
  const [selectedConvId, setSelectedConvId] = useState<string>(
    conversations[0]?.id ?? ""
  );
  const [replyText, setReplyText] = useState("");

  const estimate = getQueueEstimate(20);
  const selectedConv =
    conversations.find((c) => c.id === selectedConvId) ?? conversations[0];

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !replyText.trim()) return;
    sendHumanMessage(selectedConv.id, replyText);
    setReplyText("");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Início
            </Link>
            <div>
              <h1 className="text-lg font-bold">Painel Operacional</h1>
              <p className="text-xs text-slate-500">
                Fila: {estimate.activeOrdersCount} ativos • Carga{" "}
                <span className="font-semibold uppercase">
                  {estimate.kitchenLoad}
                </span>
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("cozinha")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                tab === "cozinha"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <ChefHat className="h-3.5 w-3.5" />
              Cozinha & Fila
            </button>
            <button
              type="button"
              onClick={() => setTab("cardapio")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                tab === "cardapio"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              Cardápio
            </button>
            <button
              type="button"
              onClick={() => setTab("whatsapp")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                tab === "whatsapp"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              WhatsApp + IA
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              title="Sair"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {tab === "cozinha" && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {orders.map((order) => {
              const nextStatus = getNextOrderStatus(order.status);
              return (
                <div
                  key={order.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">
                        {order.code} • {order.customerName}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {order.source === "whatsapp" ? "WhatsApp" : "Cardápio"}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                      <span className="rounded-md bg-orange-50 px-2 py-0.5 font-semibold text-orange-700">
                        {ORDER_STATUS_LABEL[order.status]}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> ~{order.estimatedWaitMinutes}{" "}
                        min
                      </span>
                    </div>

                    <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                      {order.items.map((item, idx) => (
                        <li key={idx}>
                          <strong>{item.quantity}x</strong> {item.name}
                          {item.selectedOptions.length > 0 && (
                            <span className="text-slate-500">
                              {" "}
                              ({item.selectedOptions.join(", ")})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="text-sm font-bold text-slate-900">
                      R$ {order.total.toFixed(2)}
                    </span>
                    {nextStatus ? (
                      <button
                        type="button"
                        onClick={() => advanceOrderStatus(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                      >
                        Avançar: {ORDER_STATUS_LABEL[nextStatus]}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <CheckCircle2 className="h-4 w-4" />
                        Finalizado
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "cardapio" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold">Gerenciar Disponibilidade</h2>
            <p className="mt-1 text-xs text-slate-500">
              Pause ou ative itens em tempo real no cardápio digital.
            </p>
            <div className="mt-4 divide-y divide-slate-100">
              {menuItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      R$ {item.price.toFixed(2)} • Preparo ~{item.prepMinutes} min
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleMenuItemAvailability(item.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      item.available
                        ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    {item.available ? "Disponível" : "Pausado"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "whatsapp" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-bold">Conversas</h2>
              <div className="mt-3 space-y-2">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                      selectedConv?.id === conv.id
                        ? "border-orange-500 bg-orange-50"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>{conv.customerName}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] text-slate-600 border border-slate-200">
                        {conv.status === "ia_ativa"
                          ? "IA ativa"
                          : conv.status === "aguardando_humano"
                            ? "Humano"
                            : "Encerrada"}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-500">{conv.customerPhone}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm min-h-[420px]">
              {selectedConv ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        {selectedConv.customerName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {selectedConv.customerPhone}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {selectedConv.status === "ia_ativa" && (
                        <button
                          type="button"
                          onClick={() => transferToHuman(selectedConv.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Assumir atendimento
                        </button>
                      )}
                      {selectedConv.status !== "encerrada" && (
                        <button
                          type="button"
                          onClick={() => resolveConversation(selectedConv.id)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          Encerrar
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="my-4 flex-1 space-y-3 overflow-y-auto">
                    {selectedConv.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${
                          msg.sender === "cliente"
                            ? "justify-start"
                            : "justify-end"
                        }`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs ${
                            msg.sender === "cliente"
                              ? "bg-slate-100 text-slate-800"
                              : msg.sender === "ia"
                                ? "bg-indigo-50 text-indigo-900 border border-indigo-100"
                                : "bg-orange-600 text-white"
                          }`}
                        >
                          <p className="mb-1 text-[10px] font-semibold uppercase opacity-70">
                            {msg.sender === "cliente"
                              ? "Cliente"
                              : msg.sender === "ia"
                                ? "Agente IA"
                                : "Atendente"}{" "}
                            • {msg.timestamp}
                          </p>
                          <p>{msg.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSendReply} className="flex gap-2 border-t border-slate-100 pt-3">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Responder cliente como atendente..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Enviar
                    </button>
                  </form>
                </>
              ) : (
                <p className="text-center text-xs text-slate-500">
                  Selecione uma conversa.
                </p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
