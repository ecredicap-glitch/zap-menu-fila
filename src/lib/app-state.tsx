import React, { createContext, useContext, useEffect, useState } from "react";
import {
  Conversation,
  INITIAL_CATEGORIES,
  INITIAL_CONVERSATIONS,
  INITIAL_MENU_ITEMS,
  INITIAL_ORDERS,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
} from "./demo-store";
import { calculateQueueEstimate, getNextOrderStatus, OrderStatus } from "./queue";

interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  deliveryType: "entrega" | "retirada";
  address?: string;
  items: OrderItem[];
  source?: "cardapio" | "whatsapp";
}

interface AppStateContextValue {
  categories: MenuCategory[];
  menuItems: MenuItem[];
  orders: Order[];
  conversations: Conversation[];
  createOrder: (input: CreateOrderInput) => Order;
  advanceOrderStatus: (orderId: string) => void;
  setOrderStatus: (orderId: string, status: OrderStatus) => void;
  toggleMenuItemAvailability: (itemId: string) => void;
  sendHumanMessage: (conversationId: string, text: string) => void;
  transferToHuman: (conversationId: string) => void;
  resolveConversation: (conversationId: string) => void;
  getQueueEstimate: (newOrderPrepMinutes?: number) => ReturnType<typeof calculateQueueEstimate>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

const STORAGE_KEY = "filapronta_mvp_state_v1";

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [menuItems, setMenuItems] = useState<MenuItem[]>(INITIAL_MENU_ITEMS);
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [conversations, setConversations] = useState<Conversation[]>(INITIAL_CONVERSATIONS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.menuItems)) setMenuItems(parsed.menuItems);
        if (Array.isArray(parsed.orders)) setOrders(parsed.orders);
        if (Array.isArray(parsed.conversations)) setConversations(parsed.conversations);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ menuItems, orders, conversations })
      );
    } catch {
      // Ignore storage errors
    }
  }, [menuItems, orders, conversations, hydrated]);

  const getQueueEstimate = (newOrderPrepMinutes = 20) => {
    return calculateQueueEstimate(
      orders.map((o) => ({
        id: o.id,
        status: o.status,
        prepMinutes: o.prepMinutes,
        createdAt: o.createdAt,
      })),
      newOrderPrepMinutes,
      2
    );
  };

  const createOrder = (input: CreateOrderInput): Order => {
    const prepMinutes = input.items.reduce((maxPrep, item) => {
      const found = menuItems.find((m) => m.id === item.menuItemId);
      return Math.max(maxPrep, found?.prepMinutes ?? 15);
    }, 10);

    const estimate = getQueueEstimate(prepMinutes);
    const total = input.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );

    const nextNum = 100 + orders.length + 1;
    const newOrder: Order = {
      id: `ord-${nextNum}`,
      code: `#${nextNum}`,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      deliveryType: input.deliveryType,
      ...(input.address !== undefined ? { address: input.address } : {}),
      status: "recebido",
      items: input.items,
      total: Number(total.toFixed(2)),
      prepMinutes,
      estimatedWaitMinutes: estimate.estimatedWaitMinutes,
      createdAt: new Date().toISOString(),
      source: input.source ?? "cardapio",
    };

    setOrders((prev) => [newOrder, ...prev]);
    return newOrder;
  };

  const advanceOrderStatus = (orderId: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const next = getNextOrderStatus(order.status);
        return next ? { ...order, status: next } : order;
      })
    );
  };

  const setOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((order) => (order.id === orderId ? { ...order, status } : order))
    );
  };

  const toggleMenuItemAvailability = (itemId: string) => {
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, available: !item.available } : item
      )
    );
  };

  const sendHumanMessage = (conversationId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const now = new Date().toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === conversationId
          ? {
              ...conv,
              messages: [
                ...conv.messages,
                {
                  id: `msg-${Date.now()}`,
                  sender: "atendente",
                  text: trimmed,
                  timestamp: now,
                },
              ],
            }
          : conv
      )
    );
  };

  const transferToHuman = (conversationId: string) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === conversationId
          ? { ...conv, status: "aguardando_humano" }
          : conv
      )
    );
  };

  const resolveConversation = (conversationId: string) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === conversationId ? { ...conv, status: "encerrada" } : conv
      )
    );
  };

  return (
    <AppStateContext.Provider
      value={{
        categories: INITIAL_CATEGORIES,
        menuItems,
        orders,
        conversations,
        createOrder,
        advanceOrderStatus,
        setOrderStatus,
        toggleMenuItemAvailability,
        sendHumanMessage,
        transferToHuman,
        resolveConversation,
        getQueueEstimate,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState must be used within AppStateProvider");
  }
  return ctx;
}
