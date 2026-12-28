import { createFileRoute } from "@tanstack/react-router";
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
  address?: string;
  paymentMethod?: string;
  changeForCents?: number | null;
  notes?: string;
  items?: Array<{ menuItemId?: string; quantity?: number; selectedOptions?: string[]; notes?: string }>;
  requestId?: string;
}

const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, limit = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateLimitBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

const requestSchema = z.object({
  slug: z.string().optional(), customerName: z.string().optional(), customerPhone: z.string().optional(),
  fulfillment: z.enum(["pickup", "delivery", "dine_in"]).optional(), tableNumber: z.string().optional(),
  address: z.string().optional(), paymentMethod: z.string().optional(), changeForCents: z.number().nullable().optional(),
  notes: z.string().optional(), requestId: z.string().optional(), turnstileToken: z.string().optional(),
  items: z.array(z.object({ menuItemId: z.string().optional(), quantity: z.number().optional(),
    selectedOptions: z.array(z.string()).optional(), notes: z.string().optional() })).optional(),
});

export const Route = createFileRoute("/api/orders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const rawBody = await request.text();
          if (new TextEncoder().encode(rawBody).length > 32_000) {
            return Response.json({ error: "Pedido muito grande." }, { status: 413 });
          }
          let jsonBody: unknown = null;
          try { jsonBody = JSON.parse(rawBody); } catch { jsonBody = null; }
          const parsed = requestSchema.safeParse(jsonBody);
          if (!parsed.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
          const body = parsed.data;
          const clientIp = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
          if (!checkRateLimit(`${clientIp}:${body.slug ?? "unknown"}`)) {
            return Response.json({ error: "Muitas tentativas. Aguarde um minuto e tente novamente." }, { status: 429 });
          }
          const turnstileSecret = process.env["TURNSTILE_SECRET_KEY"];
          if (!turnstileSecret) {
            console.warn("TURNSTILE_SECRET_KEY not configured; skipping Turnstile verification");
          } else {
            if (!body.turnstileToken) {
              return Response.json({ error: "Verificação de segurança obrigatória." }, { status: 400 });
            }
            const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({ secret: turnstileSecret, response: body.turnstileToken, remoteip: clientIp }),
            });
            const verifyData = (await verifyRes.json().catch(() => null)) as { success?: boolean } | null;
            if (!verifyData?.success) {
              return Response.json({ error: "Falha na verificação de segurança." }, { status: 403 });
            }
          }
          let fulfillment;
          try { fulfillment = validateOrderFulfillment(body.fulfillment, body.tableNumber); }
          catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Mesa inválida." }, { status: 400 }); }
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
            .select("id, accepted_payment_methods")
            .eq("slug", body.slug).eq("is_active", true).maybeSingle();
          if (storeError) throw storeError;
          if (!store) return Response.json({ error: "Loja não encontrada." }, { status: 404 });
          if (!store.accepted_payment_methods.includes(body.paymentMethod)) {
            return Response.json({ error: "Forma de pagamento indisponível nesta loja." }, { status: 400 });
          }
          if (body.paymentMethod === "pix_prepaid") {
            const { data: pixSettings, error: pixError } = await supabaseAdmin
              .from("establishment_payment_settings")
              .select("pix_key, pix_receiver_name, pix_receiver_city")
              .eq("establishment_id", store.id)
              .maybeSingle();
            if (pixError) throw pixError;
            try {
              buildPixPayload({ key: pixSettings?.pix_key ?? "", receiverName: pixSettings?.pix_receiver_name ?? "",
                receiverCity: pixSettings?.pix_receiver_city ?? "", amountCents: 1, txid: "validacao" });
            } catch {
              return Response.json({ error: "Pix agora não está configurado nesta loja." }, { status: 400 });
            }
          }
          const rpcClient = supabaseAdmin as unknown as {
            rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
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
            p_slug: orderArgs.p_slug, p_customer_name: orderArgs.p_customer_name, p_customer_phone: orderArgs.p_customer_phone,
            p_items: orderArgs.p_items, p_table_number: fulfillment.tableNumber,
            p_idempotency_key: orderArgs.p_idempotency_key, p_payment_method: orderArgs.p_payment_method,
            p_change_for_cents: orderArgs.p_change_for_cents, p_notes: orderArgs.p_notes,
          };
          const { data, error } = await rpcClient.rpc(fulfillment.tableNumber ? "create_table_order" : "create_customer_order",
            fulfillment.tableNumber ? tableArgs : orderArgs);
          if (error) {
            if (fulfillment.tableNumber && (error.code === "PGRST202" || error.code === "42883")) {
              return Response.json({ error: "Pedidos por mesa ainda não estão ativados nesta loja. Chame a equipe para pedir." }, { status: 503 });
            }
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
