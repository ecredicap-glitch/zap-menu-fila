import { createFileRoute } from "@tanstack/react-router";
import { orderRuleMessage } from "../../lib/order-rules";
import { parseOrderBody, verifyTurnstileToken } from "../../lib/order-security";
import { isPaymentMethod } from "../../lib/payment-methods";
import { buildPixPayload } from "../../lib/pix";
import { validateOrderFulfillment } from "../../lib/table-orders";
import { z } from "zod";

interface OrderRequest {
  slug?: string;
  customerName?: string;
  customerPhone?: string;
  fulfillment?: "pickup" | "delivery" | "dine_in";
  tableNumber?: string;
  zoneId?: string;
  zoneName?: string;
  address?: string;
  paymentMethod?: string;
  changeForCents?: number | null;
  notes?: string;
  items?: Array<{
    menuItemId?: string;
    quantity?: number;
    selectedOptions?: string[];
    notes?: string;
  }>;
  requestId?: string;
}

const requestSchema = z.object({
  slug: z.string().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  fulfillment: z.enum(["pickup", "delivery", "dine_in"]).optional(),
  tableNumber: z.string().optional(),
  address: z.string().optional(),
  zoneId: z.string().uuid().optional(),
  zoneName: z.string().max(80).optional(),
  paymentMethod: z.string().optional(),
  changeForCents: z.number().nullable().optional(),
  notes: z.string().optional(),
  requestId: z.string().optional(),
  turnstileToken: z.string().optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().optional(),
        quantity: z.number().optional(),
        selectedOptions: z.array(z.string()).optional(),
        notes: z.string().optional(),
      }),
    )
    .optional(),
});

export const Route = createFileRoute("/api/orders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const rawBody = await request.text();
          const bodyCheck = parseOrderBody(rawBody);
          if (!bodyCheck.ok) {
            return Response.json({ error: bodyCheck.error }, { status: bodyCheck.status });
          }
          const parsed = requestSchema.safeParse(bodyCheck.data);
          if (!parsed.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
          const body = parsed.data;
          const turnstileCheck = await verifyTurnstileToken(
            body.turnstileToken,
            request.headers.get("CF-Connecting-IP"),
            process.env["TURNSTILE_SECRET_KEY"],
          );
          if (!turnstileCheck.ok) {
            return Response.json(
              { error: turnstileCheck.error },
              { status: turnstileCheck.status },
            );
          }
          let fulfillment;
          try {
            fulfillment = validateOrderFulfillment(body.fulfillment, body.tableNumber);
          } catch (error) {
            return Response.json(
              { error: error instanceof Error ? error.message : "Mesa inválida." },
              { status: 400 },
            );
          }
          if (
            !body.slug ||
            !body.customerName ||
            !body.customerPhone ||
            !Array.isArray(body.items) ||
            !body.requestId
          ) {
            return Response.json({ error: "Preencha os dados do pedido." }, { status: 400 });
          }
          if (
            !/^[a-z0-9-]{1,120}$/.test(body.slug) ||
            body.items.length < 1 ||
            body.items.length > 30 ||
            !/^[0-9a-f-]{36}$/i.test(body.requestId)
          ) {
            return Response.json({ error: "Pedido inválido." }, { status: 400 });
          }

          if (
            !isPaymentMethod(body.paymentMethod) ||
            (body.notes?.length ?? 0) > 500 ||
            body.items.some(
              (item) =>
                !item.menuItemId ||
                !Number.isInteger(item.quantity) ||
                (item.quantity ?? 0) < 1 ||
                (item.quantity ?? 0) > 50 ||
                (item.notes?.length ?? 0) > 200,
            ) ||
            (body.changeForCents != null &&
              (body.paymentMethod !== "cash" ||
                !Number.isSafeInteger(body.changeForCents) ||
                body.changeForCents <= 0))
          ) {
            return Response.json(
              { error: "Confira o pagamento e as observações." },
              { status: 400 },
            );
          }
          const { supabaseAdmin } = await import("../../integrations/supabase/client.server");
          const { data: store, error: storeError } = await supabaseAdmin
            .from("establishments")
            .select("id, accepted_payment_methods")
            .eq("slug", body.slug)
            .eq("is_active", true)
            .maybeSingle();
          if (storeError) throw storeError;
          if (!store) return Response.json({ error: "Loja não encontrada." }, { status: 404 });
          if (!store.accepted_payment_methods.includes(body.paymentMethod)) {
            return Response.json(
              { error: "Forma de pagamento indisponível nesta loja." },
              { status: 400 },
            );
          }
          if (body.paymentMethod === "pix_prepaid") {
            const { data: pixSettings, error: pixError } = await supabaseAdmin
              .from("establishment_payment_settings")
              .select("pix_key, pix_receiver_name, pix_receiver_city")
              .eq("establishment_id", store.id)
              .maybeSingle();
            if (pixError) throw pixError;
            try {
              buildPixPayload({
                key: pixSettings?.pix_key ?? "",
                receiverName: pixSettings?.pix_receiver_name ?? "",
                receiverCity: pixSettings?.pix_receiver_city ?? "",
                amountCents: 1,
                txid: "validacao",
              });
            } catch {
              return Response.json(
                { error: "Pix agora não está configurado nesta loja." },
                { status: 400 },
              );
            }
          }
          const rpcClient = supabaseAdmin as unknown as {
            rpc: (
              name: string,
              args: Record<string, unknown>,
            ) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
          };
          const orderArgs = {
            p_slug: body.slug,
            p_customer_name: body.customerName.trim(),
            p_customer_phone: body.customerPhone.trim(),
            p_fulfillment: fulfillment.fulfillment,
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
            p_idempotency_key: `${fulfillment.tableNumber ? "table" : "web"}:${body.requestId}`,
            p_conversation_id: null,
          };
          const tableArgs = {
            p_slug: orderArgs.p_slug,
            p_customer_name: orderArgs.p_customer_name,
            p_customer_phone: orderArgs.p_customer_phone,
            p_items: orderArgs.p_items,
            p_table_number: fulfillment.tableNumber,
            p_idempotency_key: orderArgs.p_idempotency_key,
            p_payment_method: orderArgs.p_payment_method,
            p_change_for_cents: orderArgs.p_change_for_cents,
            p_notes: orderArgs.p_notes,
          };
          const zoneName = body.zoneName?.trim();
          const useZone =
            fulfillment.fulfillment === "delivery" && Boolean(body.zoneId || zoneName);
          const zoneArgs = {
            p_slug: orderArgs.p_slug,
            p_customer_name: orderArgs.p_customer_name,
            p_customer_phone: orderArgs.p_customer_phone,
            p_delivery_address: orderArgs.p_delivery_address,
            p_items: orderArgs.p_items,
            p_zone_id: body.zoneId ?? null,
            p_zone_name: zoneName || null,
            p_idempotency_key: orderArgs.p_idempotency_key,
            p_payment_method: orderArgs.p_payment_method,
            p_change_for_cents: orderArgs.p_change_for_cents,
            p_notes: orderArgs.p_notes,
          };
          const { data, error } = fulfillment.tableNumber
            ? await rpcClient.rpc("create_table_order", tableArgs)
            : useZone
              ? await rpcClient.rpc("create_delivery_order", zoneArgs)
              : await rpcClient.rpc("create_customer_order", orderArgs);
          if (error) {
            const ruleMessage = orderRuleMessage(error.code);
            if (ruleMessage) return Response.json({ error: ruleMessage }, { status: 409 });
            if (fulfillment.tableNumber && (error.code === "PGRST202" || error.code === "42883")) {
              return Response.json(
                {
                  error:
                    "Pedidos por mesa ainda não estão ativados nesta loja. Chame a equipe para pedir.",
                },
                { status: 503 },
              );
            }
            const notFound = error.code === "P0002";
            return Response.json(
              {
                error: notFound
                  ? "Loja não encontrada ou indisponível."
                  : "Não foi possível confirmar o pedido. Confira os itens e tente novamente.",
              },
              { status: notFound ? 404 : 400 },
            );
          }
          return Response.json(
            { order: data },
            { status: 201, headers: { "Cache-Control": "no-store" } },
          );
        } catch (error) {
          console.error("Failed to create customer order", error);
          return Response.json(
            { error: "Serviço de pedidos temporariamente indisponível." },
            { status: 503 },
          );
        }
      },
    },
  },
});
