import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "../integrations/supabase/client";
import type { Database } from "../integrations/supabase/types";
import { parseReaisToCents } from "../lib/payment-methods";

type Tables = Database["public"]["Tables"];
type Category = Pick<Tables["categories"]["Row"], "id" | "name" | "is_active" | "sort_order">;
type Item = Pick<
  Tables["menu_items"]["Row"],
  | "id"
  | "category_id"
  | "name"
  | "description"
  | "price_cents"
  | "preparation_minutes"
  | "is_active"
>;
type Option = Pick<Tables["item_options"]["Row"], "id" | "menu_item_id" | "name" | "price_cents">;

type Draft = {
  id: string | null;
  category_id: string;
  name: string;
  description: string;
  price: string;
  minutes: string;
};

const SAVE_ERROR = "Não foi possível salvar. Confira os dados; apenas o dono pode editar.";
const money = (cents: number) => `R$ ${(cents / 100).toFixed(2)}`;

export function MenuEditor({ establishmentId }: { establishmentId: string }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [categoryResult, itemResult, optionResult] = await Promise.all([
      supabase
        .from("categories")
        .select("id, name, is_active, sort_order")
        .eq("establishment_id", establishmentId)
        .order("sort_order"),
      supabase
        .from("menu_items")
        .select("id, category_id, name, description, price_cents, preparation_minutes, is_active")
        .eq("establishment_id", establishmentId)
        .order("sort_order"),
      supabase
        .from("item_options")
        .select("id, menu_item_id, name, price_cents")
        .eq("establishment_id", establishmentId)
        .eq("is_active", true)
        .order("created_at"),
    ]);
    const error = categoryResult.error ?? itemResult.error ?? optionResult.error;
    if (error) throw error;
    setCategories(categoryResult.data ?? []);
    setItems(itemResult.data ?? []);
    setOptions(optionResult.data ?? []);
  }, [establishmentId]);

  useEffect(() => {
    if (!establishmentId) return;
    void load().catch(() => setNotice("Não foi possível carregar o cardápio."));
  }, [establishmentId, load]);

  // A RLS ignora em silêncio quem não é dono: por isso exigimos a linha de volta.
  const save = async (request: PromiseLike<{ data: unknown[] | null; error: unknown }>) => {
    setSaving(true);
    const { data, error } = await request;
    const ok = !error && Boolean(data?.length);
    setNotice(ok ? "Salvo." : SAVE_ERROR);
    if (ok) await load().catch(() => setNotice("Salvo, mas não foi possível recarregar."));
    setSaving(false);
    return ok;
  };

  const addCategory = () => {
    const name = window.prompt("Nome da nova categoria")?.trim();
    if (!name) return;
    void save(
      supabase
        .from("categories")
        .insert({ establishment_id: establishmentId, name, sort_order: categories.length })
        .select("id"),
    );
  };

  const renameCategory = (category: Category) => {
    const name = window.prompt("Nome da categoria", category.name)?.trim();
    if (!name) return;
    void save(supabase.from("categories").update({ name }).eq("id", category.id).select("id"));
  };

  const newDraft = (): Draft => ({
    id: null,
    category_id: categories[0]?.id ?? "",
    name: "",
    description: "",
    price: "",
    minutes: "20",
  });

  const saveItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const price = parseReaisToCents(draft.price);
    const minutes = Number(draft.minutes);
    if (!price || !Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      setNotice("Informe um preço maior que zero e o preparo entre 1 e 180 minutos.");
      return;
    }
    const values = {
      category_id: draft.category_id,
      name: draft.name.trim(),
      description: draft.description.trim(),
      price_cents: price,
      preparation_minutes: minutes,
    };
    const ok = await save(
      draft.id
        ? supabase.from("menu_items").update(values).eq("id", draft.id).select("id")
        : supabase
            .from("menu_items")
            .insert({ ...values, establishment_id: establishmentId, sort_order: items.length })
            .select("id"),
    );
    if (ok) setDraft(null);
  };

  const editOption = (itemId: string, option?: Option) => {
    const name = window.prompt("Nome do adicional", option?.name ?? "")?.trim();
    if (!name) return;
    const typed = window.prompt(
      "Preço do adicional (R$)",
      option ? (option.price_cents / 100).toFixed(2) : "0",
    );
    if (typed === null) return;
    const price = parseReaisToCents(typed);
    const repeated = options.some(
      (entry) => entry.menu_item_id === itemId && entry.id !== option?.id && entry.name === name,
    );
    if (price === null || repeated) {
      setNotice(repeated ? "Este produto já tem um adicional com esse nome." : "Valor inválido.");
      return;
    }
    const values = { name, price_cents: price };
    void save(
      option
        ? supabase.from("item_options").update(values).eq("id", option.id).select("id")
        : supabase
            .from("item_options")
            .insert({ ...values, establishment_id: establishmentId, menu_item_id: itemId })
            .select("id"),
    );
  };

  const field = (key: keyof Draft, value: string) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  const itemForm = draft && (
    <form onSubmit={saveItem} className="fp-card grid gap-3 p-5 sm:grid-cols-2">
      <h3 className="text-lg font-bold sm:col-span-2">
        {draft.id ? "Editar produto" : "Novo produto"}
      </h3>
      <label className="text-sm">
        Nome
        <input
          required
          minLength={2}
          maxLength={120}
          className="fp-input"
          value={draft.name}
          onChange={(event) => field("name", event.target.value)}
        />
      </label>
      <label className="text-sm">
        Categoria
        <select
          required
          className="fp-input"
          value={draft.category_id}
          onChange={(event) => field("category_id", event.target.value)}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm sm:col-span-2">
        Descrição
        <textarea
          maxLength={500}
          className="fp-input"
          value={draft.description}
          onChange={(event) => field("description", event.target.value)}
        />
      </label>
      <label className="text-sm">
        Preço (R$)
        <input
          required
          inputMode="decimal"
          className="fp-input"
          value={draft.price}
          onChange={(event) => field("price", event.target.value)}
        />
      </label>
      <label className="text-sm">
        Preparo (minutos)
        <input
          required
          type="number"
          min={1}
          max={180}
          className="fp-input"
          value={draft.minutes}
          onChange={(event) => field("minutes", event.target.value)}
        />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={saving} className="fp-button-primary">
          {saving ? "Salvando" : "Salvar produto"}
        </button>
        <button type="button" className="fp-button-secondary" onClick={() => setDraft(null)}>
          Cancelar
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-extrabold">Cardápio</h3>
        <div className="flex gap-2">
          <button type="button" className="fp-button-secondary" onClick={addCategory}>
            Nova categoria
          </button>
          <button
            type="button"
            className="fp-button-primary"
            disabled={!categories.length}
            onClick={() => setDraft(newDraft())}
          >
            Novo produto
          </button>
        </div>
      </div>
      {notice && (
        <p role="status" className="fp-card p-4 text-sm font-semibold">
          {notice}
        </p>
      )}
      {itemForm}
      {categories.map((category) => (
        <section key={category.id} className="fp-card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="min-w-0 flex-1 text-base font-extrabold">
              {category.name}
              {!category.is_active && " (oculta)"}
            </h4>
            <button
              type="button"
              className="fp-button-secondary"
              onClick={() => renameCategory(category)}
            >
              Renomear
            </button>
            <button
              type="button"
              className="fp-button-secondary"
              onClick={() =>
                void save(
                  supabase
                    .from("categories")
                    .update({ is_active: !category.is_active })
                    .eq("id", category.id)
                    .select("id"),
                )
              }
            >
              {category.is_active ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          <ul className="mt-3 divide-y divide-luxury-border-subtle">
            {items
              .filter((item) => item.category_id === category.id)
              .map((item) => (
                <li key={item.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold">{item.name}</p>
                      <p className="text-xs text-luxury-text-body">
                        {money(item.price_cents)} · preparo ~{item.preparation_minutes} min
                      </p>
                    </div>
                    <button
                      type="button"
                      className="fp-button-secondary"
                      onClick={() =>
                        setDraft({
                          id: item.id,
                          category_id: item.category_id,
                          name: item.name,
                          description: item.description,
                          price: (item.price_cents / 100).toFixed(2),
                          minutes: String(item.preparation_minutes),
                        })
                      }
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="fp-button-secondary"
                      onClick={() =>
                        void save(
                          supabase
                            .from("menu_items")
                            .update({ is_active: !item.is_active })
                            .eq("id", item.id)
                            .select("id"),
                        )
                      }
                    >
                      {item.is_active ? "Disponível" : "Pausado"}
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {options
                      .filter((option) => option.menu_item_id === item.id)
                      .map((option) => (
                        <span key={option.id} className="rounded-md bg-luxury-surface-base p-2">
                          <button type="button" onClick={() => editOption(item.id, option)}>
                            {option.name} (+{money(option.price_cents)})
                          </button>
                          <button
                            type="button"
                            className="ml-2 font-bold"
                            aria-label={`Remover adicional ${option.name}`}
                            onClick={() =>
                              void save(
                                supabase
                                  .from("item_options")
                                  .update({ is_active: false })
                                  .eq("id", option.id)
                                  .select("id"),
                              )
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    <button
                      type="button"
                      className="font-bold text-luxury-accent"
                      onClick={() => editOption(item.id)}
                    >
                      + adicional
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
