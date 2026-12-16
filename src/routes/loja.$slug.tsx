import { createFileRoute } from "@tanstack/react-router";
import { CardapioPage } from "./cardapio";

export const Route = createFileRoute("/loja/$slug")({
  component: StoreMenuPage,
});

function StoreMenuPage() {
  const { slug } = Route.useParams();
  return <CardapioPage storeSlug={slug} />;
}
