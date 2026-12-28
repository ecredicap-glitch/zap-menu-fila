import { createFileRoute } from "@tanstack/react-router";
import { CardapioPage } from "./cardapio";
import { parseTableNumber } from "../lib/table-orders";

export const Route = createFileRoute("/loja/$slug")({
  validateSearch: (search: Record<string, unknown>): { mesa?: string; table?: string } => ({
    ...(typeof search["mesa"] === "string" ? { mesa: search["mesa"] } : {}),
    ...(typeof search["table"] === "string" ? { table: search["table"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Cardápio da loja — FilaPronta" },
      {
        name: "description",
        content: "Escolha seus pratos e peça para entrega, retirada ou consumo na mesa.",
      },
      { property: "og:title", content: "Cardápio da loja — FilaPronta" },
      { property: "og:description", content: "Escolha seus pratos e acompanhe o pedido." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StoreMenuPage,
});

function StoreMenuPage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const rawTable = search.mesa ?? search.table;
  const tableNumber = parseTableNumber(rawTable);
  return (
    <CardapioPage
      storeSlug={slug}
      tableNumber={tableNumber}
      invalidTable={rawTable !== undefined && !tableNumber}
    />
  );
}
