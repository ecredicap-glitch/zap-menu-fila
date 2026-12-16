import { createFileRoute } from "@tanstack/react-router";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/orders/tracking/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!UUID.test(params.token)) return Response.json({ error: "Pedido não encontrado." }, { status: 404 });
        try {
          const { supabaseAdmin } = await import("../../../integrations/supabase/client.server");
          const { data, error } = await supabaseAdmin
            .from("orders")
            .select("id, code, tracking_token, status, fulfillment, total_cents, preparation_minutes, estimated_wait_min, estimated_wait_max, created_at, customers(name), order_items(name_snapshot, unit_price_cents, quantity, options), establishments(name)")
            .eq("tracking_token", params.token)
            .maybeSingle();
          if (error) throw error;
          if (!data) return Response.json({ error: "Pedido não encontrado." }, { status: 404 });

          const first = <T,>(value: T | T[] | null): T | null => Array.isArray(value) ? value[0] ?? null : value;
          const customer = first(data.customers);
          const store = first(data.establishments);
          return Response.json({
            order: {
              code: data.code,
              status: data.status,
              fulfillment: data.fulfillment,
              total: data.total_cents / 100,
              estimatedWaitMin: data.estimated_wait_min,
              estimatedWaitMax: data.estimated_wait_max,
              createdAt: data.created_at,
              customerName: customer?.name ?? "Cliente",
              storeName: store?.name ?? "Restaurante",
              items: (data.order_items ?? []).map((item) => ({
                name: item.name_snapshot,
                unitPrice: item.unit_price_cents / 100,
                quantity: item.quantity,
                options: item.options,
              })),
            },
          }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
        } catch (error) {
          console.error("Failed to load order tracking", error);
          return Response.json({ error: "Acompanhamento temporariamente indisponível." }, { status: 503 });
        }
      },
    },
  },
});
