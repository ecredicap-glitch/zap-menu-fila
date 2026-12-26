import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ChefHat, Store } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ThemeToggle } from "../components/theme-toggle";
import { supabase } from "../integrations/supabase/client";
import { authErrorMessage, onboardingErrorMessage } from "../lib/auth-errors";

export const Route = createFileRoute("/configurar-loja")({ component: StoreSetupPage });

function StoreSetupPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [canConfigure, setCanConfigure] = useState(false);
  const [checkVersion, setCheckVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"pizzeria" | "snack_bar">("pizzeria");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState("Mais pedidos");
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");

  useEffect(() => {
    let active = true;
    const checkAccess = async () => {
      setChecking(true);
      setCanConfigure(false);
      setError("");
      try {
        const { data, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!active) return;
        if (!data.user) {
          await navigate({ to: "/login" });
          return;
        }
        const { data: memberships, error: membershipError } = await supabase
          .from("establishment_members")
          .select("establishment_id")
          .eq("user_id", data.user.id)
          .limit(1);
        if (membershipError) throw membershipError;
        if (!active) return;
        if (memberships?.length) {
          await navigate({ to: "/painel" });
          return;
        }
        setCanConfigure(true);
      } catch (cause) {
        if (active) setError(authErrorMessage(cause));
      } finally {
        if (active) setChecking(false);
      }
    };
    void checkAccess();
    return () => {
      active = false;
    };
  }, [navigate, checkVersion]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sua sessão expirou. Entre novamente.");
      const { data: establishmentId, error: createError } = await supabase.rpc(
        "create_establishment_with_menu",
        {
          p_name: name.trim(),
          p_kind: kind,
          p_description: description.trim(),
          p_phone: phone.trim(),
          p_address: address.trim(),
          p_category_name: category.trim(),
          ...(itemName.trim()
            ? {
                p_item_name: itemName.trim(),
                p_item_price_cents: Math.round(Number(itemPrice) * 100),
              }
            : {}),
          p_item_preparation_minutes: 20,
        },
      );
      if (createError || !establishmentId)
        throw createError ?? new Error("Não consegui criar a loja.");
      await navigate({ to: "/painel" });
    } catch (cause) {
      setError(onboardingErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if (checking)
    return (
      <div className="fp-page grid min-h-screen place-items-center text-sm font-bold text-luxury-text-body">
        Verificando acesso...
      </div>
    );

  return (
    <div className="fp-page min-h-screen px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <header className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <span className="fp-brand-mark">FP</span>
            <span className="fp-brand-name">FilaPronta</span>
          </Link>
          <ThemeToggle compact />
        </header>
        <main className="mt-9 sm:mt-14">
          <p className="fp-kicker">Primeiro acesso</p>
          <h1 className="mt-2 text-3xl font-black tracking-[-0.06em] sm:text-4xl">
            Configure sua loja
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-luxury-text-body">
            Essas informações criam o link público e a primeira categoria do cardápio. Você poderá
            completar o catálogo depois.
          </p>

          <form onSubmit={handleSubmit} className="fp-card mt-7 space-y-6 p-5 sm:p-8">
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <Store className="h-4 w-4 text-luxury-accent" /> Dados da loja
              </div>
              <label className="block text-xs font-bold">
                Nome da loja
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="fp-input mt-2"
                  placeholder="Ex.: Forno da Vila"
                />
              </label>
              <label className="block text-xs font-bold">
                Tipo de estabelecimento
                <select
                  value={kind}
                  onChange={(event) => setKind(event.target.value as "pizzeria" | "snack_bar")}
                  className="fp-input mt-2"
                >
                  <option value="pizzeria">Pizzaria</option>
                  <option value="snack_bar">Lanchonete</option>
                </select>
              </label>
              <label className="block text-xs font-bold">
                Descrição (opcional)
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="fp-input mt-2 min-h-20 resize-y"
                  maxLength={500}
                  placeholder="O que sua loja serve?"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-bold">
                  Telefone
                  <input
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    className="fp-input mt-2"
                    placeholder="(11) 99999-9999"
                  />
                </label>
                <label className="block text-xs font-bold">
                  Endereço
                  <input
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    className="fp-input mt-2"
                    placeholder="Rua, número, bairro"
                  />
                </label>
              </div>
            </section>

            <section className="space-y-4 border-t border-luxury-border-subtle pt-6">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <ChefHat className="h-4 w-4 text-luxury-accent" /> Comece seu cardápio
              </div>
              <label className="block text-xs font-bold">
                Primeira categoria
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="fp-input mt-2"
                  placeholder="Ex.: Pizzas"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
                <label className="block text-xs font-bold">
                  Primeiro produto (opcional)
                  <input
                    value={itemName}
                    onChange={(event) => setItemName(event.target.value)}
                    className="fp-input mt-2"
                    placeholder="Ex.: Pizza Margherita"
                    maxLength={120}
                  />
                </label>
                <label className="block text-xs font-bold">
                  Preço em reais
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={itemPrice}
                    onChange={(event) => setItemPrice(event.target.value)}
                    className="fp-input mt-2"
                    placeholder="49,90"
                  />
                </label>
              </div>
              {itemName.trim() && !itemPrice && (
                <p className="text-xs font-semibold text-luxury-support-warning">
                  Informe o preço do produto ou deixe o nome em branco para cadastrar depois.
                </p>
              )}
            </section>

            {error && (
              <p
                role="alert"
                className="rounded-md bg-luxury-error-layer p-3 text-xs font-semibold text-luxury-support-error"
              >
                {error}
              </p>
            )}
            {error && !canConfigure && (
              <button
                type="button"
                onClick={() => setCheckVersion((version) => version + 1)}
                className="text-xs font-extrabold text-luxury-accent hover:underline"
              >
                Tentar verificar novamente
              </button>
            )}
            <button
              type="submit"
              disabled={saving || !canConfigure || (Boolean(itemName.trim()) && !itemPrice)}
              className="fp-button-primary w-full justify-center disabled:opacity-60"
            >
              {saving ? "Salvando loja e cardápio..." : "Criar loja e abrir painel"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}
