import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock3,
  LogOut,
  MessageSquare,
  UtensilsCrossed,
} from "lucide-react";

import { calculateQueueEstimate, getNextOrderStatus, ORDER_STATUS_LABEL } from "../lib/queue";
import type { Order } from "../lib/order-types";
import { supabase } from "../integrations/supabase/client";
import type { Database } from "../integrations/supabase/types";
import { ConversationInbox } from "../components/conversation-inbox";
import { ThemeToggle } from "../components/theme-toggle";
import { authErrorMessage } from "../lib/auth-errors";
import { OrderAlert, useOrderAlert } from "../components/order-alert";
import { paymentLabelFor, paymentLabels, type PaymentMethod } from "../lib/payment-methods";
import { CashSummary } from "../components/cash-summary";
import { PaymentSettings } from "../components/payment-settings";
import { TableQrGenerator } from "../components/table-qr-generator";
import { tableNumberFromOrder } from "../lib/table-orders";
import { MenuEditor } from "../components/menu-editor";
import { StoreSettings } from "../components/store-settings";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [
      { title: "Painel de operação — FilaPronta" },
      {
        name: "description",
        content: "Gerencie pedidos, cozinha, mesas e pagamentos da sua loja.",
      },
      { property: "og:title", content: "Painel de operação — FilaPronta" },
      { property: "og:description", content: "Pedidos e fila unificados para a sua equipe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PainelPage,
});

function deliveryFromRow(row: unknown) {
  const { delivery_zone_name: zone, delivery_fee_cents: fee } = row as {
    delivery_zone_name?: string | null;
    delivery_fee_cents?: number | null;
  };
  return zone ? { deliveryZone: zone, deliveryFee: fee == null ? null : fee / 100 } : {};
}

function PainelPage() {
  const orderAlert = useOrderAlert();
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [authFailure, setAuthFailure] = useState("");
  const [persistedOrders, setPersistedOrders] = useState<Order[] | null>(null);
  const [establishmentId, setEstablishmentId] = useState("");
  const [persistedDbStatuses, setPersistedDbStatuses] = useState<Record<string, string>>({});
  const [storeName, setStoreName] = useState("Minha loja");
  const [storeSlug, setStoreSlug] = useState("");
  const [operationError, setOperationError] = useState("");

  useEffect(() => {
    let active = true;
    void supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthFailure(authErrorMessage(error));
        } else if (!data.user) {
          void navigate({ to: "/login" });
        } else {
          setAuthChecked(true);
        }
      })
      .catch((cause: unknown) => {
        if (active) setAuthFailure(authErrorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  useEffect(() => {
    if (!authChecked) return;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    const load = async () => {
      if (!active) return;
      if (active) {
        setPersistedOrders([]);
      }
      const { data: userResult } = await supabase.auth.getUser();
      const userId = userResult.user?.id;
      if (!userId) return;
      const { data: memberships, error: membershipError } = await supabase
        .from("establishment_members")
        .select("establishment_id")
        .eq("user_id", userId)
        .limit(1);
      if (membershipError) throw membershipError;
      const establishmentId = memberships?.[0]?.establishment_id;
      if (!establishmentId) {
        if (active) setPersistedOrders([]);
        await navigate({ to: "/configurar-loja" });
        return;
      }
      if (active) setEstablishmentId(establishmentId);
      const { data: establishment } = await supabase
        .from("establishments")
        .select("name, slug")
        .eq("id", establishmentId)
        .maybeSingle();
      if (active && establishment?.name) setStoreName(establishment.name);
      if (active && establishment?.slug) setStoreSlug(establishment.slug);

      const { data, error: ordersError } = await supabase
        .from("orders")
        .select(
          "*, customers(name, phone), order_items(name_snapshot, quantity, unit_price_cents, options, notes)",
        )
        .eq("establishment_id", establishmentId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (ordersError) throw ordersError;
      const one = <T,>(value: T | T[] | null): T | null =>
        Array.isArray(value) ? (value[0] ?? null) : value;
      const statuses: Record<string, Order["status"]> = {
        received: "recebido",
        confirmed: "recebido",
        preparing: "em_preparo",
        ready: "pronto",
        out_for_delivery: "saiu_entrega",
        completed: "entregue",
        cancelled: "cancelado",
      };
      const normalized = (data ?? []).map((row) => {
        const customer = one(row.customers);
        const tableNumber = tableNumberFromOrder(row);
        return {
          id: row.id,
          code: row.code,
          customerName: customer?.name ?? "Cliente",
          customerPhone: customer?.phone ?? "",
          deliveryType: tableNumber
            ? ("mesa" as const)
            : row.fulfillment === "delivery"
              ? ("entrega" as const)
              : ("retirada" as const),
          tableNumber,
          ...deliveryFromRow(row),
          ...(row.delivery_address !== null ? { address: row.delivery_address } : {}),
          status: statuses[row.status] ?? ("recebido" as const),
          paymentMethod: row.payment_method,
          paymentStatus: row.payment_status,
          changeForCents: row.change_for_cents,
          notes: row.notes,
          items: (row.order_items ?? []).map((item) => ({
            menuItemId: item.name_snapshot,
            name: item.name_snapshot,
            quantity: item.quantity,
            unitPrice: item.unit_price_cents / 100,
            ...(item.notes ? { notes: item.notes } : {}),
            selectedOptions: Array.isArray(item.options)
              ? item.options
                  .map((option) =>
                    typeof option === "object" && option && "name" in option
                      ? String(option["name"])
                      : "",
                  )
                  .filter(Boolean)
              : [],
          })),
          total: row.total_cents / 100,
          prepMinutes: row.preparation_minutes,
          estimatedWaitMinutes: row.estimated_wait_max,
          createdAt: row.created_at,
          source: row.channel === "whatsapp" ? ("whatsapp" as const) : ("cardapio" as const),
        } satisfies Order;
      });
      if (active) {
        setPersistedOrders(normalized);
        setPersistedDbStatuses(Object.fromEntries((data ?? []).map((row) => [row.id, row.status])));
      }

      if (channel) void supabase.removeChannel(channel);
      channel = supabase
        .channel(`orders:${establishmentId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "orders",
            filter: `establishment_id=eq.${establishmentId}`,
          },
          (event) => {
            if (event.eventType === "INSERT") orderAlert.notify();
            void load();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "messages",
            filter: `establishment_id=eq.${establishmentId}`,
          },
          () => {
            void load();
          },
        )
        .subscribe();
    };
    void load().catch((error: unknown) => {
      if (active) {
        console.error("Painel: falha ao carregar dados da loja", error);
        setOperationError("Não foi possível carregar os dados da loja. Tente atualizar a página.");
      }
    });
    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [authChecked, navigate, orderAlert.notify]);

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      await navigate({ to: "/login" });
    } catch (cause) {
      console.error("Painel: falha ao encerrar sessão", cause);
      setOperationError("Não foi possível encerrar a sessão. Tente novamente.");
    }
  };

  const displayOrders = persistedOrders ?? [];
  const [tab, setTab] = useState<
    "cozinha" | "cardapio" | "entrega" | "whatsapp" | "caixa" | "pagamentos" | "mesas"
  >("cozinha");
  const [pendingMethodByOrder, setPendingMethodByOrder] = useState<Record<string, PaymentMethod>>(
    {},
  );
  const markPayment = async (order: Order, paid: boolean, chosenMethod?: PaymentMethod) => {
    const methodToSend = chosenMethod ?? order.paymentMethod ?? null;
    const isPix = methodToSend === "pix_on_delivery" || methodToSend === "pix_prepaid";
    const confirmMsg = paid
      ? isPix
        ? "Conferi no app do banco?"
        : "Recebeu o pagamento?"
      : "Desfazer a marcação de pagamento?";
    if (!window.confirm(confirmMsg)) return;
    const client = supabase as unknown as {
      rpc: (name: string, args: object) => Promise<{ error: unknown }>;
    };
    const { error } = await client.rpc("mark_order_paid", {
      p_order_id: order.id,
      p_paid: paid,
      p_method: methodToSend,
      p_note: null,
    });
    if (error) {
      setOperationError("Não foi possível atualizar o pagamento.");
      return;
    }
    setOperationError("");
    setPersistedOrders(
      (current) =>
        current?.map((entry) =>
          entry.id === order.id
            ? {
                ...entry,
                paymentMethod: methodToSend,
                paymentStatus: paid ? "paid" : "pending",
              }
            : entry,
        ) ?? current,
    );
  };
  const estimate = calculateQueueEstimate(
    displayOrders.map((order) => ({
      id: order.id,
      status: order.status,
      prepMinutes: order.prepMinutes,
      createdAt: order.createdAt,
    })),
    20,
    2,
  );

  if (authFailure) {
    return (
      <div className="fp-page grid min-h-screen place-items-center px-4">
        <section className="fp-card max-w-md p-6 text-center">
          <p role="alert" className="text-sm font-semibold text-luxury-support-error">
            {authFailure}
          </p>
          <Link to="/login" className="fp-button-primary mt-5 justify-center">
            Voltar para o login
          </Link>
        </section>
      </div>
    );
  }
  if (!authChecked) {
    return (
      <div className="fp-page grid min-h-screen place-items-center text-sm font-bold text-luxury-text-body">
        Carregando operação...
      </div>
    );
  }

  const tabs = [
    { id: "mesas" as const, label: "Mesas & QR Codes", icon: UtensilsCrossed },
    { id: "pagamentos" as const, label: "Pagamentos", icon: CheckCircle2 },
    { id: "caixa" as const, label: "Caixa", icon: CheckCircle2 },
    { id: "cozinha" as const, label: "Cozinha & fila", icon: ChefHat },
    { id: "cardapio" as const, label: "Cardápio", icon: UtensilsCrossed },
    { id: "entrega" as const, label: "Entrega & horários", icon: Clock3 },
    { id: "whatsapp" as const, label: "Conversas", icon: MessageSquare },
  ];

  return (
    <div className="fp-page">
      <header className="fp-topbar">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/" className="fp-brand-mark" aria-label="Voltar ao início">
              FP
            </Link>
            <div>
              <h1 className="fp-brand-name leading-none">FilaPronta</h1>
              <p className="mt-1 text-[9px] font-extrabold uppercase tracking-[0.18em] text-luxury-text-body">
                painel da operação
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle compact />
            <span className="hidden items-center gap-2 rounded-md bg-luxury-success-layer px-3 py-2 text-[10px] font-extrabold text-luxury-success-strong sm:flex">
              <span className="h-2 w-2 rounded-md bg-luxury-support-success" /> Cozinha ativa
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="fp-button-secondary !gap-2 !px-3 !py-2.5 text-[11px]"
              title="Sair"
              aria-label="Sair da operação"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-12 pt-7 sm:px-6 sm:pt-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="fp-kicker">{storeName}</p>
            <h2 className="mt-2 text-3xl font-black tracking-[-0.06em] sm:text-4xl">
              Painel de operação
            </h2>
            <p className="mt-2 text-sm text-luxury-text-body">
              Acompanhe a fila e mantenha o atendimento em movimento.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {storeSlug && (
              <Link
                to="/loja/$slug"
                params={{ slug: storeSlug }}
                className="fp-button-primary !px-4 !py-2.5 text-[11px]"
              >
                Abrir cardápio público <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs font-extrabold text-luxury-text-body hover:text-luxury-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Início
            </Link>
          </div>
        </div>

        <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="fp-stat flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-md bg-luxury-accent-subtle text-luxury-accent">
              <Clock3 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-luxury-text-body">
                Espera estimada
              </p>
              <p className="mt-0.5 text-xl font-black">
                {estimate.estimatedWaitMinutes}{" "}
                <span className="text-xs font-bold text-luxury-text-body">min</span>
              </p>
            </div>
          </div>
          <div className="fp-stat flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-md bg-luxury-surface-base text-luxury-text-body">
              <ChefHat className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-luxury-text-body">
                Pedidos na fila
              </p>
              <p className="mt-0.5 text-xl font-black">
                {estimate.activeOrdersCount}{" "}
                <span className="text-xs font-bold text-luxury-text-body">ativos</span>
              </p>
            </div>
          </div>
          <div className="fp-stat col-span-2 flex items-center gap-3 sm:col-span-1">
            <span className="flex h-11 w-11 items-center justify-center rounded-md bg-luxury-success-layer text-luxury-success-strong">
              <MessageSquare className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-luxury-text-body">
                Carga da cozinha
              </p>
              <p className="mt-0.5 text-xl font-black capitalize">{estimate.kitchenLoad}</p>
            </div>
          </div>
        </section>

        <nav
          className="mt-7 flex gap-2 overflow-x-auto rounded-md border border-luxury-border-subtle bg-luxury-border-subtle p-1.5"
          aria-label="Seções do painel"
        >
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-pressed={tab === id}
              className={`inline-flex shrink-0 items-center gap-2 rounded-md px-4 py-2.5 text-xs font-extrabold transition ${tab === id ? "border border-luxury-accent bg-luxury-surface-card text-luxury-accent" : "text-luxury-text-body hover:bg-luxury-surface-card"}`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </nav>

        <div className="mt-5">
          {tab === "cozinha" && (
            <section>
              <OrderAlert alert={orderAlert} />
              {operationError && (
                <div className="mb-4 rounded-md bg-luxury-error-layer p-4 text-sm font-semibold text-luxury-support-error">
                  Erro ao sincronizar pedidos: {operationError}
                </div>
              )}
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <p className="fp-kicker">Produção</p>
                  <h3 className="mt-1 text-xl font-extrabold">Pedidos em andamento</h3>
                </div>
                <span className="rounded-md bg-luxury-success-layer px-3 py-1.5 text-[10px] font-extrabold text-luxury-success-strong">
                  {displayOrders.length} no painel
                </span>
              </div>
              {displayOrders.length === 0 ? (
                <div className="fp-card p-10 text-center text-sm font-semibold text-luxury-text-body">
                  Ainda não há pedidos na fila.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {displayOrders.map((order) => {
                    const nextStatus = getNextOrderStatus(order.status);
                    return (
                      <article key={order.id} className="fp-card flex flex-col p-5 transition  ">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-luxury-text-body">
                              Pedido {order.code}
                            </p>
                            <h4 className="mt-1 text-base font-extrabold">{order.customerName}</h4>
                          </div>
                          <span className="rounded-md bg-luxury-surface-base px-2.5 py-1 text-[9px] font-extrabold text-luxury-text-body">
                            {order.source === "whatsapp" ? "WhatsApp" : "Cardápio"}
                          </span>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          {order.tableNumber && (
                            <span className="rounded-md bg-luxury-success-layer px-3 py-1 text-xs font-bold text-luxury-success-strong">
                              Mesa {order.tableNumber} · No local
                            </span>
                          )}
                          <span className="rounded-md bg-luxury-accent-subtle px-2.5 py-1 text-[10px] font-extrabold text-luxury-accent">
                            {ORDER_STATUS_LABEL[order.status]}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-luxury-text-body">
                            <Clock3 className="h-3 w-3" /> ~{order.estimatedWaitMinutes} min
                          </span>
                        </div>
                        <ul className="mt-4 flex-1 space-y-2 border-t border-luxury-border-subtle pt-4 text-xs text-luxury-text-primary">
                          {order.items.map((item, idx) => (
                            <li key={idx}>
                              <strong>{item.quantity}×</strong> {item.name}
                              {item.notes && (
                                <p className="font-bold text-luxury-support-warning">
                                  Obs. {item.notes}
                                </p>
                              )}
                              {item.selectedOptions.length > 0 && (
                                <span className="text-luxury-text-body">
                                  {" "}
                                  ({item.selectedOptions.join(", ")})
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                        <div className="mt-3 space-y-1 text-xs">
                          {order.deliveryType === "entrega" && order.address && (
                            <p className="font-bold">Endereço: {order.address}</p>
                          )}
                          {order.deliveryZone && (
                            <p>
                              Bairro: {order.deliveryZone} · Taxa:{" "}
                              {order.deliveryFee == null
                                ? "a combinar"
                                : `R$ ${order.deliveryFee.toFixed(2)}`}
                            </p>
                          )}
                          <p>Pagamento: {paymentLabelFor(order.paymentMethod)}</p>
                          {order.changeForCents != null && (
                            <p>Troco para R$ {(order.changeForCents / 100).toFixed(2)}</p>
                          )}
                          {order.notes && (
                            <p className="font-bold text-luxury-support-warning">
                              Observação: {order.notes}
                            </p>
                          )}
                          {order.paymentMethod === "pix_prepaid" &&
                            order.paymentStatus === "pending" && (
                              <p className="font-bold text-luxury-support-warning">
                                Aguardando pagamento · confirme o Pix antes de avançar.
                              </p>
                            )}
                          {!order.paymentMethod && order.paymentStatus === "pending" && (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <select
                                className="fp-input w-auto py-1 text-xs"
                                aria-label="Forma de pagamento recebida"
                                value={pendingMethodByOrder[order.id] ?? "cash"}
                                onChange={(event) =>
                                  setPendingMethodByOrder((current) => ({
                                    ...current,
                                    [order.id]: event.target.value as PaymentMethod,
                                  }))
                                }
                              >
                                <option value="cash">{paymentLabels.cash}</option>
                                <option value="card_on_delivery">
                                  {paymentLabels.card_on_delivery}
                                </option>
                                <option value="pix_on_delivery">
                                  {paymentLabels.pix_on_delivery}
                                </option>
                              </select>
                              <button
                                type="button"
                                className="fp-button-secondary"
                                onClick={() =>
                                  void markPayment(
                                    order,
                                    true,
                                    pendingMethodByOrder[order.id] ?? "cash",
                                  )
                                }
                              >
                                Marcar como pago
                              </button>
                            </div>
                          )}
                          {order.paymentMethod && (
                            <button
                              type="button"
                              className="fp-button-secondary mt-2"
                              onClick={() =>
                                void markPayment(order, order.paymentStatus !== "paid")
                              }
                            >
                              {order.paymentStatus === "paid" ? "Desfazer" : "Marcar como pago"}
                            </button>
                          )}
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-luxury-border-subtle pt-4">
                          <span className="text-sm font-black">R$ {order.total.toFixed(2)}</span>
                          {nextStatus ? (
                            <button
                              type="button"
                              disabled={
                                order.paymentMethod === "pix_prepaid" &&
                                order.paymentStatus === "pending"
                              }
                              onClick={async () => {
                                if (!persistedOrders) return;
                                const currentDbStatus = persistedDbStatuses[order.id];
                                const nextDbStatus: Record<
                                  string,
                                  Database["public"]["Enums"]["order_status"]
                                > = {
                                  received: "confirmed",
                                  confirmed: "preparing",
                                  preparing: "ready",
                                  ready:
                                    order.deliveryType === "entrega"
                                      ? "out_for_delivery"
                                      : "completed",
                                  out_for_delivery: "completed",
                                };
                                const statusToSet = currentDbStatus
                                  ? nextDbStatus[currentDbStatus]
                                  : undefined;
                                if (!statusToSet) return;
                                const { error } = await supabase.rpc("change_order_status", {
                                  _order_id: order.id,
                                  _new_status: statusToSet,
                                  _note: "Atualizado pela operação",
                                });
                                if (error)
                                  setOperationError(
                                    "Não foi possível atualizar o pedido. Tente novamente.",
                                  );
                              }}
                              className="fp-button-primary !gap-1.5 !px-3 !py-2.5 !text-[10px]"
                            >
                              Avançar etapa <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-luxury-success-strong">
                              <CheckCircle2 className="h-4 w-4" /> Finalizado
                            </span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {tab === "cardapio" && <MenuEditor establishmentId={establishmentId} />}
          {tab === "entrega" && <StoreSettings establishmentId={establishmentId} />}
          {tab === "whatsapp" && <ConversationInbox establishmentId={establishmentId} />}
          {tab === "caixa" && <CashSummary establishmentId={establishmentId} />}
          {tab === "pagamentos" && <PaymentSettings establishmentId={establishmentId} />}
          {tab === "mesas" && <TableQrGenerator storeSlug={storeSlug} />}
        </div>
      </main>
    </div>
  );
}
