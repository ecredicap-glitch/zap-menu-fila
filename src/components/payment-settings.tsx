import { useEffect, useState } from "react";
import { supabase } from "../integrations/supabase/client";
import { isPaymentMethod, paymentLabels, paymentMethods, type PaymentMethod } from "../lib/payment-methods";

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
    void supabase.from("establishments").select("pix_key,pix_key_type,pix_receiver_name,pix_receiver_city,accepted_payment_methods")
      .eq("id", establishmentId).single().then(({ data, error }) => {
        if (!active) return;
        if (error || !data) { setNotice("Não foi possível carregar a configuração."); return; }
        setKey(data.pix_key ?? ""); setKind(data.pix_key_type ?? "random");
        setName(data.pix_receiver_name ?? ""); setCity(data.pix_receiver_city ?? "");
        setMethods((data.accepted_payment_methods ?? []).filter(isPaymentMethod));
      });
    return () => { active = false; };
  }, [establishmentId]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!methods.length || (methods.includes("pix_prepaid") && (!key.trim() || !name.trim() || !city.trim()))) {
      setNotice("Selecione uma forma e preencha os dados do Pix antecipado."); return;
    }
    const { error } = await supabase.from("establishments").update({
      pix_key: key.trim() || null, pix_key_type: key.trim() ? kind : null,
      pix_receiver_name: name.trim() || null, pix_receiver_city: city.trim() || null,
      accepted_payment_methods: methods,
    }).eq("id", establishmentId);
    setNotice(error ? "Não foi possível salvar a configuração." : "Configuração salva.");
  };
  return <form onSubmit={save} className="fp-card space-y-4 p-5">
    <h3 className="text-xl font-bold">Configuração de pagamentos</h3>
    {paymentMethods.map((method) => <label key={method} className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={methods.includes(method)} onChange={(event) => setMethods((current) =>
        event.target.checked ? [...current, method] : current.filter((item) => item !== method))} /> {paymentLabels[method]}
    </label>)}
    <label className="block text-sm">Tipo de chave Pix
      <select className="fp-input" value={kind} onChange={(event) => setKind(event.target.value)}>
        {["cpf", "cnpj", "email", "phone", "random"].map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
    </label>
    <label className="block text-sm">Chave Pix<input className="fp-input" maxLength={77} value={key} onChange={(event) => setKey(event.target.value)} /></label>
    <label className="block text-sm">Nome do recebedor<input className="fp-input" maxLength={25} value={name} onChange={(event) => setName(event.target.value)} /></label>
    <label className="block text-sm">Cidade<input className="fp-input" maxLength={15} value={city} onChange={(event) => setCity(event.target.value)} /></label>
    <button className="fp-button-primary" type="submit">Salvar pagamentos</button>
    {notice && <p role="status">{notice}</p>}
  </form>;
}
