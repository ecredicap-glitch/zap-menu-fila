import { createFileRoute } from "@tanstack/react-router";
import { tableNumberFromOrder } from "../../../lib/table-orders";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/orders/tracking/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!UUID.test(params.token))
          return Response.json({ error: "Pedido não encontrado." }, { status: 404 });
        try {
          const { supabaseAdmin } = await import("../../../integrations/supabase/client.server");
          const { data, error } = await supabaseAdmin
            .from("orders")
            .select(
              "*, customers(name), order_items(name_snapshot, unit_price_cents, quantity, options), establishments(name, phone)",
            )
            .eq("tracking_token", params.token)
            .maybeSingle();
          if (error) throw error;
          if (!data) return Response.json({ error: "Pedido não encontrado." }, { status: 404 });

          const first = <T>(value: T | T[] | null): T | null =>
            Array.isArray(value) ? (value[0] ?? null) : value;
          const customer = first(data.customers);
          const store = first(data.establishments);
          const tableNumber = tableNumberFromOrder(data);
          let pix: { payload: string; qrDataUrl: string } | null = null;
          if (data.payment_method === "pix_prepaid" && data.payment_status === "pending" && store) {
            const { data: pixSettings, error: pixError } = await supabaseAdmin
              .from("establishment_payment_settings")
              .select("pix_key, pix_receiver_name, pix_receiver_city")
              .eq("establishment_id", data.establishment_id)
              .maybeSingle();
            if (pixError) throw pixError;
            if (pixSettings) {
              const { createPixQr } = await import("../../../lib/pix-qr.server");
              pix = await createPixQr({
                key: pixSettings.pix_key,
                receiverName: pixSettings.pix_receiver_name,
                receiverCity: pixSettings.pix_receiver_city,
                amountCents: data.total_cents,
                txid: data.code,
              });
            }
          }
          const delivery = data as unknown as {
            delivery_fee_cents?: number | null;
            delivery_zone_name?: string | null;
          };
          const digits = (store?.phone ?? "").replace(/\D/g, "");
          const whatsappNumber =
            digits.length === 10 || digits.length === 11
              ? "55" + digits
              : /^55\d{10,11}$/.test(digits)
                ? digits
                : null;
          return Response.json(
            {
              order: {
                code: data.code,
                status: data.status,
                fulfillment: tableNumber ? "dine_in" : data.fulfillment,
                tableNumber,
                total: data.total_cents / 100,
                deliveryZone: delivery.delivery_zone_name ?? null,
                deliveryFee:
                  delivery.delivery_fee_cents == null ? null : delivery.delivery_fee_cents / 100,
                estimatedWaitMin: data.estimated_wait_min,
                estimatedWaitMax: data.estimated_wait_max,
                createdAt: data.created_at,
                customerName: customer?.name ?? "Cliente",
                storeName: store?.name ?? "Restaurante",
                paymentMethod: data.payment_method,
                paymentStatus: data.payment_status,
                pix,
                whatsappNumber,
                items: (data.order_items ?? []).map((item) => ({
                  name: item.name_snapshot,
                  unitPrice: item.unit_price_cents / 100,
                  quantity: item.quantity,
                  options: item.options,
                })),
              },
            },
            { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } },
          );
        } catch (error) {
          console.error("Failed to load order tracking", error);
          return Response.json(
            { error: "Acompanhamento temporariamente indisponível." },
            { status: 503 },
          );
        }
      },
    },
  },
});
