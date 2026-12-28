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

          return Response.json(
            {
              store,
              categories: (categories ?? []).map((category) => ({
                id: category.id,
                name: category.name,
              })),
              items: (items ?? []).map((item) => ({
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
