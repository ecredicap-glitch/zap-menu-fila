import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, MessageSquare, Send } from "lucide-react";
import { supabase } from "../integrations/supabase/client";

type ConversationRow = {
  id: string;
  mode: string;
  human_until: string | null;
  needs_human: boolean;
  unread_count: number;
  last_message_at: string;
  last_message_preview: string | null;
  whatsapp_contact: string;
  customers: { name: string; phone: string } | null;
};
type MessageRow = {
  id: string;
  body: string;
  sender_type: string;
  direction: string;
  created_at: string;
};
const senderLabels: Record<string, string> = {
  customer: "Cliente",
  assistant: "IA",
  human_panel: "Atendente",
  human_phone: "Celular",
  system: "Sistema",
};
const formatTime = (value: string) =>
  new Date(value).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

export function ConversationInbox({ establishmentId }: { establishmentId: string }) {
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const selected = rows.find((row) => row.id === selectedId);

  const loadRows = useCallback(async () => {
    if (!establishmentId) return;
    const { data, error: failure } = await supabase
      .from("conversations")
      .select(
        "id, mode, human_until, needs_human, unread_count, last_message_at, last_message_preview, whatsapp_contact, customers(name, phone)",
      )
      .eq("establishment_id", establishmentId)
      .order("needs_human", { ascending: false })
      .order("last_message_at", { ascending: false })
      .limit(200);
    if (failure) {
      setError("Não foi possível carregar as conversas.");
      return;
    }
    setRows(
      (data ?? []).map((row) => ({
        ...row,
        customers: Array.isArray(row.customers) ? (row.customers[0] ?? null) : row.customers,
      })) as ConversationRow[],
    );
  }, [establishmentId]);

  const loadMessages = useCallback(async () => {
    if (!selectedId || !establishmentId) {
      setMessages([]);
      return;
    }
    const { data, error: failure } = await supabase
      .from("messages")
      .select("id, body, sender_type, direction, created_at")
      .eq("establishment_id", establishmentId)
      .eq("conversation_id", selectedId)
      .order("created_at", { ascending: true })
      .limit(500);
    if (failure) {
      setError("Não foi possível carregar as mensagens.");
      return;
    }
    setMessages((data ?? []) as MessageRow[]);
  }, [establishmentId, selectedId]);

  useEffect(() => {
    if (!establishmentId) return;
    void loadRows();
    void loadMessages();
    const channel = supabase
      .channel("inbox:" + establishmentId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter: "establishment_id=eq." + establishmentId,
        },
        () => {
          void loadRows();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: "establishment_id=eq." + establishmentId,
        },
        () => {
          void loadRows();
          void loadMessages();
        },
      )
      .subscribe();
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [establishmentId, loadRows, loadMessages]);

  const open = async (id: string) => {
    setSelectedId(id);
    setMobileOpen(true);
    setMessages([]);
    setError("");
    const { error: failure } = await supabase
      .from("conversations")
      .update({ unread_count: 0 })
      .eq("id", id)
      .eq("establishment_id", establishmentId);
    if (failure) setError("Não foi possível marcar a conversa como lida.");
    else void loadRows();
  };
  const changeMode = async (mode: "human" | "agent") => {
    if (!selectedId) return;
    setError("");
    const { data } = await supabase.auth.getUser();
    if (mode === "human" && !data.user) {
      setError("Entre novamente para assumir a conversa.");
      return;
    }
    const { error: failure } = await supabase
      .from("conversations")
      .update({
        mode,
        assigned_to: mode === "human" ? (data.user?.id ?? null) : null,
        needs_human: false,
        human_until: null,
      })
      .eq("id", selectedId)
      .eq("establishment_id", establishmentId);
    if (failure) setError("Não foi possível alterar o atendimento.");
    else void loadRows();
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || !reply.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/whatsapp/reply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(data.session?.access_token
            ? { Authorization: "Bearer " + data.session.access_token }
            : {}),
        },
        body: JSON.stringify({ conversationId: selectedId, text: reply.trim() }),
      });
      if (!response.ok) throw new Error("send");
      setReply("");
      void loadMessages();
      void loadRows();
    } catch {
      setError(
        "Não foi possível enviar a mensagem. Verifique a conexão do WhatsApp e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  };
  const lastStaff = [...messages]
    .reverse()
    .find(
      (message) => message.sender_type === "human_panel" || message.sender_type === "human_phone",
    );
  const pending = messages.find(
    (message) =>
      message.sender_type === "customer" &&
      (!lastStaff || message.created_at > lastStaff.created_at),
  );
  const overdue =
    selected?.mode === "human" &&
    pending &&
    now - new Date(pending.created_at).getTime() > 30 * 60 * 1000;

  return (
    <section className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      {error && (
        <p role="alert" className="text-sm text-luxury-support-error lg:col-span-2">
          {error}
        </p>
      )}
      <div className={"fp-card p-4 " + (mobileOpen ? "hidden lg:block" : "")}>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          <h3 className="font-extrabold">Conversas</h3>
        </div>
        <div className="mt-4 space-y-2">
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => void open(row.id)}
              aria-pressed={selectedId === row.id}
              className={
                "w-full rounded-md border p-3 text-left " +
                (selectedId === row.id ? "border-luxury-accent" : "border-luxury-border-subtle")
              }
            >
              <div className="flex justify-between gap-2">
                <span className="truncate text-sm font-bold">
                  {row.customers?.name || row.customers?.phone || row.whatsapp_contact}
                </span>
                {row.unread_count > 0 && (
                  <span className="rounded-md bg-luxury-accent-subtle px-2 text-xs font-bold">
                    {row.unread_count}
                  </span>
                )}
              </div>
              {row.needs_human && (
                <p className="text-xs font-bold text-luxury-support-warning">
                  Precisa de atendimento
                </p>
              )}
              <p className="mt-1 truncate text-xs text-luxury-text-body">
                {row.last_message_preview || "Sem prévia"}
              </p>
              <p className="mt-1 text-xs text-luxury-text-body">
                {formatTime(row.last_message_at)}
              </p>
            </button>
          ))}
          {!rows.length && (
            <p className="text-sm text-luxury-text-body">Nenhuma conversa encontrada.</p>
          )}
        </div>
      </div>
      <div
        className={
          "fp-card min-h-[480px] flex-col overflow-hidden " +
          (mobileOpen ? "flex" : "hidden lg:flex")
        }
      >
        {selected ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-luxury-border-subtle p-4">
              <button
                type="button"
                className="fp-button-secondary lg:hidden"
                onClick={() => setMobileOpen(false)}
                aria-label="Voltar às conversas"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h4 className="font-bold">{selected.customers?.name || selected.whatsapp_contact}</h4>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="fp-button-secondary"
                  onClick={() => void changeMode("human")}
                >
                  Assumir
                </button>
                <button
                  type="button"
                  className="fp-button-secondary"
                  onClick={() => void changeMode("agent")}
                >
                  Devolver para a IA
                </button>
              </div>
            </div>
            {overdue && (
              <p
                role="status"
                className="bg-luxury-error-layer p-3 text-sm font-bold text-luxury-support-warning"
              >
                Atendimento humano sem resposta há mais de 30 minutos.
              </p>
            )}
            <div className="flex-1 space-y-3 overflow-y-auto bg-luxury-surface-base p-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    "flex " + (message.direction === "inbound" ? "justify-start" : "justify-end")
                  }
                >
                  <div className="max-w-[85%] rounded-md border border-luxury-border-subtle bg-luxury-surface-card p-3">
                    <p className="mb-1 text-xs font-bold text-luxury-text-body">
                      {senderLabels[message.sender_type] || "Sistema"} ·{" "}
                      {formatTime(message.created_at)}
                    </p>
                    <p className="whitespace-pre-wrap text-sm">{message.body}</p>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={send} className="flex gap-2 border-t border-luxury-border-subtle p-3">
              <input
                className="fp-input min-w-0 flex-1"
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                maxLength={2000}
                placeholder="Responder como atendente..."
              />
              <button
                type="submit"
                disabled={busy || !reply.trim()}
                className="fp-button-primary"
                aria-label="Enviar mensagem"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <p className="m-auto p-8 text-sm text-luxury-text-body">
            Selecione uma conversa para acompanhar.
          </p>
        )}
      </div>
    </section>
  );
}
