import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Lock, Mail } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ThemeToggle } from "../components/theme-toggle";
import { supabase } from "../integrations/supabase/client";
import { authErrorMessage } from "../lib/auth-errors";

export const Route = createFileRoute("/recuperar-senha")({ component: PasswordRecoveryPage });

function PasswordRecoveryPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event === "PASSWORD_RECOVERY" && session) {
        setRecoveryMode(true);
        setError("");
        setMessage("Defina uma nova senha para sua conta.");
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      }
    });

    void supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError(authErrorMessage(sessionError));
          return;
        }
        if (window.location.hash.includes("type=recovery") && data.session) {
          setRecoveryMode(true);
          setMessage("Defina uma nova senha para sua conta.");
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}`,
          );
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(authErrorMessage(cause));
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (!recoveryMode) {
        const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/recuperar-senha`,
        });
        if (recoveryError) throw recoveryError;
        setMessage(
          "Se houver uma conta para esse e-mail, enviaremos um link para redefinir a senha.",
        );
        return;
      }

      if (password !== confirmPassword) {
        setError("As senhas não coincidem.");
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setMessage("Senha atualizada. Abrindo o painel...");
      await navigate({ to: "/painel" });
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="fp-page grid min-h-screen place-items-center px-4 py-8">
      <section className="w-full max-w-md">
        <header className="mb-8 flex items-center justify-between">
          <Link to="/login" className="flex items-center gap-3">
            <span className="fp-brand-mark">FP</span>
            <span className="fp-brand-name">FilaPronta</span>
          </Link>
          <ThemeToggle compact />
        </header>
        <div className="fp-card p-6 sm:p-8">
          <p className="fp-kicker">Acesso à operação</p>
          <h1 className="mt-2 text-3xl font-black tracking-[-0.06em]">
            {recoveryMode ? "Nova senha" : "Recuperar senha"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-luxury-text-body">
            {recoveryMode
              ? "Escolha uma nova senha para voltar à sua conta."
              : "Informe seu e-mail e enviaremos um link de recuperação."}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {!recoveryMode ? (
              <label className="block text-xs font-bold">
                E-mail
                <span className="relative mt-2 block">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-luxury-text-body" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="fp-input pl-10"
                    placeholder="voce@suapizzaria.com"
                  />
                </span>
              </label>
            ) : (
              <>
                <label className="block text-xs font-bold">
                  Nova senha
                  <span className="relative mt-2 block">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-luxury-text-body" />
                    <input
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="fp-input pl-10"
                    />
                  </span>
                </label>
                <label className="block text-xs font-bold">
                  Confirme a nova senha
                  <span className="relative mt-2 block">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-luxury-text-body" />
                    <input
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      className="fp-input pl-10"
                    />
                  </span>
                </label>
              </>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-md bg-luxury-error-layer p-3 text-xs font-semibold text-luxury-support-error"
              >
                {error}
              </p>
            )}
            {message && (
              <p
                role="status"
                className="rounded-md bg-luxury-success-layer p-3 text-xs font-semibold text-luxury-success-strong"
              >
                {message}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="fp-button-primary w-full justify-center disabled:cursor-wait disabled:opacity-60"
            >
              {loading
                ? "Aguarde..."
                : recoveryMode
                  ? "Salvar nova senha"
                  : "Enviar link de recuperação"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <Link
            to="/login"
            className="mt-5 inline-flex items-center gap-2 text-xs font-extrabold text-luxury-accent hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar para o login
          </Link>
        </div>
      </section>
    </main>
  );
}
