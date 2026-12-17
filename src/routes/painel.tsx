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
  Send,
  UtensilsCrossed,
  UserCheck,
} from "lucide-react";
import { useAppState } from "../lib/app-state";
import { getNextOrderStatus, ORDER_STATUS_LABEL } from "../lib/queue";
import type { Conversation, MenuItem, Order } from "../lib/demo-store";
import { supabase } from "../integrations/supabase/client";
import type { Database } from "../integrations/supabase/types";
import { ThemeToggle } from "../components/theme-toggle";
import { authErrorMessage } from "../lib/auth-errors";

export const Route = createFileRoute("/painel")({
  component: PainelPage,
});

const menuImages: Record<string, string> = {
  "pizza-margherita": "/images/pizza-margherita.jpg",
  "pizza-portuguesa": "/images/pizza-portuguesa.jpg",
  "smash-burger": "/images/smash-burger.jpg",
  "frango-sanduiche": "/images/frango-sanduiche.jpg",
};

function PainelPage() {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [authFailure, setAuthFailure] = useState("");
  const [persistedOrders, setPersistedOrders] = useState<Order[] | null>(null);
  const [persistedConversations, setPersistedConversations] = useState<Conversation[] | null>(null);
  const [persistedMenuItems, setPersistedMenuItems] = useState<MenuItem[] | null>(null);
  const [menuCategories, setMenuCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [establishmentId, setEstablishmentId] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("");
  const [newItemCategoryId, setNewItemCategoryId] = useState("");
  const [savingMenuItem, setSavingMenuItem] = useState(false);
  const [persistedDbStatuses, setPersistedDbStatuses] = useState<Record<string, string>>({});
  const [storeName, setStoreName] = useState("Pizzaria & Burger");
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
        setPersistedConversations([]);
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
          "id, code, channel, fulfillment, status, total_cents, preparation_minutes, estimated_wait_max, created_at, delivery_address, customers(name, phone), order_items(name_snapshot, quantity, unit_price_cents, options)",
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
        return {
          id: row.id,
          code: row.code,
          customerName: customer?.name ?? "Cliente",
          customerPhone: customer?.phone ?? "",
          deliveryType:
            row.fulfillment === "delivery" ? ("entrega" as const) : ("retirada" as const),
          ...(row.delivery_address !== null ? { address: row.delivery_address } : {}),
          status: statuses[row.status] ?? ("recebido" as const),
          items: (row.order_items ?? []).map((item) => ({
            menuItemId: item.name_snapshot,
            name: item.name_snapshot,
            quantity: item.quantity,
            unitPrice: item.unit_price_cents / 100,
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

      const { data: conversationRows, error: conversationsError } = await supabase
        .from("conversations")
        .select(
          "id, mode, whatsapp_contact, customers(name, phone), messages(id, body, direction, message_type, created_at)",
        )
        .eq("establishment_id", establishmentId)
        .order("last_message_at", { ascending: false })
        .limit(100);
      if (conversationsError) throw conversationsError;
      const persistentChat = (conversationRows ?? []).map((row) => {
        const customer = Array.isArray(row.customers) ? row.customers[0] : row.customers;
        return {
          id: row.id,
          customerName: customer?.name ?? "Cliente",
          customerPhone: customer?.phone ?? row.whatsapp_contact,
          status:
            row.mode === "closed"
              ? ("encerrada" as const)
              : row.mode === "human"
                ? ("aguardando_humano" as const)
                : ("aberta" as const),
          messages: (row.messages ?? [])
            .map((message) => ({
              id: message.id,
              sender:
                message.direction === "inbound"
                  ? ("cliente" as const)
                  : message.message_type === "assistant" ||
                      message.message_type === "order_confirmation"
                    ? ("ia" as const)
                    : ("atendente" as const),
              text: message.body,
              timestamp: new Date(message.created_at).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              }),
            }))
            .sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
        } satisfies Conversation;
      });
      if (active) setPersistedConversations(persistentChat);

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
          () => {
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
  }, [authChecked, navigate]);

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
  const displayOrders = persistedOrders ?? orders;
  const displayConversations = persistedConversations ?? conversations;
  const displayMenuItems = persistedMenuItems ?? menuItems;

  const toggleMenuAvailability = async (item: MenuItem) => {
    if (!persistedMenuItems) {
      toggleMenuItemAvailability(item.id);
      return;
    }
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

  const [tab, setTab] = useState<"cozinha" | "cardapio" | "whatsapp">("cozinha");
  const [selectedConvId, setSelectedConvId] = useState(conversations[0]?.id ?? "");
  const [mobileConversationOpen, setMobileConversationOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const estimate = getQueueEstimate(20);
  const selectedConv =
    displayConversations.find((c) => c.id === selectedConvId) ?? displayConversations[0];

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !replyText.trim()) return;
    if (persistedConversations) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const response = await fetch("/api/whatsapp/reply", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(sessionData.session?.access_token
              ? { Authorization: `Bearer ${sessionData.session.access_token}` }
              : {}),
          },
          body: JSON.stringify({ conversationId: selectedConv.id, text: replyText.trim() }),
        });
        const result = await response.json();
        if (!response.ok) {
          setOperationError(
            response.status === 401
              ? "Sua sessão expirou. Entre novamente para continuar."
              : response.status === 403
                ? "Sua conta não tem permissão para responder nesta loja."
                : "Não foi possível enviar a mensagem. Verifique a conexão do WhatsApp e tente novamente.",
          );
        } else {
          setOperationError("");
          setReplyText("");
        }
        return;
      } catch (cause) {
        console.error("Painel: falha ao enviar resposta", cause);
        setOperationError(
          "Não foi possível enviar a mensagem. Verifique a conexão e tente novamente.",
        );
        return;
      }
    }
    sendHumanMessage(selectedConv.id, replyText);
    setReplyText("");
  };

  const setConversationMode = async (conversationId: string, mode: "human" | "closed") => {
    if (!persistedConversations) {
      if (mode === "human") transferToHuman(conversationId);
      else resolveConversation(conversationId);
      return;
    }
    const { error } = await supabase
      .from("conversations")
      .update({ mode, last_message_at: new Date().toISOString() })
      .eq("id", conversationId);
    if (error) setOperationError("Não foi possível atualizar o status da conversa.");
    else
      setPersistedConversations(
        (current) =>
          current?.map((conversation) =>
            conversation.id === conversationId
              ? { ...conversation, status: mode === "human" ? "aguardando_humano" : "encerrada" }
              : conversation,
          ) ?? current,
      );
  };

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
    { id: "cozinha" as const, label: "Cozinha & fila", icon: ChefHat },
    { id: "cardapio" as const, label: "Cardápio", icon: UtensilsCrossed },
    { id: "whatsapp" as const, label: "WhatsApp + IA", icon: MessageSquare },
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
                              {item.selectedOptions.length > 0 && (
                                <span className="text-luxury-text-body">
                                  {" "}
                                  ({item.selectedOptions.join(", ")})
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 flex items-center justify-between border-t border-luxury-border-subtle pt-4">
                          <span className="text-sm font-black">R$ {order.total.toFixed(2)}</span>
                          {nextStatus ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!persistedOrders) {
                                  advanceOrderStatus(order.id);
                                  return;
                                }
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

          {tab === "whatsapp" && (
            <section className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
              <div
                className={`fp-card p-4 sm:p-5 ${mobileConversationOpen ? "hidden lg:block" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="fp-kicker">Atendimento</p>
                    <h3 className="mt-1 text-base font-extrabold">Conversas</h3>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-luxury-success-layer text-luxury-success-strong">
                    <MessageSquare className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 space-y-2">
                  {displayConversations.map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        setSelectedConvId(conv.id);
                        setMobileConversationOpen(true);
                      }}
                      aria-pressed={selectedConv?.id === conv.id}
                      className={`w-full rounded-md border p-3 text-left transition ${selectedConv?.id === conv.id ? "border-luxury-accent/40 bg-luxury-accent-subtle/60" : "border-luxury-border-subtle bg-luxury-surface-card hover:bg-luxury-surface-base"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-extrabold">{conv.customerName}</span>
                        <span className="rounded-md bg-luxury-surface-card px-2 py-1 text-[9px] font-bold text-luxury-text-body">
                          {conv.status === "ia_ativa"
                            ? "IA ativa"
                            : conv.status === "aberta"
                              ? "Aberta"
                              : conv.status === "aguardando_humano"
                                ? "Humano"
                                : "Encerrada"}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-luxury-text-body">{conv.customerPhone}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div
                className={`fp-card min-h-[480px] flex-col overflow-hidden ${mobileConversationOpen ? "flex" : "hidden lg:flex"}`}
              >
                {selectedConv ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-luxury-border-subtle p-4 sm:p-5">
                      <div className="flex min-w-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setMobileConversationOpen(false)}
                          className="fp-button-secondary !px-2.5 !py-2 lg:hidden"
                          aria-label="Voltar para conversas"
                        >
                          <ArrowLeft className="h-4 w-4" />
                        </button>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-luxury-surface-base text-sm font-black text-luxury-text-body">
                          {selectedConv.customerName.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <h4 className="truncate text-sm font-extrabold">
                            {selectedConv.customerName}
                          </h4>
                          <p className="text-[10px] text-luxury-text-body">
                            {selectedConv.customerPhone}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {(selectedConv.status === "ia_ativa" ||
                          selectedConv.status === "aberta") && (
                          <button
                            type="button"
                            onClick={() => void setConversationMode(selectedConv.id, "human")}
                            className="fp-button-secondary !border-luxury-support-warning/50 !bg-luxury-surface-base !px-3 !py-2 text-[10px] !text-luxury-text-body"
                          >
                            <UserCheck className="h-3.5 w-3.5" /> Assumir
                          </button>
                        )}
                        {selectedConv.status !== "encerrada" && (
                          <button
                            type="button"
                            onClick={() => void setConversationMode(selectedConv.id, "closed")}
                            className="rounded-md border border-luxury-border-subtle px-3 py-2 text-[10px] font-extrabold text-luxury-text-body hover:bg-luxury-surface-base"
                          >
                            Encerrar
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex-1 space-y-3 overflow-y-auto bg-luxury-surface-base p-4 sm:p-6">
                      {selectedConv.messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex ${msg.sender === "cliente" ? "justify-start" : "justify-end"}`}
                        >
                          <div
                            className={`max-w-[84%] rounded-md px-4 py-3 text-xs leading-5 ${msg.sender === "cliente" ? "rounded-md bg-luxury-surface-card text-luxury-text-primary" : msg.sender === "ia" ? "rounded-md border border-luxury-border-subtle bg-luxury-success-layer text-luxury-success-strong" : "rounded-md border border-luxury-accent bg-luxury-surface-card text-luxury-text-primary"}`}
                          >
                            <p className="mb-1 text-[9px] font-extrabold uppercase tracking-wider opacity-65">
                              {msg.sender === "cliente"
                                ? "Cliente"
                                : msg.sender === "ia"
                                  ? "Assistente"
                                  : "Atendente"}{" "}
                              · {msg.timestamp}
                            </p>
                            <p>{msg.text}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <form
                      onSubmit={handleSendReply}
                      className="flex gap-2 border-t border-luxury-border-subtle p-3 sm:p-4"
                    >
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Responder como atendente..."
                        className="fp-input flex-1"
                      />
                      <button
                        type="submit"
                        className="fp-button-primary !px-4 !py-2.5"
                        aria-label="Enviar mensagem"
                      >
                        <Send className="h-4 w-4" />
                        <span className="hidden sm:inline">Enviar</span>
                      </button>
                    </form>
                  </>
                ) : (
                  <p className="m-auto p-8 text-center text-sm font-semibold text-luxury-text-body">
                    Selecione uma conversa para acompanhar.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
