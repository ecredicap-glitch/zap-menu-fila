import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { supabase } from "../integrations/supabase/client";
import { authErrorMessage } from "../lib/auth-errors";
import { ThemeToggle } from "../components/theme-toggle";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        navigate({ to: "/painel" });
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          await navigate({ to: "/painel" });
          return;
        }
        setMessage("Conta criada. Confira seu e-mail para confirmar o cadastro e depois entre.");
        setMode("login");
      }
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fp-page min-h-screen lg:grid lg:grid-cols-2">
      <section className="relative isolate hidden overflow-hidden border-r border-luxury-border-subtle bg-luxury-surface-base text-luxury-text-primary lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <img
          src="/images/pizza-hero.jpg"
          alt="Pizza artesanal no forno"
          className="absolute inset-0 -z-20 h-full w-full object-cover opacity-10"
        />
        <div className="absolute inset-0 -z-10 bg-luxury-surface-base/90" />
        <Link to="/" className="flex w-fit items-center gap-3">
          <span className="fp-brand-mark !bg-luxury-accent !text-luxury-surface-card">FP</span>
          <span className="text-lg font-black tracking-[-0.055em]">FilaPronta</span>
        </Link>
        <div className="max-w-xl py-12">
          <span className="inline-flex items-center gap-2 rounded-md border border-luxury-border-subtle bg-luxury-surface-card px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-luxury-accent">
            <Sparkles className="h-3.5 w-3.5" /> Tudo flui melhor junto
          </span>
          <h1 className="mt-5 text-5xl font-black leading-[1.03] tracking-[-0.07em] xl:text-6xl">
            Sua equipe no ritmo. Seus pedidos no caminho.
          </h1>
          <p className="mt-5 max-w-md text-sm leading-7 text-luxury-text-body">
            Acompanhe conversas, pedidos e o trabalho da cozinha em uma única operação.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3">
            <div className="fp-card p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-luxury-text-body">
                Atendimento
              </p>
              <p className="mt-2 text-sm font-semibold">IA + equipe humana</p>
            </div>
            <div className="fp-card p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-luxury-text-body">
                Operação
              </p>
              <p className="mt-2 text-sm font-semibold">Fila em tempo real</p>
            </div>
          </div>
        </div>
        <p className="text-[10px] font-semibold text-luxury-text-body">
          FilaPronta · pedidos em movimento
        </p>
      </section>

      <main className="flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:justify-center lg:px-12 xl:px-20">
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center justify-between lg:hidden">
            <Link to="/" className="flex items-center gap-3">
              <span className="fp-brand-mark">FP</span>
              <span className="fp-brand-name">FilaPronta</span>
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle compact />
              <Link
                to="/"
                className="rounded-md border border-luxury-border-subtle p-2 text-luxury-text-body"
                aria-label="Voltar"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="relative mt-10 lg:mt-0">
            <ThemeToggle className="absolute right-0 top-0 hidden lg:inline-flex" />
            <p className="fp-kicker">Área da empresa</p>
            <h2 className="mt-2 max-w-[22rem] text-3xl font-black tracking-[-0.06em] sm:text-4xl">
              {mode === "login" ? "Bom ter você de volta." : "Vamos começar."}
            </h2>
            <p className="mt-2 max-w-[22rem] text-sm leading-6 text-luxury-text-body">
              {mode === "login"
                ? "Entre para acompanhar a operação da sua loja."
                : "Crie o acesso da sua equipe ao FilaPronta."}
            </p>
          </div>

          <div className="fp-card mt-7 p-5 sm:p-7">
            <div className="mb-6 flex items-center gap-3 rounded-md bg-luxury-surface-base p-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-luxury-success-layer text-luxury-success-strong">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-extrabold">Acesso seguro</p>
                <p className="mt-0.5 text-[10px] text-luxury-text-body">
                  Somente membros autorizados da equipe.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-extrabold text-luxury-text-primary">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-luxury-text-body" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@suapizzaria.com"
                    className="fp-input pl-10"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-extrabold text-luxury-text-primary">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-luxury-text-body" />
                  <input
                    type="password"
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="fp-input pl-10"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-md bg-luxury-error-layer p-3 text-xs font-semibold text-luxury-accent">
                  {error}
                </p>
              )}
              {message && (
                <p className="rounded-md bg-luxury-success-layer p-3 text-xs font-semibold text-luxury-success-strong">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="fp-button-primary mt-1 w-full !py-3.5 disabled:cursor-wait disabled:opacity-60"
              >
                {loading ? "Aguarde..." : mode === "login" ? "Entrar no painel" : "Criar conta"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-5 text-center text-xs text-luxury-text-body">
              {mode === "login" ? (
                <>
                  Ainda não tem conta?{" "}
                  <button
                    type="button"
                    onClick={() => setMode("signup")}
                    className="font-extrabold text-luxury-accent hover:underline"
                  >
                    Criar conta
                  </button>
                </>
              ) : (
                <>
                  Já tem conta?{" "}
                  <button
                    type="button"
                    onClick={() => setMode("login")}
                    className="font-extrabold text-luxury-accent hover:underline"
                  >
                    Fazer login
                  </button>
                </>
              )}
            </div>
            {mode === "login" && (
              <p className="mt-3 text-center text-xs">
                <Link
                  to="/recuperar-senha"
                  className="font-extrabold text-luxury-accent hover:underline"
                >
                  Esqueci minha senha
                </Link>
              </p>
            )}
          </div>
          <p className="mt-5 text-center text-[10px] leading-5 text-luxury-text-body">
            Ao entrar, você acessa pedidos, conversas e disponibilidade do cardápio.
          </p>
        </div>
      </main>
    </div>
  );
}
