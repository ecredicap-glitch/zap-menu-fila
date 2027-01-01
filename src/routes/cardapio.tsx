import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Clock,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  CheckCircle2,
  Trash2,
  MapPin,
  ArrowRight,
  UtensilsCrossed,
} from "lucide-react";

import type { MenuCategory, MenuItem, OrderItem } from "../lib/order-types";
import {
  isPaymentMethod,
  paymentLabels,
  parseReaisToCents,
  type PaymentMethod,
} from "../lib/payment-methods";
import { ThemeToggle } from "../components/theme-toggle";
import { parseTableNumber } from "../lib/table-orders";
import { isStoreOpen, parseOpeningHours, type OpeningHours } from "../lib/business-hours";

const OTHER_ZONE = "other";

type Ordering = {
  acceptsOrders: boolean;
  timezone: string;
  openingHours: OpeningHours;
  allowUnlisted: boolean;
  zones: Array<{ id: string; name: string; fee: number }>;
};

export const Route = createFileRoute("/cardapio")({
  head: () => ({
    meta: [
      { title: "Cardápio digital — FilaPronta" },
      { name: "description", content: "Abra o cardápio da sua loja para fazer um pedido." },
      { property: "og:title", content: "Cardápio digital — FilaPronta" },
      { property: "og:description", content: "Faça seu pedido e acompanhe a cozinha." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <CardapioPage />,
});

export function CardapioPage({
  storeName: initialStoreName = "Loja",
  storeSlug,
  tableNumber = null,
  invalidTable = false,
}: {
  storeName?: string;
  storeSlug?: string;
  tableNumber?: string | null;
  invalidTable?: boolean;
}) {
  const navigate = useNavigate();

  const [storeName, setStoreName] = useState(initialStoreName);
  const [remoteMenu, setRemoteMenu] = useState<{
    categories: MenuCategory[];
    items: MenuItem[];
    paymentMethods: PaymentMethod[];
    ordering: Ordering;
  } | null>(null);
  const [zoneId, setZoneId] = useState("");
  const [zoneName, setZoneName] = useState("");
  const [menuLoadError, setMenuLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryType, setDeliveryType] = useState<"entrega" | "retirada">("entrega");
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");
  const [changeFor, setChangeFor] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!storeSlug) return;
    setRemoteMenu(null);
    setMenuLoadError("");
    const controller = new AbortController();
    fetch(`/api/store/${encodeURIComponent(storeSlug)}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Não foi possível carregar esta loja.");
        setStoreName(payload.store.name);
        const methods = (
          Array.isArray(payload.store.accepted_payment_methods)
            ? payload.store.accepted_payment_methods
            : []
        ).filter(isPaymentMethod) as PaymentMethod[];
        setRemoteMenu({
          categories: payload.categories,
          items: payload.items,
          paymentMethods: methods,
          ordering: {
            acceptsOrders: payload.ordering?.acceptsOrders ?? true,
            timezone: payload.ordering?.timezone ?? "America/Sao_Paulo",
            openingHours: parseOpeningHours(payload.ordering?.openingHours),
            allowUnlisted: payload.ordering?.allowUnlisted ?? false,
            zones: payload.ordering?.zones ?? [],
          },
        });
        setPaymentMethod(methods[0] ?? "");
      })
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) return;
        setMenuLoadError(
          loadError instanceof Error ? loadError.message : "Não foi possível carregar esta loja.",
        );
      });
    return () => controller.abort();
  }, [storeSlug]);

  const activeCategories = remoteMenu?.categories ?? [];
  const activeMenuItems = remoteMenu?.items ?? [];

  const visibleItems = activeMenuItems.filter(
    (item) =>
      item.available && (selectedCategory === "all" || item.categoryId === selectedCategory),
  );

  const toggleOption = (itemId: string, optionName: string) => {
    setSelectedOptions((prev) => {
      const current = prev[itemId] ?? [];
      const exists = current.includes(optionName);
      return {
        ...prev,
        [itemId]: exists ? current.filter((o) => o !== optionName) : [...current, optionName],
      };
    });
  };

  const addToCart = (item: MenuItem) => {
    const chosenNames = selectedOptions[item.id] ?? [];
    const optionsDelta = (item.options ?? [])
      .filter((o) => chosenNames.includes(o.name))
      .reduce((sum, o) => sum + o.priceDelta, 0);

    const unitPrice = Number((item.price + optionsDelta).toFixed(2));
    const key = `${item.id}::${chosenNames.slice().sort().join(",")}`;

    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => `${c.menuItemId}::${c.selectedOptions.slice().sort().join(",")}` === key,
      );
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          menuItemId: item.id,
          name: item.name,
          quantity: 1,
          unitPrice,
          selectedOptions: chosenNames,
        },
      ];
    });
  };

  const updateQty = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c, i) => (i === index ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const ordering = remoteMenu?.ordering;
  const storeClosed = Boolean(
    ordering && (!ordering.acceptsOrders || !isStoreOpen(ordering.openingHours, ordering.timezone)),
  );
  const isDelivery = !tableNumber && !invalidTable && deliveryType === "entrega";
  const zones = ordering?.zones ?? [];
  const needsZone = isDelivery && zones.length > 0;
  const selectedZone = needsZone ? zones.find((zone) => zone.id === zoneId) : undefined;
  const deliveryFee = selectedZone?.fee ?? 0;
  const itemsTotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const cartTotal = itemsTotal + deliveryFee;
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (invalidTable || (tableNumber !== null && !parseTableNumber(tableNumber))) {
      setError("Mesa inválida. Peça à equipe o QR Code correto.");
      return;
    }
    if (cart.length === 0) {
      setError("Adicione pelo menos um item ao carrinho.");
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Informe seu nome e WhatsApp para acompanhar o pedido.");
      return;
    }
    if (!tableNumber && deliveryType === "entrega" && !address.trim()) {
      setError("Informe o endereço de entrega.");
      return;
    }
    if (storeClosed) {
      setError("A loja está fechada para pedidos no momento.");
      return;
    }
    if (needsZone && !selectedZone && !(zoneId === OTHER_ZONE && zoneName.trim())) {
      setError("Escolha o bairro de entrega.");
      return;
    }
    if (!paymentMethod || !remoteMenu?.paymentMethods.includes(paymentMethod)) {
      setError("Escolha uma forma de pagamento disponível.");
      return;
    }
    const changeForCents =
      paymentMethod === "cash" && changeFor.trim() ? parseReaisToCents(changeFor) : null;
    if (
      paymentMethod === "cash" &&
      changeFor.trim() &&
      (changeForCents === null || changeForCents < Math.round(cartTotal * 100))
    ) {
      setError("O valor para troco deve ser igual ou maior que o total.");
      return;
    }

    if (storeSlug) {
      setSubmitting(true);
      try {
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: storeSlug,
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            fulfillment: tableNumber
              ? "dine_in"
              : deliveryType === "entrega"
                ? "delivery"
                : "pickup",
            tableNumber: tableNumber ?? undefined,
            address: !tableNumber && deliveryType === "entrega" ? address.trim() : undefined,
            zoneId: selectedZone?.id,
            zoneName: needsZone && zoneId === OTHER_ZONE ? zoneName.trim() : undefined,
            paymentMethod,
            changeForCents,
            notes: orderNotes.trim() || undefined,
            items: cart.map((item) => ({
              menuItemId: item.menuItemId,
              quantity: item.quantity,
              notes: item.notes?.trim() || undefined,
              selectedOptions: (
                activeMenuItems.find((menuItem) => menuItem.id === item.menuItemId)?.options ?? []
              )
                .filter((option) => item.selectedOptions.includes(option.name))
                .map((option) => option.id),
            })),
            requestId,
          }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Não foi possível confirmar o pedido.");
        const token = payload.order?.tracking_token;
        if (typeof token !== "string")
          throw new Error("O pedido foi criado, mas não recebemos o link de acompanhamento.");
        setCart([]);
        setRequestId(crypto.randomUUID());
        await navigate({ to: "/acompanhar", search: { token, code: "" } });
      } catch (checkoutError: unknown) {
        setError(
          checkoutError instanceof Error
            ? checkoutError.message
            : "Não foi possível confirmar o pedido.",
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setError("Abra o link da loja para fazer um pedido.");
  };

  if (!storeSlug)
    return (
      <div className="fp-page grid min-h-screen place-items-center p-6">
        <section className="fp-card max-w-md p-6">
          <h1 className="text-xl font-bold">Abra o cardápio da loja</h1>
          <p className="mt-2 text-sm">
            Use o link enviado pela loja para consultar os produtos e fazer seu pedido.
          </p>
          <Link to="/" className="fp-button-secondary mt-4">
            Voltar ao início
          </Link>
        </section>
      </div>
    );

  return (
    <div className="min-h-screen bg-luxury-surface-base pb-24 text-luxury-text-primary lg:pb-8">
      <header className="sticky top-0 z-30 border-b border-luxury-border-subtle bg-luxury-surface-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href={
                storeSlug ? `/loja/${storeSlug}${tableNumber ? `?mesa=${tableNumber}` : ""}` : "/"
              }
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-luxury-accent text-sm font-black text-luxury-text-primary shadow-none"
              aria-label="Voltar ao início"
            >
              FP
            </a>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                {storeName}
              </h1>
              <p className="truncate text-[11px] text-luxury-text-body">
                Cardápio digital • feito na hora
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-2 rounded-md bg-luxury-success-layer px-3 py-2 text-[11px] font-bold text-luxury-success-strong sm:text-xs">
              <span className="h-2 w-2 rounded-md bg-luxury-support-success" />
              <span className="hidden sm:inline">Prazo</span>
              <Clock className="h-3.5 w-3.5 sm:hidden" />
              Previsão na confirmação
            </div>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8">
        {tableNumber && (
          <div
            role="status"
            className="mb-5 rounded-md border border-luxury-border-subtle bg-luxury-success-layer p-4 font-bold text-luxury-success-strong"
          >
            Consumo no local · Mesa {tableNumber}. Seu pedido será servido nesta mesa.
          </div>
        )}
        {storeClosed && (
          <p
            role="status"
            className="mb-5 rounded-md bg-luxury-error-layer p-4 font-bold text-luxury-support-error"
          >
            Estamos fechados no momento. Você pode ver o cardápio, mas não enviar pedidos.
          </p>
        )}
        {invalidTable && (
          <p
            role="alert"
            className="mb-5 rounded-md bg-luxury-error-layer p-4 text-luxury-support-error"
          >
            Mesa inválida. Peça à equipe o QR Code correto.
          </p>
        )}
        <section className="fp-hero relative isolate overflow-hidden rounded-2xl bg-luxury-surface-base text-luxury-text-primary">
          <img
            src="/images/pizza-hero.jpg"
            alt="Pizza artesanal recém-saída do forno"
            className="absolute inset-0 -z-20 h-full w-full object-cover object-center opacity-15"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-luxury-surface-base via-luxury-surface-base/95 to-luxury-surface-base/70" />
          <div className="max-w-2xl px-6 py-9 sm:px-10 sm:py-12">
            <span className="inline-flex items-center gap-2 rounded-md border border-luxury-border-subtle bg-luxury-surface-card px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-luxury-accent">
              <MapPin className="h-3.5 w-3.5" />
              Cardápio de {storeName}
            </span>
            <h2 className="mt-4 max-w-xl text-3xl font-black leading-[1.05] tracking-tight sm:text-5xl">
              Seu próximo favorito está no forno.
            </h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-luxury-text-body sm:text-base">
              Escolha seus pratos, capriche nos adicionais e acompanhe seu pedido em tempo real.
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-md bg-luxury-accent-soft px-4 py-2.5 text-xs font-semibold text-luxury-text-primary">
              <Clock className="h-4 w-4" />A previsão será informada na confirmação.
            </div>
          </div>
        </section>

        <div className="mt-8 grid min-w-0 grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-10">
          <section>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="fp-kicker">Feito com carinho</p>
                <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
                  Nosso cardápio
                </h2>
                <p className="mt-1 text-sm text-luxury-text-body">
                  Escolha algo gostoso para hoje.
                </p>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
                {[{ id: "all", name: "Todos" }, ...activeCategories].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 rounded-md px-4 py-2.5 text-xs font-bold transition ${
                      selectedCategory === cat.id
                        ? "border border-luxury-accent bg-luxury-surface-card text-luxury-accent"
                        : "border border-luxury-border-subtle bg-luxury-surface-card text-luxury-text-body hover:border-luxury-border-subtle hover:bg-luxury-surface-card"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {menuLoadError ? (
                <div className="fp-card p-8 text-center text-sm font-semibold text-luxury-support-error">
                  {menuLoadError}
                </div>
              ) : !remoteMenu && storeSlug ? (
                <div className="fp-card p-8 text-center text-sm font-semibold text-luxury-text-body">
                  Carregando cardápio…
                </div>
              ) : visibleItems.length === 0 ? (
                <div className="fp-card p-8 text-center text-sm text-luxury-text-body">
                  Nenhum produto disponível nesta categoria.
                </div>
              ) : (
                visibleItems.map((item) => (
                  <article
                    key={item.id}
                    className="fp-card group overflow-hidden rounded-md transition duration-200"
                  >
                    <div className="relative h-44 overflow-hidden bg-luxury-surface-base">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-gradient-to-br from-luxury-accent-soft via-luxury-support-warning/50 to-luxury-support-success/35">
                          <span
                            className="rounded-md bg-luxury-surface-card/70 p-5 text-luxury-accent"
                            aria-hidden="true"
                          >
                            <UtensilsCrossed className="h-8 w-8" />
                          </span>
                        </div>
                      )}
                      {item.tag && (
                        <span className="absolute left-3 top-3 rounded-md bg-luxury-surface-card/95 px-3 py-1.5 text-[10px] font-extrabold text-luxury-accent shadow-none backdrop-blur">
                          {item.tag}
                        </span>
                      )}
                      <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-luxury-text-primary/80 px-2.5 py-1.5 text-[10px] font-bold text-luxury-text-primary backdrop-blur">
                        <Clock className="h-3 w-3" /> {item.prepMinutes} min
                      </span>
                    </div>

                    <div className="flex min-h-[260px] flex-col p-4">
                      <div>
                        <h3 className="text-base font-extrabold leading-snug">{item.name}</h3>
                        <p className="mt-1.5 min-h-10 text-xs leading-5 text-luxury-text-body">
                          {item.description}
                        </p>

                        {item.options && item.options.length > 0 && (
                          <div className="mt-3 rounded-md bg-luxury-surface-base p-3">
                            <p className="mb-2 text-[9px] font-extrabold uppercase tracking-[0.16em] text-luxury-text-body">
                              Deixe do seu jeito
                            </p>
                            <div className="space-y-2">
                              {item.options.map((opt) => {
                                const checked = (selectedOptions[item.id] ?? []).includes(opt.name);
                                return (
                                  <label
                                    key={opt.id}
                                    className="flex cursor-pointer items-center justify-between gap-2 text-[11px] text-luxury-text-primary"
                                  >
                                    <span className="flex items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleOption(item.id, opt.name)}
                                        className="h-3.5 w-3.5 rounded border-luxury-border-medium accent-luxury-support-success focus:ring-luxury-support-success"
                                      />
                                      {opt.name}
                                    </span>
                                    <span className="shrink-0 font-semibold text-luxury-text-body">
                                      + R$ {opt.priceDelta.toFixed(2)}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-luxury-border-subtle pt-4">
                        <div>
                          <span className="text-lg font-semibold text-luxury-text-primary">
                            R$ {item.price.toFixed(2)}
                          </span>
                          <p className="text-[10px] font-medium text-luxury-text-tertiary">
                            por unidade
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          className="fp-button-primary !gap-1.5 !px-3.5 !py-2.5 !text-xs"
                        >
                          <Plus className="h-3.5 w-3.5" /> Adicionar
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <aside id="pedido" className="fp-card min-w-0 scroll-mt-24 p-5 lg:sticky lg:top-24">
            <div className="flex items-center justify-between border-b border-luxury-border-subtle pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-luxury-accent-subtle text-luxury-accent">
                  <ShoppingCart className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-extrabold">Seu pedido</h2>
                  <p className="text-[11px] text-luxury-text-body">
                    {cartItemCount} {cartItemCount === 1 ? "item" : "itens"} selecionados
                  </p>
                </div>
              </div>
              <span className="rounded-md bg-luxury-success-layer px-2.5 py-1 text-[10px] font-extrabold text-luxury-success-strong">
                Previsão no pedido
              </span>
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-luxury-surface-base text-luxury-text-tertiary">
                  <UtensilsCrossed className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-bold">Seu carrinho está vazio</p>
                <p className="mt-1 text-xs text-luxury-text-body">
                  Adicione um prato para começar.
                </p>
              </div>
            ) : (
              <div className="mt-4 max-h-52 space-y-3 overflow-y-auto pr-1">
                {cart.map((item, idx) => (
                  <div
                    key={`${item.menuItemId}-${idx}`}
                    className="flex items-start justify-between gap-2 border-b border-luxury-border-subtle pb-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-luxury-text-primary">
                        {item.quantity}× {item.name}
                      </p>
                      {item.selectedOptions.length > 0 && (
                        <p className="mt-0.5 text-[10px] text-luxury-text-body">
                          + {item.selectedOptions.join(", ")}
                        </p>
                      )}
                      <p className="mt-1 font-semibold text-luxury-text-primary">
                        R$ {(item.unitPrice * item.quantity).toFixed(2)}
                      </p>
                      <input
                        className="fp-input mt-2"
                        maxLength={200}
                        aria-label={"Observação de " + item.name}
                        placeholder="Observação do item"
                        value={item.notes ?? ""}
                        onChange={(event) =>
                          setCart((current) =>
                            current.map((entry, index) =>
                              index === idx ? { ...entry, notes: event.target.value } : entry,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(idx, -1)}
                        className="rounded-md border border-luxury-border-subtle p-1.5 text-luxury-text-body hover:bg-luxury-surface-base"
                        aria-label="Diminuir quantidade"
                      >
                        {item.quantity === 1 ? (
                          <Trash2 className="h-3 w-3 text-luxury-accent" />
                        ) : (
                          <Minus className="h-3 w-3" />
                        )}
                      </button>
                      <span className="w-4 text-center font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(idx, 1)}
                        className="rounded-md border border-luxury-border-subtle p-1.5 text-luxury-text-body hover:bg-luxury-surface-base"
                        aria-label="Aumentar quantidade"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCheckout} className="mt-2 space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-luxury-text-primary">
                  Seu nome
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ex: Ana Paula"
                  className="mt-1.5 w-full rounded-md border border-luxury-border-subtle bg-luxury-surface-card px-3 py-2.5 text-xs outline-none transition placeholder:text-luxury-text-tertiary focus:border-luxury-accent focus:ring-2 focus:ring-luxury-accent/15"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-luxury-text-primary">
                  WhatsApp
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="mt-1.5 w-full rounded-md border border-luxury-border-subtle bg-luxury-surface-card px-3 py-2.5 text-xs outline-none transition placeholder:text-luxury-text-tertiary focus:border-luxury-accent focus:ring-2 focus:ring-luxury-accent/15"
                />
              </div>

              {!tableNumber && !invalidTable && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryType("entrega")}
                    className={`rounded-md border py-2.5 text-xs font-bold transition ${deliveryType === "entrega" ? "border-luxury-support-success bg-luxury-success-layer text-luxury-success-strong" : "border-luxury-border-subtle bg-luxury-surface-card text-luxury-text-body hover:bg-luxury-surface-base"}`}
                  >
                    Entrega
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryType("retirada")}
                    className={`rounded-md border py-2.5 text-xs font-bold transition ${deliveryType === "retirada" ? "border-luxury-support-success bg-luxury-success-layer text-luxury-success-strong" : "border-luxury-border-subtle bg-luxury-surface-card text-luxury-text-body hover:bg-luxury-surface-base"}`}
                  >
                    Retirada
                  </button>
                </div>
              )}

              {!tableNumber && !invalidTable && deliveryType === "entrega" && (
                <div>
                  <label className="block text-[11px] font-bold text-luxury-text-primary">
                    Endereço de entrega
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rua, número e bairro"
                    className="mt-1.5 w-full rounded-md border border-luxury-border-subtle bg-luxury-surface-card px-3 py-2.5 text-xs outline-none transition placeholder:text-luxury-text-tertiary focus:border-luxury-accent focus:ring-2 focus:ring-luxury-accent/15"
                  />
                </div>
              )}

              {needsZone && (
                <label className="block text-xs font-bold">
                  Bairro
                  <select
                    className="fp-input mt-2"
                    value={zoneId}
                    onChange={(event) => setZoneId(event.target.value)}
                  >
                    <option value="">Escolha o bairro</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name} ·{" "}
                        {zone.fee > 0 ? `R$ ${zone.fee.toFixed(2)}` : "entrega grátis"}
                      </option>
                    ))}
                    {ordering?.allowUnlisted && <option value={OTHER_ZONE}>Outro bairro</option>}
                  </select>
                </label>
              )}
              {needsZone && zoneId === OTHER_ZONE && (
                <label className="block text-xs font-bold">
                  Nome do bairro (taxa a combinar)
                  <input
                    className="fp-input mt-2"
                    maxLength={80}
                    value={zoneName}
                    onChange={(event) => setZoneName(event.target.value)}
                  />
                </label>
              )}

              <label className="block text-xs font-bold">
                Forma de pagamento
                <select
                  className="fp-input mt-2"
                  value={paymentMethod}
                  onChange={(event) => {
                    if (isPaymentMethod(event.target.value)) setPaymentMethod(event.target.value);
                  }}
                >
                  {!paymentMethod && <option value="">Nenhuma forma disponível</option>}
                  {remoteMenu?.paymentMethods.map((method) => (
                    <option key={method} value={method}>
                      {paymentLabels[method]}
                    </option>
                  ))}
                </select>
              </label>
              {paymentMethod === "cash" && (
                <label className="block text-xs font-bold">
                  Troco para quanto? (opcional)
                  <input
                    className="fp-input mt-2"
                    inputMode="decimal"
                    value={changeFor}
                    onChange={(event) => setChangeFor(event.target.value)}
                    placeholder="Ex.: 50,00"
                  />
                </label>
              )}
              <label className="block text-xs font-bold">
                Observação do pedido (opcional)
                <textarea
                  className="fp-input mt-2"
                  maxLength={500}
                  value={orderNotes}
                  onChange={(event) => setOrderNotes(event.target.value)}
                />
              </label>
              {error && (
                <p
                  role="alert"
                  className="rounded-md bg-luxury-error-layer p-3 text-xs font-semibold text-luxury-accent"
                >
                  {error}
                </p>
              )}

              {needsZone && (
                <div className="flex items-center justify-between text-xs">
                  <span>Taxa de entrega</span>
                  <span>
                    {selectedZone
                      ? `R$ ${deliveryFee.toFixed(2)}`
                      : zoneId === OTHER_ZONE
                        ? "a combinar"
                        : "escolha o bairro"}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-luxury-border-subtle pt-4 text-sm font-extrabold">
                <span>Total</span>
                <span className="text-lg">R$ {cartTotal.toFixed(2)}</span>
              </div>

              <button
                type="submit"
                disabled={submitting || storeClosed || Boolean(menuLoadError) || !remoteMenu}
                className="fp-button-primary w-full py-3.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />{" "}
                {submitting ? "Enviando pedido…" : "Finalizar pedido"}
              </button>
              <p className="text-center text-[10px] text-luxury-text-tertiary">
                Acompanhe o preparo em tempo real.
              </p>
            </form>
          </aside>
        </div>
      </main>

      <a
        href="#pedido"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between border-t border-luxury-border-subtle bg-luxury-surface-card/95 px-4 py-3 backdrop-blur lg:hidden"
      >
        <span className="flex items-center gap-3">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-md border border-luxury-accent bg-luxury-surface-base text-luxury-accent">
            <ShoppingBag className="h-4 w-4" />
            {cartItemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-md bg-luxury-support-success px-1 text-[9px] font-bold text-luxury-text-primary">
                {cartItemCount}
              </span>
            )}
          </span>
          <span className="text-left">
            <span className="block text-[10px] font-semibold text-luxury-text-body">
              {cartItemCount ? "Ver seu pedido" : "Seu pedido"}
            </span>
            <span className="block text-sm font-semibold text-luxury-text-primary">
              R$ {cartTotal.toFixed(2)}
            </span>
          </span>
        </span>
        <span className="fp-button-primary !px-4 !py-2.5 !text-xs">
          {cartItemCount ? "Continuar" : "Escolher"}
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </a>
    </div>
  );
}
