import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock3,
  LogOut,
  MessageSquare,
  Plus,
  UtensilsCrossed,
} from "lucide-react";

import { calculateQueueEstimate, getNextOrderStatus, ORDER_STATUS_LABEL } from "../lib/queue";
import type { MenuItem, Order } from "../lib/order-types";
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

const menuImages: Record<string, string> = {
  "pizza-margherita": "/images/pizza-margherita.jpg",
  "pizza-portuguesa": "/images/pizza-portuguesa.jpg",
  "smash-burger": "/images/smash-burger.jpg",
  "frango-sanduiche": "/images/frango-sanduiche.jpg",
};

function PainelPage() {
  const orderAlert = useOrderAlert();
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [authFailure, setAuthFailure] = useState("");
  const [persistedOrders, setPersistedOrders] = useState<Order[] | null>(null);
  const [persistedMenuItems, setPersistedMenuItems] = useState<MenuItem[] | null>(null);
  const [menuCategories, setMenuCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [establishmentId, setEstablishmentId] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("");
  const [newItemCategoryId, setNewItemCategoryId] = useState("");
  const [savingMenuItem, setSavingMenuItem] = useState(false);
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

      const [categoryResult, itemResult, optionResult] = await Promise.all([
        supabase
          .from("categories")
          .select("id, name")
          .eq("establishment_id", establishmentId)
          .eq("is_active", true)
          .order("sort_order"),
        supabase
          .from("menu_items")
          .select(
            "id, category_id, name, description, price_cents, preparation_minutes, is_active, is_featured, image_url",
          )
          .eq("establishment_id", establishmentId)
          .order("sort_order"),
        supabase
          .from("item_options")
          .select("id, menu_item_id, name, price_cents")
          .eq("establishment_id", establishmentId)
          .eq("is_active", true),
      ]);
      if (categoryResult.error) throw categoryResult.error;
      if (itemResult.error) throw itemResult.error;
      if (optionResult.error) throw optionResult.error;
      if (active) {
        const categories = categoryResult.data ?? [];
        setMenuCategories(categories);
        setNewItemCategoryId((current) => current || categories[0]?.id || "");
        setPersistedMenuItems(
          (itemResult.data ?? []).map((item) => ({
            id: item.id,
            categoryId: item.category_id,
            name: item.name,
            description: item.description,
            price: item.price_cents / 100,
            prepMinutes: item.preparation_minutes,
            available: item.is_active,
            ...(item.is_featured ? { tag: "Destaque" } : {}),
            ...(item.image_url ? { imageUrl: item.image_url } : {}),
            options: (optionResult.data ?? [])
              .filter((option) => option.menu_item_id === item.id)
              .map((option) => ({
                id: option.id,
                name: option.name,
                priceDelta: option.price_cents / 100,
              })),
          })),
        );
      }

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
  const displayMenuItems = persistedMenuItems ?? [];

  const toggleMenuAvailability = async (item: MenuItem) => {
    if (!persistedMenuItems) return;
    const available = !item.available;
    const { error } = await supabase
      .from("menu_items")
      .update({ is_active: available })
      .eq("id", item.id)
      .eq("establishment_id", establishmentId);
    if (error) {
      setOperationError("Não foi possível atualizar a disponibilidade do produto.");
      return;
    }
    setPersistedMenuItems(
      (current) =>
        current?.map((entry) => (entry.id === item.id ? { ...entry, available } : entry)) ??
        current,
    );
  };

  const addMenuItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!establishmentId || !newItemCategoryId) return;
    setSavingMenuItem(true);
    setOperationError("");
    const { data, error } = await supabase
      .from("menu_items")
      .insert({
        establishment_id: establishmentId,
        category_id: newItemCategoryId,
        name: newItemName.trim(),
        price_cents: Math.round(Number(newItemPrice) * 100),
        preparation_minutes: 20,
        sort_order: displayMenuItems.length,
      })
      .select("id, category_id, name, description, price_cents, preparation_minutes, is_active")
      .single();
    setSavingMenuItem(false);
    if (error || !data) {
      setOperationError("Não foi possível salvar o produto. Confira os dados e tente novamente.");
      return;
    }
    setPersistedMenuItems((current) => [
      ...(current ?? []),
      {
        id: data.id,
        categoryId: data.category_id,
        name: data.name,
        description: data.description,
        price: data.price_cents / 100,
        prepMinutes: data.preparation_minutes,
        available: data.is_active,
      },
    ]);
    setNewItemName("");
    setNewItemPrice("");
  };

  const [tab, setTab] = useState<
    "cozinha" | "cardapio" | "whatsapp" | "caixa" | "pagamentos" | "mesas"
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

          {tab === "cardapio" && (
            <section className="fp-card overflow-hidden">
              <div className="flex flex-col gap-2 border-b border-luxury-border-subtle p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
                <div>
                  <p className="fp-kicker">Disponibilidade</p>
                  <h3 className="mt-1 text-xl font-extrabold">O que está no cardápio</h3>
                  <p className="mt-1 text-xs text-luxury-text-body">
                    Pause um item quando a cozinha precisar de mais tempo.
                  </p>
                </div>
                <span className="rounded-md bg-luxury-success-layer px-3 py-1.5 text-[10px] font-extrabold text-luxury-success-strong">
                  Atualização imediata
                </span>
              </div>
              {persistedMenuItems && (
                <form
                  onSubmit={(event) => void addMenuItem(event)}
                  className="grid gap-3 border-b border-luxury-border-subtle p-4 sm:grid-cols-[minmax(0,1fr)_180px_150px_auto] sm:items-end sm:p-6"
                >
                  <label className="text-[11px] font-extrabold">
                    Novo produto
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      value={newItemName}
                      onChange={(event) => setNewItemName(event.target.value)}
                      className="fp-input mt-2"
                      placeholder="Ex.: Pizza Margherita"
                    />
                  </label>
                  <label className="text-[11px] font-extrabold">
                    Categoria
                    <select
                      required
                      value={newItemCategoryId}
                      onChange={(event) => setNewItemCategoryId(event.target.value)}
                      className="fp-input mt-2"
                    >
                      {menuCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] font-extrabold">
                    Preço (R$)
                    <input
                      required
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={newItemPrice}
                      onChange={(event) => setNewItemPrice(event.target.value)}
                      className="fp-input mt-2"
                      placeholder="49,90"
                    />
                  </label>
                  <button
                    disabled={savingMenuItem || !menuCategories.length}
                    className="fp-button-primary !justify-center !px-4 disabled:opacity-60"
                    type="submit"
                  >
                    <Plus className="h-4 w-4" />
                    {savingMenuItem ? "Salvando" : "Adicionar"}
                  </button>
                </form>
              )}
              {operationError && tab === "cardapio" && (
                <p
                  role="alert"
                  className="border-b border-luxury-border-subtle bg-luxury-error-layer px-5 py-3 text-xs font-semibold text-luxury-support-error"
                >
                  {operationError}
                </p>
              )}
              <div className="divide-y divide-luxury-border-subtle">
                {displayMenuItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 p-4 sm:px-6">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md bg-luxury-surface-base">
                      {menuImages[item.id] ? (
                        <img
                          src={menuImages[item.id]}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full place-items-center text-luxury-text-tertiary">
                          <UtensilsCrossed className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold">{item.name}</p>
                      <p className="mt-1 text-[10px] text-luxury-text-body">
                        R$ {item.price.toFixed(2)} · preparo ~{item.prepMinutes} min
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleMenuAvailability(item)}
                      className={`rounded-md px-3 py-2 text-[10px] font-extrabold transition ${item.available ? "bg-luxury-success-layer text-luxury-success-strong hover:bg-luxury-accent-border" : "bg-luxury-surface-base text-luxury-text-body hover:bg-luxury-border-subtle"}`}
                    >
                      {item.available ? "Disponível" : "Pausado"}
                    </button>
                  </div>
                ))}
                {persistedMenuItems && displayMenuItems.length === 0 && (
                  <p className="p-8 text-center text-sm text-luxury-text-body">
                    Adicione o primeiro produto para publicar o cardápio.
                  </p>
                )}
              </div>
            </section>
          )}

          {tab === "whatsapp" && <ConversationInbox establishmentId={establishmentId} />}
          {tab === "caixa" && <CashSummary establishmentId={establishmentId} />}
          {tab === "pagamentos" && <PaymentSettings establishmentId={establishmentId} />}
          {tab === "mesas" && <TableQrGenerator storeSlug={storeSlug} />}
        </div>
      </main>
    </div>
  );
}
