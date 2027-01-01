import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/store/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { createPublicServerClient } =
            await import("../../integrations/supabase/public.server");
          const supabasePublic = createPublicServerClient();
          const { data: store, error: storeError } = await supabasePublic
            .from("establishments")
            .select(
              "id, name, slug, description, phone, address, opening_hours, accepted_payment_methods",
            )
            .eq("slug", params.slug)
            .eq("is_active", true)
            .maybeSingle();

          if (storeError) throw storeError;
          if (!store) return Response.json({ error: "Loja não encontrada." }, { status: 404 });

          const [
            { data: categories, error: categoriesError },
            { data: items, error: itemsError },
            { data: options, error: optionsError },
          ] = await Promise.all([
            supabasePublic
              .from("categories")
              .select("id, name, sort_order")
              .eq("establishment_id", store.id)
              .eq("is_active", true)
              .order("sort_order"),
            supabasePublic
              .from("menu_items")
              .select(
                "id, category_id, name, description, price_cents, preparation_minutes, is_active, is_featured, image_url, sort_order",
              )
              .eq("establishment_id", store.id)
              .eq("is_active", true)
              .order("sort_order"),
            supabasePublic
              .from("item_options")
              .select("id, menu_item_id, name, price_cents")
              .eq("establishment_id", store.id)
              .eq("is_active", true),
          ]);

          if (categoriesError) throw categoriesError;
          if (itemsError) throw itemsError;
          if (optionsError) throw optionsError;

          // Consultas separadas: sem a migration 0023 o cardápio continua funcionando.
          const db = supabasePublic as unknown as import("@supabase/supabase-js").SupabaseClient;
          const [settingsResult, zonesResult] = await Promise.all([
            db
              .from("establishments")
              .select("accepts_orders, delivery_allow_unlisted, timezone")
              .eq("id", store.id)
              .maybeSingle(),
            db
              .from("delivery_zones")
              .select("id, name, fee_cents")
              .eq("establishment_id", store.id)
              .eq("is_active", true)
              .order("name"),
          ]);
          const settings = settingsResult.data;
          const categoryIds = new Set((categories ?? []).map((category) => category.id));

          return Response.json(
            {
              store,
              ordering: {
                acceptsOrders: settings?.accepts_orders ?? true,
                timezone: settings?.timezone ?? "America/Sao_Paulo",
                // Os horários só são cobrados depois da migration.
                openingHours: settings ? store.opening_hours : {},
                allowUnlisted: settings?.delivery_allow_unlisted ?? false,
                zones: (zonesResult.data ?? []).map((zone) => ({
                  id: zone.id,
                  name: zone.name,
                  fee: zone.fee_cents / 100,
                })),
              },
              categories: (categories ?? []).map((category) => ({
                id: category.id,
                name: category.name,
              })),
              items: (items ?? [])
                .filter((item) => categoryIds.has(item.category_id))
                .map((item) => ({
                  id: item.id,
                  categoryId: item.category_id,
                  name: item.name,
                  description: item.description,
                  price: item.price_cents / 100,
                  prepMinutes: item.preparation_minutes,
                  available: item.is_active,
                  tag: item.is_featured ? "Destaque" : undefined,
                  imageUrl: item.image_url,
                  options: (options ?? [])
                    .filter((option) => option.menu_item_id === item.id)
                    .map((option) => ({
                      id: option.id,
                      name: option.name,
                      priceDelta: option.price_cents / 100,
                    })),
                })),
            },
            { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } },
          );
        } catch (error) {
          console.error("Failed to load public store menu", error);
          return Response.json(
            { error: "Não foi possível carregar o cardápio agora." },
            { status: 503 },
          );
        }
      },
    },
  },
});
