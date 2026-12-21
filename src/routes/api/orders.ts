import { createFileRoute } from "@tanstack/react-router";
import { isPaymentMethod } from "../../lib/payment-methods";
import { buildPixPayload } from "../../lib/pix";

interface OrderRequest {
  slug?: string;
  customerName?: string;
  customerPhone?: string;
  fulfillment?: "pickup" | "delivery";
  address?: string;
  paymentMethod?: string;
  changeForCents?: number | null;
  notes?: string;
  items?: Array<{ menuItemId?: string; quantity?: number; selectedOptions?: string[]; notes?: string }>;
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

          if (!isPaymentMethod(body.paymentMethod) || (body.notes?.length ?? 0) > 500 ||
              body.items.some((item) => !item.menuItemId || !Number.isInteger(item.quantity) ||
                (item.quantity ?? 0) < 1 || (item.quantity ?? 0) > 50 || (item.notes?.length ?? 0) > 200) ||
              (body.changeForCents != null && (body.paymentMethod !== "cash" ||
                !Number.isSafeInteger(body.changeForCents) || body.changeForCents <= 0))) {
            return Response.json({ error: "Confira o pagamento e as observações." }, { status: 400 });
          }
          const { supabaseAdmin } = await import("../../integrations/supabase/client.server");
          const { data: store, error: storeError } = await supabaseAdmin.from("establishments")
            .select("accepted_payment_methods, pix_key, pix_receiver_name, pix_receiver_city")
            .eq("slug", body.slug).eq("is_active", true).maybeSingle();
          if (storeError) throw storeError;
          if (!store) return Response.json({ error: "Loja não encontrada." }, { status: 404 });
          if (!store.accepted_payment_methods.includes(body.paymentMethod)) {
            return Response.json({ error: "Forma de pagamento indisponível nesta loja." }, { status: 400 });
          }
          if (body.paymentMethod === "pix_prepaid") {
            try {
              buildPixPayload({ key: store.pix_key ?? "", receiverName: store.pix_receiver_name ?? "",
                receiverCity: store.pix_receiver_city ?? "", amountCents: 1, txid: "validacao" });
            } catch {
              return Response.json({ error: "Pix agora não está configurado nesta loja." }, { status: 400 });
            }
          }
          const rpcClient = supabaseAdmin as unknown as {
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
              notes: item.notes?.trim() || null,
            })),
            p_payment_method: body.paymentMethod,
            p_change_for_cents: body.changeForCents ?? null,
            p_notes: body.notes?.trim() || null,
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
