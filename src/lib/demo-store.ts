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
  deliveryType: "entrega" | "retirada";
  address?: string;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  prepMinutes: number;
  estimatedWaitMinutes: number;
  createdAt: string;
  source: "cardapio" | "whatsapp";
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

export const INITIAL_CATEGORIES: MenuCategory[] = [
  { id: "pizzas", name: "Pizzas Artesanais" },
  { id: "lanches", name: "Lanches & Burgers" },
  { id: "bebidas", name: "Bebidas" },
];

export const INITIAL_MENU_ITEMS: MenuItem[] = [
  {
    id: "pizza-margherita",
    categoryId: "pizzas",
    name: "Pizza Margherita",
    description: "Molho de tomate italiano, mozzarella de búfala e manjericão fresco.",
    price: 54.9,
    prepMinutes: 22,
    available: true,
    tag: "Mais pedida",
    options: [
      { id: "borda-catupiry", name: "Borda recheada Catupiry", priceDelta: 9.0 },
      { id: "extra-mussarela", name: "Mussarela extra", priceDelta: 7.0 },
    ],
  },
  {
    id: "pizza-portuguesa",
    categoryId: "pizzas",
    name: "Pizza Portuguesa",
    description: "Presunto, ovos, cebola, azeitonas pretas, ervilha e mussarela.",
    price: 59.9,
    prepMinutes: 25,
    available: true,
    options: [
      { id: "borda-cheddar", name: "Borda recheada Cheddar", priceDelta: 9.0 },
    ],
  },
  {
    id: "smash-burger",
    categoryId: "lanches",
    name: "Smash Burger Duplo",
    description: "Dois blends 90g na chapa, cheddar inglês, cebola caramelizada e maionese da casa.",
    price: 34.9,
    prepMinutes: 15,
    available: true,
    tag: "Rápido",
    options: [
      { id: "bacon", name: "Adicional de Bacon", priceDelta: 6.0 },
      { id: "combo-fritas", name: "Combo com Batata Frita", priceDelta: 12.0 },
    ],
  },
  {
    id: "frango-sanduiche",
    categoryId: "lanches",
    name: "Crispy Chicken",
    description: "Frango empanado crocante, alface americana, picles e molho especial no brioche.",
    price: 31.9,
    prepMinutes: 14,
    available: true,
  },
  {
    id: "refri-lata",
    categoryId: "bebidas",
    name: "Refrigerante Lata 350ml",
    description: "Coca-Cola, Guaraná Antarctica ou Sprite bem gelado.",
    price: 7.5,
    prepMinutes: 2,
    available: true,
  },
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: "ord-101",
    code: "#101",
    customerName: "Mariana Silva",
    customerPhone: "(11) 98765-4321",
    deliveryType: "entrega",
    address: "Rua das Flores, 120 - Centro",
    status: "em_preparo",
    items: [
      {
        menuItemId: "pizza-margherita",
        name: "Pizza Margherita",
        quantity: 1,
        unitPrice: 54.9,
        selectedOptions: ["Borda recheada Catupiry"],
      },
      {
        menuItemId: "refri-lata",
        name: "Refrigerante Lata 350ml",
        quantity: 2,
        unitPrice: 7.5,
        selectedOptions: [],
      },
    ],
    total: 78.9,
    prepMinutes: 22,
    estimatedWaitMinutes: 28,
    createdAt: new Date(Date.now() - 12 * 60000).toISOString(),
    source: "whatsapp",
  },
  {
    id: "ord-102",
    code: "#102",
    customerName: "Carlos Eduardo",
    customerPhone: "(11) 99123-0099",
    deliveryType: "retirada",
    status: "recebido",
    items: [
      {
        menuItemId: "smash-burger",
        name: "Smash Burger Duplo",
        quantity: 2,
        unitPrice: 34.9,
        selectedOptions: ["Combo com Batata Frita"],
      },
    ],
    total: 93.8,
    prepMinutes: 15,
    estimatedWaitMinutes: 26,
    createdAt: new Date(Date.now() - 4 * 60000).toISOString(),
    source: "cardapio",
  },
];

export const INITIAL_CONVERSATIONS: Conversation[] = [
  {
    id: "conv-1",
    customerName: "Mariana Silva",
    customerPhone: "(11) 98765-4321",
    status: "ia_ativa",
    messages: [
      {
        id: "m1",
        sender: "cliente",
        text: "Oi! Quero pedir uma Pizza Margherita com borda de catupiry e 2 refris.",
        timestamp: "19:40",
      },
      {
        id: "m2",
        sender: "ia",
        text: "Olá Mariana! Pedido anotado: 1x Pizza Margherita (borda Catupiry) + 2x Refri Lata. Total R$ 78,90. Tempo estimado de fila + preparo: 28 min. Posso confirmar para entrega na Rua das Flores, 120?",
        timestamp: "19:40",
      },
      {
        id: "m3",
        sender: "cliente",
        text: "Pode sim! Obrigada.",
        timestamp: "19:41",
      },
    ],
  },
  {
    id: "conv-2",
    customerName: "João Pedro",
    customerPhone: "(11) 97777-1212",
    status: "aguardando_humano",
    messages: [
      {
        id: "m4",
        sender: "cliente",
        text: "Preciso alterar o endereço de entrega e pagar metade no Pix e metade no cartão.",
        timestamp: "19:48",
      },
      {
        id: "m5",
        sender: "ia",
        text: "Entendi! Estou transferindo seu atendimento para um atendente humano agora mesmo para ajustar o pagamento dividido.",
        timestamp: "19:48",
      },
    ],
  },
];
