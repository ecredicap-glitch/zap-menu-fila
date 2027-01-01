import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({}),
  useNavigate: () => navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("../components/theme-toggle", () => ({ ThemeToggle: () => null }));

import { CardapioPage } from "./cardapio";

afterEach(() => vi.unstubAllGlobals());

describe("cardápio comercial", () => {
  it("pede o link da loja quando nenhum slug é informado", () => {
    render(<CardapioPage />);
    expect(screen.getByText("Abra o cardápio da loja")).toBeInTheDocument();
  });

  it("mostra estado vazio quando a loja não tem produtos", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ store: { name: "Loja piloto" }, categories: [], items: [] }),
      }),
    );
    render(<CardapioPage storeSlug="loja-piloto" />);
    expect(
      await screen.findByText("Nenhum produto disponível nesta categoria."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Pizza Margherita")).not.toBeInTheDocument();
  });

  it("mostra erro quando o cardápio não pode ser carregado", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Loja não encontrada." }),
      }),
    );
    render(<CardapioPage storeSlug="loja-inexistente" />);
    expect(await screen.findByText("Loja não encontrada.")).toBeInTheDocument();
  });

  it("envia o pedido da loja e abre o acompanhamento retornado", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          store: { name: "Loja piloto", accepted_payment_methods: ["cash"] },
          categories: [{ id: "cat", name: "Bebidas" }],
          items: [
            {
              id: "item",
              categoryId: "cat",
              name: "Suco",
              description: "Natural",
              price: 8,
              prepMinutes: 5,
              available: true,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ order: { tracking_token: "token-piloto" } }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<CardapioPage storeSlug="loja-piloto" />);
    fireEvent.click(await screen.findByRole("button", { name: "Adicionar" }));
    fireEvent.change(screen.getByPlaceholderText("Ex: Ana Paula"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByPlaceholderText("(11) 99999-9999"), {
      target: { value: "11999999999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Retirada" }));
    fireEvent.click(screen.getByRole("button", { name: "Finalizar pedido" }));
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: "/acompanhar",
        search: { token: "token-piloto", code: "" },
      }),
    );
    const [, request] = fetchMock.mock.calls[1]!;
    expect(fetchMock.mock.calls[1]![0]).toBe("/api/orders");
    expect(JSON.parse(request.body)).toMatchObject({
      slug: "loja-piloto",
      fulfillment: "pickup",
      items: [{ menuItemId: "item", quantity: 1 }],
    });
  });

  const storeResponse = (ordering: object) => ({
    ok: true,
    json: async () => ({
      store: { name: "Loja piloto", accepted_payment_methods: ["cash"] },
      ordering,
      categories: [{ id: "cat", name: "Bebidas" }],
      items: [
        {
          id: "item",
          categoryId: "cat",
          name: "Suco",
          description: "Natural",
          price: 8,
          prepMinutes: 5,
          available: true,
        },
      ],
    }),
  });

  it("soma a taxa do bairro e envia o bairro escolhido", async () => {
    const zoneId = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(storeResponse({ zones: [{ id: zoneId, name: "Centro", fee: 7 }] }))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ order: { tracking_token: "token" } }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<CardapioPage storeSlug="loja-piloto" />);
    fireEvent.click(await screen.findByRole("button", { name: "Adicionar" }));
    fireEvent.change(screen.getByPlaceholderText("Ex: Ana Paula"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByPlaceholderText("(11) 99999-9999"), {
      target: { value: "11999999999" },
    });
    fireEvent.change(screen.getByPlaceholderText("Rua, número e bairro"), {
      target: { value: "Rua A, 10" },
    });
    fireEvent.change(screen.getByLabelText("Bairro"), { target: { value: zoneId } });
    expect(screen.getAllByText("R$ 15.00").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Finalizar pedido" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toMatchObject({
      fulfillment: "delivery",
      zoneId,
    });
  });

  it("não deixa enviar pedido com a loja pausada", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(storeResponse({ acceptsOrders: false })));
    render(<CardapioPage storeSlug="loja-piloto" />);
    expect(await screen.findByText(/Estamos fechados/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finalizar pedido" })).toBeDisabled();
  });
});
