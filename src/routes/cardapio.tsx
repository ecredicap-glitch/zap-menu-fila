import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  Clock,
  Minus,
  Plus,
  ShoppingCart,
  ArrowLeft,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import { useAppState } from "../lib/app-state";
import { MenuItem, OrderItem } from "../lib/demo-store";

export const Route = createFileRoute("/cardapio")({
  component: CardapioPage,
});

function CardapioPage() {
  const { categories, menuItems, createOrder, getQueueEstimate } = useAppState();
  const navigate = useNavigate();

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryType, setDeliveryType] = useState<"entrega" | "retirada">("entrega");
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");

  const estimate = getQueueEstimate(20);

  const visibleItems = menuItems.filter(
    (item) =>
      item.available &&
      (selectedCategory === "all" || item.categoryId === selectedCategory)
  );

  const toggleOption = (itemId: string, optionName: string) => {
    setSelectedOptions((prev) => {
      const current = prev[itemId] ?? [];
      const exists = current.includes(optionName);
      return {
        ...prev,
        [itemId]: exists
          ? current.filter((o) => o !== optionName)
          : [...current, optionName],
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
        (c) =>
          `${c.menuItemId}::${c.selectedOptions.slice().sort().join(",")}` === key
      );
      if (idx >= 0) {
        return prev.map((c, i) =>
          i === idx ? { ...c, quantity: c.quantity + 1 } : c
        );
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
        .filter((c) => c.quantity > 0)
    );
  };

  const cartTotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (cart.length === 0) {
      setError("Adicione pelo menos um item ao carrinho.");
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Informe seu nome e WhatsApp para acompanhar o pedido.");
      return;
    }
    if (deliveryType === "entrega" && !address.trim()) {
      setError("Informe o endereço de entrega.");
      return;
    }

    const order = createOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deliveryType,
      address: deliveryType === "entrega" ? address.trim() : undefined,
      items: cart,
      source: "cardapio",
    });

    setCart([]);
    navigate({ to: "/acompanhar", search: { code: order.code } });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Início
            </Link>
            <div>
              <h1 className="text-lg font-bold">Cardápio Digital</h1>
              <p className="text-xs text-slate-500">
                Pizzaria & Burger Demo • Fila atual: {estimate.activeOrdersCount}{" "}
                pedidos (~{estimate.estimatedWaitMinutes} min)
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700">
            <Clock className="h-3.5 w-3.5" />
            Espera: {estimate.estimatedWaitMinutes} min
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                selectedCategory === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              Todos
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat.id
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {visibleItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-slate-900">{item.name}</h2>
                    {item.tag && (
                      <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                        {item.tag}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {item.description}
                  </p>

                  {item.options && item.options.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Adicionais
                      </p>
                      {item.options.map((opt) => {
                        const checked = (selectedOptions[item.id] ?? []).includes(
                          opt.name
                        );
                        return (
                          <label
                            key={opt.id}
                            className="flex cursor-pointer items-center justify-between text-xs text-slate-700"
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleOption(item.id, opt.name)}
                                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                              />
                              {opt.name}
                            </span>
                            <span className="font-medium text-slate-500">
                              + R$ {opt.priceDelta.toFixed(2)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div>
                    <span className="text-base font-bold text-slate-900">
                      R$ {item.price.toFixed(2)}
                    </span>
                    <span className="ml-2 text-[11px] text-slate-400">
                      ~{item.prepMinutes} min
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToCart(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm h-fit">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShoppingCart className="h-4 w-4 text-orange-600" />
            <h2 className="font-bold text-slate-900">Seu Pedido</h2>
          </div>

          {cart.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Seu carrinho está vazio. Escolha itens do cardápio ao lado.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {cart.map((item, idx) => (
                <div
                  key={`${item.menuItemId}-${idx}`}
                  className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{item.name}</p>
                    {item.selectedOptions.length > 0 && (
                      <p className="text-[11px] text-slate-500">
                        + {item.selectedOptions.join(", ")}
                      </p>
                    )}
                    <p className="mt-1 font-medium text-slate-700">
                      R$ {(item.unitPrice * item.quantity).toFixed(2)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(idx, -1)}
                      className="rounded-md border border-slate-200 p-1 hover:bg-slate-100"
                      aria-label="Diminuir quantidade"
                    >
                      {item.quantity === 1 ? (
                        <Trash2 className="h-3 w-3 text-red-500" />
                      ) : (
                        <Minus className="h-3 w-3" />
                      )}
                    </button>
                    <span className="w-5 text-center font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(idx, 1)}
                      className="rounded-md border border-slate-200 p-1 hover:bg-slate-100"
                      aria-label="Aumentar quantidade"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleCheckout} className="mt-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Seu nome
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ex: Ana Paula"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                WhatsApp
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryType("entrega")}
                className={`rounded-lg border py-2 text-xs font-semibold ${
                  deliveryType === "entrega"
                    ? "border-orange-600 bg-orange-50 text-orange-700"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Entrega
              </button>
              <button
                type="button"
                onClick={() => setDeliveryType("retirada")}
                className={`rounded-lg border py-2 text-xs font-semibold ${
                  deliveryType === "retirada"
                    ? "border-orange-600 bg-orange-50 text-orange-700"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                Retirada
              </button>
            </div>

            {deliveryType === "entrega" && (
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Endereço de entrega
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Rua, número e bairro"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-orange-500 focus:outline-none"
                />
              </div>
            )}

            {error && (
              <p className="rounded-lg bg-red-50 p-2 text-xs font-medium text-red-600">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-sm font-bold">
              <span>Total</span>
              <span>R$ {cartTotal.toFixed(2)}</span>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-xs font-semibold text-white hover:bg-orange-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Finalizar Pedido
            </button>
          </form>
        </aside>
      </main>
    </div>
  );
}
