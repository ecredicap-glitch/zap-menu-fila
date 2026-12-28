import { useEffect, useState } from "react";
import { supabase } from "../integrations/supabase/client";
import { isPaymentMethod, paymentLabels } from "../lib/payment-methods";

type Row = { method: string; pay_status: string; orders_count: number; total_amount_cents: number };
const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function CashSummary({ establishmentId }: { establishmentId: string }) {
  const [day, setDay] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
  );
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!establishmentId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    let active = true;
    setLoading(true);
    setError("");
    const start = new Date(day + "T00:00:00-03:00");
    const end = new Date(start.getTime() + 86400000);
    void (
      supabase as unknown as {
        rpc: (name: string, args: object) => Promise<{ data: Row[] | null; error: unknown }>;
      }
    )
      .rpc("cash_summary", {
        p_establishment_id: establishmentId,
        p_from: start.toISOString(),
        p_to: end.toISOString(),
      })
      .then(({ data, error: failure }) => {
        if (!active) return;
        setRows(data ?? []);
        setError(failure ? "Não foi possível carregar o caixa." : "");
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Não foi possível carregar o caixa.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [day, establishmentId]);
  return (
    <section className="fp-card space-y-4 p-5">
      <h3 className="text-xl font-bold">Caixa</h3>
      <label className="block text-sm">
        Dia em São Paulo
        <input
          type="date"
          className="fp-input mt-2"
          value={day}
          onChange={(event) => setDay(event.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p>Carregando…</p>
      ) : rows.length === 0 ? (
        <p>Nenhum pagamento neste dia.</p>
      ) : (
        rows.map((row) => (
          <div
            key={row.method + row.pay_status}
            className="flex justify-between border-b border-luxury-border-subtle py-2"
          >
            <span>
              {isPaymentMethod(row.method) ? paymentLabels[row.method] : row.method} ·{" "}
              {row.pay_status === "paid"
                ? "Pago"
                : row.pay_status === "pending"
                  ? "Pendente"
                  : row.pay_status}
            </span>
            <strong>{money(row.total_amount_cents)}</strong>
          </div>
        ))
      )}
      {!loading && !error && (
        <p className="font-bold">
          Total geral {money(rows.reduce((sum, row) => sum + Number(row.total_amount_cents), 0))}
        </p>
      )}
    </section>
  );
}
