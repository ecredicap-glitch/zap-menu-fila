import { createFileRoute } from "@tanstack/react-router";

interface OrderRequest {
  slug?: string;
  customerName?: string;
  customerPhone?: string;
  fulfillment?: "pickup" | "delivery";
  address?: string;
  items?: Array<{ menuItemId?: string; quantity?: number; selectedOptions?: string[] }>;
  requestId?: string;
}

export const Route = createFileRoute("/api/orders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const size = Number(request.headers.get("content-length") ?? 0);
          if (size > 32_000) return Response.json({ error: "Pedido muito grande." }, { status: 413 });
          const body = await request.json() as OrderRequest;
          if (!body.slug || !body.customerName || !body.customerPhone || !Array.isArray(body.items) || !body.requestId) {
            return Response.json({ error: "Preencha os dados do pedido." }, { status: 400 });
          }
          if (!/^[a-z0-9-]{1,120}$/.test(body.slug) || body.items.length < 1 || body.items.length > 30 || !/^[0-9a-f-]{36}$/i.test(body.requestId)) {
            return Response.json({ error: "Pedido inválido." }, { status: 400 });
          }

          const rpcClient = (await import("../../integrations/supabase/client.server")).supabaseAdmin as unknown as {
            rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
          };
          const { data, error } = await rpcClient.rpc("create_customer_order", {
            p_slug: body.slug,
            p_customer_name: body.customerName.trim(),
            p_customer_phone: body.customerPhone.trim(),
            p_fulfillment: body.fulfillment ?? "delivery",
            p_delivery_address: body.address?.trim() || null,
            p_items: body.items.map((item) => ({
              menu_item_id: item.menuItemId,
              quantity: item.quantity,
              options: item.selectedOptions ?? [],
            })),
            p_channel: "digital",
            p_idempotency_key: `web:${body.requestId}`,
            p_conversation_id: null,
          });
          if (error) {
            const notFound = error.code === "P0002";
            return Response.json({ error: notFound ? "Loja não encontrada ou indisponível." : "Não foi possível confirmar o pedido. Confira os itens e tente novamente." }, { status: notFound ? 404 : 400 });
          }
          return Response.json({ order: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
        } catch (error) {
          console.error("Failed to create customer order", error);
          return Response.json({ error: "Serviço de pedidos temporariamente indisponível." }, { status: 503 });
        }
      },
    },
  },
});
