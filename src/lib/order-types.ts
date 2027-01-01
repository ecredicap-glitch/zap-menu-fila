import { OrderStatus } from "./queue";

export interface MenuOption {
  id: string;
  name: string;
  priceDelta: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  prepMinutes: number;
  available: boolean;
  tag?: string;
  imageUrl?: string;
  options?: MenuOption[];
}

export interface MenuCategory {
  id: string;
  name: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  selectedOptions: string[];
  notes?: string;
}

export interface Order {
  id: string;
  code: string;
  customerName: string;
  customerPhone: string;
  deliveryType: "entrega" | "retirada" | "mesa";
  tableNumber?: string | null;
  address?: string;
  deliveryZone?: string;
  deliveryFee?: number | null;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  prepMinutes: number;
  estimatedWaitMinutes: number;
  createdAt: string;
  source: "cardapio" | "whatsapp";
  paymentMethod?: string | null;
  paymentStatus?: string;
  changeForCents?: number | null;
  notes?: string | null;
}

export interface ChatMessage {
  id: string;
  sender: "cliente" | "ia" | "atendente";
  text: string;
  timestamp: string;
}

export interface Conversation {
  id: string;
  customerName: string;
  customerPhone: string;
  status: "ia_ativa" | "aguardando_humano" | "encerrada" | "aberta";
  messages: ChatMessage[];
}
