import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "../integrations/supabase/client";
import { parseOpeningHours, timezones, weekDays, type OpeningHours } from "../lib/business-hours";
import { parseReaisToCents } from "../lib/payment-methods";

// Colunas e tabela da migration 0023, ainda fora dos tipos gerados.
const db = supabase as unknown as SupabaseClient;

type Zone = { id: string; name: string; fee_cents: number; is_active: boolean };

const SAVE_ERROR = "Não foi possível salvar. Apenas o dono da loja pode alterar estas opções.";

export function StoreSettings({ establishmentId }: { establishmentId: string }) {
  const [loaded, setLoaded] = useState(false);
  const [acceptsOrders, setAcceptsOrders] = useState(true);
  const [allowUnlisted, setAllowUnlisted] = useState(false);
  const [timezone, setTimezone] = useState("America/Sao_Paulo");
  const [hours, setHours] = useState<OpeningHours>({});
  const [zones, setZones] = useState<Zone[]>([]);
  const [zoneName, setZoneName] = useState("");
  const [zoneFee, setZoneFee] = useState("");
  const [notice, setNotice] = useState("");

  const loadZones = useCallback(async () => {
    const { data, error } = await db
      .from("delivery_zones")
      .select("id, name, fee_cents, is_active")
      .eq("establishment_id", establishmentId)
      .order("name");
    if (error) throw error;
    setZones((data ?? []) as Zone[]);
  }, [establishmentId]);

  useEffect(() => {
    if (!establishmentId) return;
    let active = true;
    void (async () => {
      const { data, error } = await db
        .from("establishments")
        .select("accepts_orders, delivery_allow_unlisted, timezone, opening_hours")
        .eq("id", establishmentId)
        .single();
      if (error) throw error;
      await loadZones();
      if (!active) return;
      setAcceptsOrders(data.accepts_orders);
      setAllowUnlisted(data.delivery_allow_unlisted);
      setTimezone(data.timezone);
      setHours(parseOpeningHours(data.opening_hours));
      setLoaded(true);
    })().catch(() => {
      if (active)
        setNotice(
          "Não foi possível carregar. Confira se a atualização do banco (0023) foi aplicada.",
        );
    });
    return () => {
      active = false;
    };
  }, [establishmentId, loadZones]);

  const updateStore = async (changes: Record<string, unknown>) => {
    const { data, error } = await db
      .from("establishments")
      .update(changes)
      .eq("id", establishmentId)
      .select("id");
    const ok = !error && Boolean(data?.length);
    setNotice(ok ? "Configuração salva." : SAVE_ERROR);
    return ok;
  };

  const togglePause = async () => {
    if (await updateStore({ accepts_orders: !acceptsOrders })) setAcceptsOrders(!acceptsOrders);
  };

  const saveHours = async (event: FormEvent) => {
    event.preventDefault();
    const complete = parseOpeningHours(hours);
    if (Object.keys(complete).length !== Object.keys(hours).length) {
      setNotice("Preencha abertura e fechamento de todos os dias marcados.");
      return;
    }
    await updateStore({ opening_hours: complete, timezone });
  };

  const saveZone = async (request: PromiseLike<{ data: unknown; error: unknown }>) => {
    const { data, error } = await request;
    if (error || !(data as unknown[] | null)?.length) {
      setNotice("Não foi possível salvar o bairro. Confira se o nome já existe.");
      return false;
    }
    setNotice("Bairro salvo.");
    await loadZones().catch(() => setNotice("Salvo, mas não foi possível recarregar a lista."));
    return true;
  };

  const addZone = async (event: FormEvent) => {
    event.preventDefault();
    const fee = parseReaisToCents(zoneFee);
    if (zoneName.trim().length < 2 || fee === null) {
      setNotice("Informe o bairro e a taxa (use 0 para entrega grátis).");
      return;
    }
    const saved = await saveZone(
      db
        .from("delivery_zones")
        .insert({ establishment_id: establishmentId, name: zoneName.trim(), fee_cents: fee })
        .select("id"),
    );
    if (saved) {
      setZoneName("");
      setZoneFee("");
    }
  };

  const changeFee = (zone: Zone) => {
    const typed = window.prompt(
      `Nova taxa de ${zone.name} (R$)`,
      (zone.fee_cents / 100).toFixed(2),
    );
    if (typed === null) return;
    const fee = parseReaisToCents(typed);
    if (fee === null) {
      setNotice("Valor inválido.");
      return;
    }
    void saveZone(
      db.from("delivery_zones").update({ fee_cents: fee }).eq("id", zone.id).select("id"),
    );
  };

  if (!loaded)
    return (
      <p role="status" className="fp-card p-5 text-sm">
        {notice || "Carregando…"}
      </p>
    );

  return (
    <div className="space-y-4">
      {notice && (
        <p role="status" className="fp-card p-4 text-sm font-semibold">
          {notice}
        </p>
      )}
      <section className="fp-card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h3 className="text-xl font-bold">
            {acceptsOrders ? "Recebendo pedidos" : "Pedidos pausados"}
          </h3>
          <p className="mt-1 text-xs text-luxury-text-body">
            A pausa vale para cardápio, mesas e WhatsApp, mesmo dentro do horário.
          </p>
        </div>
        <button type="button" className="fp-button-primary" onClick={() => void togglePause()}>
          {acceptsOrders ? "Pausar pedidos" : "Voltar a receber"}
        </button>
      </section>

      <form onSubmit={saveHours} className="fp-card space-y-3 p-5">
        <h3 className="text-xl font-bold">Horário de funcionamento</h3>
        <p className="text-xs text-luxury-text-body">
          Sem nenhum dia marcado, a loja fica sempre aberta. Se fechar depois da meia-noite, informe
          o horário normalmente (ex.: 18:00 às 02:00).
        </p>
        {weekDays.map((label, index) => {
          const day = String(index);
          const slot = hours[day];
          return (
            <div key={day} className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex w-28 items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(slot)}
                  onChange={(event) =>
                    setHours((current) => {
                      const next = { ...current };
                      if (event.target.checked) next[day] = { open: "18:00", close: "23:00" };
                      else delete next[day];
                      return next;
                    })
                  }
                />
                {label}
              </label>
              {slot ? (
                (["open", "close"] as const).map((field) => (
                  <input
                    key={field}
                    type="time"
                    required
                    aria-label={`${field === "open" ? "Abertura" : "Fechamento"} de ${label}`}
                    className="fp-input w-auto"
                    value={slot[field]}
                    onChange={(event) =>
                      setHours((current) => ({
                        ...current,
                        [day]: { ...slot, [field]: event.target.value },
                      }))
                    }
                  />
                ))
              ) : (
                <span className="text-luxury-text-tertiary">
                  {Object.keys(hours).length ? "Fechada" : "Aberta"}
                </span>
              )}
            </div>
          );
        })}
        <label className="block text-sm">
          Fuso horário
          <select
            className="fp-input"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
          >
            {timezones.map((zone) => (
              <option key={zone.value} value={zone.value}>
                {zone.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="fp-button-primary">
          Salvar horários
        </button>
      </form>

      <section className="fp-card space-y-3 p-5">
        <h3 className="text-xl font-bold">Taxa de entrega por bairro</h3>
        <p className="text-xs text-luxury-text-body">
          Opcional. Sem bairros ativos, não há cobrança de entrega. Use 0 para bairro com entrega
          grátis.
        </p>
        <form onSubmit={addZone} className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Bairro
            <input
              className="fp-input"
              maxLength={80}
              value={zoneName}
              onChange={(event) => setZoneName(event.target.value)}
            />
          </label>
          <label className="text-sm">
            Taxa (R$)
            <input
              className="fp-input"
              inputMode="decimal"
              value={zoneFee}
              onChange={(event) => setZoneFee(event.target.value)}
              placeholder="5,00"
            />
          </label>
          <button type="submit" className="fp-button-primary">
            Adicionar bairro
          </button>
        </form>
        <ul className="divide-y divide-luxury-border-subtle">
          {zones.map((zone) => (
            <li key={zone.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1 font-semibold">
                {zone.name} · R$ {(zone.fee_cents / 100).toFixed(2)}
                {!zone.is_active && " (desativado)"}
              </span>
              <button type="button" className="fp-button-secondary" onClick={() => changeFee(zone)}>
                Mudar taxa
              </button>
              <button
                type="button"
                className="fp-button-secondary"
                onClick={() =>
                  void saveZone(
                    db
                      .from("delivery_zones")
                      .update({ is_active: !zone.is_active })
                      .eq("id", zone.id)
                      .select("id"),
                  )
                }
              >
                {zone.is_active ? "Desativar" : "Ativar"}
              </button>
            </li>
          ))}
        </ul>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={allowUnlisted}
            onChange={async (event) => {
              const next = event.target.checked;
              if (await updateStore({ delivery_allow_unlisted: next })) setAllowUnlisted(next);
            }}
          />
          Aceitar bairro fora da lista, com taxa a combinar
        </label>
      </section>
    </div>
  );
}
