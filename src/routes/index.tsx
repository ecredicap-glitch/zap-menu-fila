import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock3,
  MessageCircle,
  Search,
  ShoppingBag,
  Sparkles,
  Workflow,
} from "lucide-react";
import { useAppState } from "../lib/app-state";
import { ThemeToggle } from "../components/theme-toggle";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { getQueueEstimate, orders } = useAppState();
  const estimate = getQueueEstimate(20);

  const steps = [
    {
      number: "01",
      icon: MessageCircle,
      image: "/images/pizza-hero.jpg",
      title: "Conversa",
      description: "A IA recebe o pedido pelo WhatsApp e chama uma pessoa quando precisar.",
      color: "bg-luxury-accent-subtle text-luxury-accent",
    },
    {
      number: "02",
      icon: ShoppingBag,
      image: "/images/pizza-margherita.jpg",
      title: "Cardápio",
      description: "O cliente escolhe sabores, adicionais e entrega em poucos toques.",
      color: "bg-luxury-surface-base text-luxury-text-body",
    },
    {
      number: "03",
      icon: ChefHat,
      image: "/images/smash-burger.jpg",
      title: "Cozinha",
      description: "A fila organiza o preparo e atualiza a previsão de cada pedido.",
      color: "bg-luxury-success-layer text-luxury-success-strong",
    },
  ];

  return (
    <div className="fp-page">
      <header className="fp-topbar">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3.5 sm:gap-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3" aria-label="FilaPronta, início">
            <span className="fp-brand-mark">FP</span>
            <span>
              <span className="fp-brand-name block leading-none">FilaPronta</span>
              <span className="mt-1 hidden text-[9px] font-extrabold uppercase tracking-[0.2em] text-luxury-text-body sm:block">
                pedidos em movimento
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 sm:flex">
            <Link to="/loja/$slug" params={{ slug: "forno-e-fila" }} className="rounded-md px-3.5 py-2 text-xs font-bold text-luxury-text-body transition hover:bg-luxury-surface-base">
              Cardápio
            </Link>
            <Link to="/acompanhar" search={{ code: "", token: "" }} className="rounded-md px-3.5 py-2 text-xs font-bold text-luxury-text-body transition hover:bg-luxury-surface-base">
              Acompanhar pedido
            </Link>
            <Link to="/login" className="fp-button-primary ml-2 !px-4 !py-2.5">
              Área da empresa <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </nav>
          <ThemeToggle compact />
          <Link to="/login" className="fp-button-primary !px-3.5 !py-2.5 sm:hidden">
            Entrar <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-12 pt-5 sm:px-6 sm:pt-8">
        <section className="fp-hero relative isolate overflow-hidden rounded-2xl bg-luxury-surface-base text-luxury-text-primary">
          <div className="grid min-h-[460px] items-end gap-8 px-6 py-8 sm:px-10 sm:py-10 lg:min-h-[430px] lg:grid-cols-[1.1fr_.9fr] lg:items-center lg:px-14">
            <div className="max-w-2xl self-center">
              <div className="inline-flex items-center gap-2 border border-luxury-border-subtle bg-luxury-surface-card px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-luxury-accent">
                <Sparkles className="h-3.5 w-3.5" />
                WhatsApp · cardápio · fila ao vivo
              </div>
              <h1 className="mt-5 text-[2.6rem] font-black leading-[0.99] tracking-[-0.065em] text-luxury-text-body sm:text-6xl">
                Da conversa à cozinha,
                <span className="mt-1 block text-luxury-text-primary">sem perder o ritmo.</span>
              </h1>
              <p className="mt-5 max-w-lg text-sm leading-6 text-luxury-text-body sm:text-base sm:leading-7">
                O FilaPronta conecta atendimento, pedidos e preparo em um só fluxo. Menos retrabalho para a equipe, mais clareza para quem está esperando.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/loja/$slug" params={{ slug: "forno-e-fila" }} className="fp-button-primary !px-5 !py-3">
                  <ShoppingBag className="h-4 w-4" /> Abrir cardápio <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/acompanhar" search={{ code: "", token: "" }} className="fp-button-secondary">
                  <Search className="h-4 w-4" /> Acompanhar pedido
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 self-end lg:self-end">
              <div className="fp-card p-3.5 sm:p-4">
                <span className="flex h-9 w-9 items-center justify-center bg-luxury-accent-subtle text-luxury-accent"><Clock3 className="h-4 w-4" /></span>
                <p className="mt-5 text-[10px] font-semibold text-luxury-text-body">ESPERA</p>
                <p className="mt-1 text-xl font-semibold sm:text-2xl">{estimate.estimatedWaitMinutes}<span className="ml-1 text-xs font-semibold text-luxury-text-body">min</span></p>
              </div>
              <div className="fp-card p-3.5 sm:p-4">
                <span className="flex h-9 w-9 items-center justify-center bg-luxury-surface-base text-luxury-text-body"><ChefHat className="h-4 w-4" /></span>
                <p className="mt-5 text-[10px] font-semibold text-luxury-text-body">NA FILA</p>
                <p className="mt-1 text-xl font-semibold sm:text-2xl">{estimate.activeOrdersCount}<span className="ml-1 text-xs font-semibold text-luxury-text-body">pedidos</span></p>
              </div>
              <div className="fp-card p-3.5 sm:p-4">
                <span className="flex h-9 w-9 items-center justify-center bg-luxury-success-layer text-luxury-success-strong"><CheckCircle2 className="h-4 w-4" /></span>
                <p className="mt-5 text-[10px] font-semibold text-luxury-text-body">HOJE</p>
                <p className="mt-1 text-xl font-semibold sm:text-2xl">{orders.length}<span className="ml-1 text-xs font-semibold text-luxury-text-body">pedidos</span></p>
              </div>
            </div>
          </div>
          <div className="absolute right-8 top-8 hidden items-center gap-2 border border-luxury-accent-border bg-luxury-success-layer px-3 py-2 text-[10px] font-semibold text-luxury-success-strong sm:flex">
            <span className="h-2 w-2 rounded-md bg-luxury-support-success" /> DEMO AO VIVO
          </div>
        </section>

        <section className="mt-11 sm:mt-14">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="fp-kicker">Um fluxo só, do começo ao fim</p>
              <h2 className="mt-2 text-2xl font-black tracking-[-0.05em] sm:text-3xl">A operação fica mais leve.</h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-luxury-text-body">Acompanhe o que acontece em cada etapa, sem alternar entre conversas, anotações e planilhas.</p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map(({ number, icon: Icon, image, title, description, color }) => (
              <article key={number} className="fp-card group transition duration-200 sm:p-0">
                <div className="relative h-44 overflow-hidden border-b border-luxury-border-subtle bg-luxury-surface-base sm:h-56">
                  <img src={image} alt="" aria-hidden="true" className="h-full w-full object-cover opacity-35 grayscale transition duration-500 group-hover:scale-105 group-hover:opacity-50" />
                  <div className="absolute inset-0 bg-gradient-to-t from-luxury-surface-base via-luxury-surface-base/15 to-transparent" />
                  <div className="absolute inset-x-6 bottom-5 flex items-center justify-between">
                    <span className={`flex h-11 w-11 items-center justify-center rounded-md ${color}`}><Icon className="h-5 w-5" /></span>
                    <span className="font-mono text-xs tracking-[0.16em] text-luxury-text-tertiary">{number} // FLUXO</span>
                  </div>
                </div>
                <div className="p-5 sm:p-6">
                  <h3 className="text-lg font-extrabold tracking-tight">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-luxury-text-body">{description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="fp-card mt-10 grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-luxury-support-success/12 text-luxury-success-strong"><Workflow className="h-5 w-5" /></span>
            <div>
              <p className="text-sm font-extrabold">Veja o fluxo funcionando</p>
              <p className="mt-1 text-xs leading-5 text-luxury-text-body">Faça um pedido de demonstração, acompanhe a cozinha e veja a atualização chegar ao cliente.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Link to="/painel" className="fp-button-secondary"><ChefHat className="h-4 w-4" /> Painel da cozinha</Link>
            <Link to="/acompanhar" search={{ code: "", token: "" }} className="fp-button-secondary"><Search className="h-4 w-4" /> Rastrear pedido</Link>
          </div>
        </section>

        <footer className="fp-footer-panel mt-10 flex flex-col gap-2 text-[10px] font-semibold text-luxury-text-tertiary sm:flex-row sm:items-center sm:justify-between">
          <div><span className="fp-brand-name">FilaPronta</span><span className="ml-2">pedidos em movimento</span></div>
          <span className="inline-flex items-center gap-2 font-mono text-luxury-success-strong"><span className="h-2 w-2 rounded-full bg-luxury-support-success" />[OPERAÇÃO DISPONÍVEL]</span>
        </footer>
      </main>
    </div>
  );
}
