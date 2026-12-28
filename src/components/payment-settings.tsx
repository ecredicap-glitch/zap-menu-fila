import { useEffect, useState } from "react";
import { supabase } from "../integrations/supabase/client";
import {
  isPaymentMethod,
  paymentLabels,
  paymentMethods,
  type PaymentMethod,
} from "../lib/payment-methods";
import { normalizePixKey } from "../lib/pix-key";

export function PaymentSettings({ establishmentId }: { establishmentId: string }) {
  const [key, setKey] = useState("");
  const [kind, setKind] = useState("random");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!establishmentId) return;
    let active = true;
    void Promise.all([
      supabase
        .from("establishments")
        .select("accepted_payment_methods")
        .eq("id", establishmentId)
        .single(),
      supabase
        .from("establishment_payment_settings")
        .select("pix_key,pix_key_type,pix_receiver_name,pix_receiver_city")
        .eq("establishment_id", establishmentId)
        .maybeSingle(),
    ]).then(([storeRes, pixRes]) => {
      if (!active) return;
      if (storeRes.error || !storeRes.data || pixRes.error) {
        setNotice("Não foi possível carregar a configuração.");
        return;
      }
      setMethods((storeRes.data.accepted_payment_methods ?? []).filter(isPaymentMethod));
      setKey(pixRes.data?.pix_key ?? "");
      setKind(pixRes.data?.pix_key_type ?? "random");
      setName(pixRes.data?.pix_receiver_name ?? "");
      setCity(pixRes.data?.pix_receiver_city ?? "");
    });
    return () => {
      active = false;
    };
  }, [establishmentId]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const hasPixFields = Boolean(key.trim() || name.trim() || city.trim());
    const completePix = Boolean(key.trim() && name.trim() && city.trim());
    if (
      !methods.length ||
      (methods.includes("pix_prepaid") && !completePix) ||
      (hasPixFields && !completePix)
    ) {
      setNotice("Selecione uma forma e preencha os dados do Pix antecipado.");
      return;
    }
    if (completePix) {
      const normalized = normalizePixKey(kind, key);
      if (!normalized.ok) {
        setNotice(normalized.error);
        return;
      }
      const { error: pixError } = await supabase.from("establishment_payment_settings").upsert(
        {
          establishment_id: establishmentId,
          pix_key: normalized.key,
          pix_key_type: kind,
          pix_receiver_name: name.trim(),
          pix_receiver_city: city.trim(),
        },
        { onConflict: "establishment_id" },
      );
      if (pixError) {
        setNotice("Não foi possível salvar a configuração.");
        return;
      }
      const { error: storeError } = await supabase
        .from("establishments")
        .update({ accepted_payment_methods: methods })
        .eq("id", establishmentId);
      setNotice(storeError ? "Não foi possível salvar a configuração." : "Configuração salva.");
      return;
    }
    const { error: storeError } = await supabase
      .from("establishments")
      .update({ accepted_payment_methods: methods })
      .eq("id", establishmentId);
    if (storeError) {
      setNotice("Não foi possível salvar a configuração.");
      return;
    }
    const { error: deleteError } = await supabase
      .from("establishment_payment_settings")
      .delete()
      .eq("establishment_id", establishmentId);
    setNotice(deleteError ? "Não foi possível salvar a configuração." : "Configuração salva.");
  };
  return (
    <form onSubmit={save} className="fp-card space-y-4 p-5">
      <h3 className="text-xl font-bold">Configuração de pagamentos</h3>
      {paymentMethods.map((method) => (
        <label key={method} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={methods.includes(method)}
            onChange={(event) =>
              setMethods((current) =>
                event.target.checked
                  ? [...current, method]
                  : current.filter((item) => item !== method),
              )
            }
          />{" "}
          {paymentLabels[method]}
        </label>
      ))}
      <label className="block text-sm">
        Tipo de chave Pix
        <select className="fp-input" value={kind} onChange={(event) => setKind(event.target.value)}>
          {["cpf", "cnpj", "email", "phone", "random"].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Chave Pix
        <input
          className="fp-input"
          maxLength={77}
          value={key}
          onChange={(event) => setKey(event.target.value)}
        />
      </label>
      <label className="block text-sm">
        Nome do recebedor
        <input
          className="fp-input"
          maxLength={25}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="block text-sm">
        Cidade
        <input
          className="fp-input"
          maxLength={15}
          value={city}
          onChange={(event) => setCity(event.target.value)}
        />
      </label>
      <button className="fp-button-primary" type="submit">
        Salvar pagamentos
      </button>
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
