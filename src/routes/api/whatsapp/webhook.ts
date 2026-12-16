import { createFileRoute } from "@tanstack/react-router";

interface EvolutionWebhookPayload {
  event?: string;
  instance?: string;
  data?: {
    key?: { remoteJid?: string; fromMe?: boolean; id?: string };
    pushName?: string;
    message?: { conversation?: string; extendedTextMessage?: { text?: string } };
  };
}

interface OrderDraft {
  customerName: string;
  fulfillment: "pickup" | "delivery";
  address?: string;
  items: Array<{ menuItemId: string; quantity: number; selectedOptions: string[] }>;
}

interface AssistantResult {
  reply: string;
  readyToConfirm: boolean;
  order?: Partial<OrderDraft>;
}

const safeEqual = (a: string, b: string) => {
  const encoder = new TextEncoder();
  const aa = encoder.encode(a);
  const bb = encoder.encode(b);
  if (aa.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= (aa[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
};

const isConfirmation = (text: string) =>
  /^(sim|confirmo|pode confirmar|pode fechar|isso mesmo|perfeito|fechado|ok|okay)[.!\s]*$/i.test(text.trim());

const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

async function sendEvolutionText(baseUrl: string, apiKey: string, instance: string, number: string, text: string) {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(instance)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: apiKey },
    body: JSON.stringify({ number, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Evolution send failed (${response.status})`);
  return await response.json() as { key?: { id?: string } };
}

async function getAssistantReply(apiUrl: string, apiKey: string, model: string, messages: Array<{ role: "user" | "assistant"; content: string }>, menu: unknown): Promise<AssistantResult> {
  const endpoint = `${apiUrl.replace(/\/+$/, "")}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Você atende pedidos de uma loja brasileira pelo WhatsApp. Responda em português, com frases curtas e cordiais. Use somente os itens e adicionais do cardápio abaixo; nunca invente produto, preço, disponibilidade ou opção. Colete nome, itens/quantidades/opções e escolha entre retirada e entrega; para entrega, peça endereço. Não diga que o pedido foi confirmado. Quando tiver todos os dados, retorne readyToConfirm=true e os dados estruturados para o servidor mostrar um resumo determinístico e pedir confirmação explícita. Se faltar qualquer dado, retorne readyToConfirm=false e faça uma pergunta objetiva. Retorne somente JSON válido no formato {"reply":"texto","readyToConfirm":false,"order":{"customerName":"","fulfillment":"pickup|delivery","address":"","items":[{"menuItemId":"uuid","quantity":1,"selectedOptions":["nome do adicional"]}]}}. Para pickup, use address vazio. Cardápio validado: ${JSON.stringify(menu)}`,
        },
        ...messages,
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`AI provider request failed (${response.status})`);
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content;
  if (!content || content.length > 8_000) throw new Error("AI returned an invalid response");
  const parsed = JSON.parse(content) as AssistantResult;
  if (typeof parsed.reply !== "string" || typeof parsed.readyToConfirm !== "boolean") throw new Error("AI returned an invalid response shape");
  return parsed;
}

export const Route = createFileRoute("/api/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async () => Response.json({ ok: true, service: "filapronta-whatsapp-webhook", provider: "evolution-api-v2" }),
      POST: async ({ request }) => {
        const secret = process.env["EVOLUTION_WEBHOOK_SECRET"];
        if (!secret) return Response.json({ ok: false, error: "Webhook não configurado." }, { status: 503 });
        if (!safeEqual(request.headers.get("x-webhook-secret") ?? "", secret)) {
          return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
        }

        let eventId = "";
        let admin: Awaited<typeof import("../../../integrations/supabase/client.server")>["supabaseAdmin"] | undefined;
        try {
          const size = Number(request.headers.get("content-length") ?? 0);
          if (size > 64_000) return Response.json({ ok: false, error: "Payload too large" }, { status: 413 });
          const payload = await request.json() as EvolutionWebhookPayload;
          const instance = payload.instance?.trim();
          const remoteJid = payload.data?.key?.remoteJid ?? "";
          const messageId = payload.data?.key?.id ?? "";
          const text = payload.data?.message?.conversation ?? payload.data?.message?.extendedTextMessage?.text ?? "";
          if (!instance || !remoteJid || !messageId || !text.trim()) return Response.json({ ok: true, ignored: "unsupported_event" });
          if (payload.data?.key?.fromMe) return Response.json({ ok: true, ignored: "fromMe" });

          const { supabaseAdmin } = await import("../../../integrations/supabase/client.server");
          admin = supabaseAdmin;
          const { data: integration, error: integrationError } = await admin
            .from("establishment_integrations")
            .select("id, establishment_id, status, external_account_id")
            .eq("provider", "whatsapp").eq("status", "connected").eq("external_account_id", instance).maybeSingle();
          if (integrationError) throw integrationError;
          if (!integration) return Response.json({ ok: false, error: "Instância não vinculada." }, { status: 404 });
          const { data: store, error: storeError } = await admin.from("establishments").select("slug, name").eq("id", integration.establishment_id).eq("is_active", true).maybeSingle();
          if (storeError) throw storeError;
          if (!store) return Response.json({ ok: false, error: "Loja indisponível." }, { status: 404 });

          const deliveryId = `${instance}:${messageId}`;
          const { data: insertedEvent, error: insertEventError } = await admin.from("whatsapp_webhook_events").insert({
            establishment_id: integration.establishment_id,
            delivery_id: deliveryId,
            event: payload.event ?? "messages.upsert",
            payload: payload as never,
          }).select("id").single();
          if (insertEventError?.code === "23505") {
            const { data: existing, error } = await admin.from("whatsapp_webhook_events").select("id, processed_at").eq("delivery_id", deliveryId).single();
            if (error) throw error;
            if (existing.processed_at) return Response.json({ ok: true, duplicate: true });
            eventId = existing.id;
            await admin.from("whatsapp_webhook_events").update({ attempts: 1, processing_error: null }).eq("id", eventId);
          } else if (insertEventError) {
            throw insertEventError;
          } else {
            if (!insertedEvent) throw new Error("Webhook event insert returned no row");
            eventId = insertedEvent.id;
          }

          const phoneDigits = (remoteJid.split("@")[0] ?? "").replace(/\D/g, "");
          if (phoneDigits.length < 10 || phoneDigits.length > 15) throw new Error("WhatsApp contact does not contain a valid phone number");
          const phone = `+${phoneDigits}`;
          const customerName = (payload.data?.pushName ?? "Cliente").slice(0, 120);
          const { data: customer, error: customerError } = await admin.from("customers")
            .upsert({ establishment_id: integration.establishment_id, phone, name: customerName }, { onConflict: "establishment_id,phone" }).select("id").single();
          if (customerError) throw customerError;

          const db = admin as unknown as import("@supabase/supabase-js").SupabaseClient;
          const { data: conversation, error: conversationError } = await db.from("conversations")
            .upsert({ establishment_id: integration.establishment_id, customer_id: customer.id, whatsapp_contact: remoteJid, mode: "agent", last_message_at: new Date().toISOString(), last_customer_message_at: new Date().toISOString() }, { onConflict: "establishment_id,whatsapp_contact" })
            .select("id, mode, order_draft").single();
          if (conversationError) throw conversationError;

          const { error: messageError } = await admin.from("messages").upsert({
            establishment_id: integration.establishment_id, conversation_id: conversation.id, direction: "inbound",
            provider_message_id: deliveryId, body: text.slice(0, 4000), message_type: "text", delivery_status: "accepted",
          }, { onConflict: "provider_message_id" });
          if (messageError) throw messageError;

          const { data: menuItems, error: menuError } = await admin.from("menu_items")
            .select("id, name, description, price_cents, is_active, preparation_minutes")
            .eq("establishment_id", integration.establishment_id).eq("is_active", true);
          if (menuError) throw menuError;
          const { data: options, error: optionsError } = await admin.from("item_options")
            .select("id, menu_item_id, name, price_cents, is_active")
            .eq("establishment_id", integration.establishment_id).eq("is_active", true);
          if (optionsError) throw optionsError;
          const menu = (menuItems ?? []).map((item) => ({
            id: item.id, name: item.name, description: item.description,
            price: money(item.price_cents),
            options: (options ?? []).filter((option) => option.menu_item_id === item.id).map((option) => ({ id: option.id, name: option.name, price: money(option.price_cents) })),
          }));

          let assistantText = "";
          let order: unknown;
          let replacementDraftSaved = false;
          const pendingDraft = conversation.order_draft as OrderDraft | null;
          const evolutionUrl = process.env["EVOLUTION_API_URL"];
          const evolutionKey = process.env["EVOLUTION_API_KEY"];
          const userConfirmed = Boolean(pendingDraft && isConfirmation(text));
          if (conversation.mode === "human") {
            assistantText = "Recebi sua mensagem e deixei registrada para a equipe responder.";
          } else if (userConfirmed && pendingDraft) {
            const rpcClient = admin as unknown as {
              rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
            };
            const { data, error } = await rpcClient.rpc("create_customer_order", {
              p_slug: store.slug, p_customer_name: pendingDraft.customerName, p_customer_phone: phone,
              p_fulfillment: pendingDraft.fulfillment, p_delivery_address: pendingDraft.address ?? null,
              p_items: pendingDraft.items.map((item) => ({ menu_item_id: item.menuItemId, quantity: item.quantity, options: item.selectedOptions })),
              p_channel: "whatsapp", p_idempotency_key: `whatsapp:${conversation.id}:${messageId}`, p_conversation_id: conversation.id,
            });
            if (error) throw error;
            order = data as { code: string; tracking_token: string; estimated_wait_max: number };
            const created = order as { code: string; tracking_token: string; estimated_wait_max: number };
            assistantText = `Pedido ${created.code} confirmado! Previsão de até ${created.estimated_wait_max} min. Acompanhe por este link: ${new URL(`/acompanhar?token=${encodeURIComponent(created.tracking_token)}`, new URL(request.url).origin).toString()}`;
          } else {
            const aiApiKey = process.env["AI_API_KEY"];
            const aiApiUrl = process.env["AI_API_URL"] ?? "https://api.openai.com/v1";
            const aiModel = process.env["AI_MODEL"] ?? "gpt-4o-mini";
            if (!aiApiKey || !evolutionUrl || !evolutionKey) throw new Error("WhatsApp AI/Evolution server secrets are not configured");

            const { data: history, error: historyError } = await admin.from("messages").select("direction, body, created_at")
              .eq("conversation_id", conversation.id).order("created_at", { ascending: false }).limit(16);
            if (historyError) throw historyError;
            const aiResult = await getAssistantReply(aiApiUrl, aiApiKey, aiModel, (history ?? []).reverse().map((message) => ({
              role: message.direction === "inbound" ? "user" as const : "assistant" as const,
              content: message.body.slice(0, 4000),
            })), menu);

            if (aiResult.readyToConfirm && aiResult.order) {
              const candidate = aiResult.order;
              const canonicalItems = (candidate.items ?? []).map((item) => {
                const menuItem = menuItems?.find((entry) => entry.id === item.menuItemId && entry.is_active);
                if (!menuItem || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50) throw new Error("Assistant returned an invalid menu item");
                const selectedOptions = item.selectedOptions ?? [];
                const allowedOptions = (options ?? []).filter((option) => option.menu_item_id === menuItem.id && option.is_active);
                if (selectedOptions.some((name) => !allowedOptions.some((option) => option.name === name))) throw new Error("Assistant returned an invalid item option");
                const itemOptions = selectedOptions.map((name) => allowedOptions.find((option) => option.name === name)!);
                return { menuItem, quantity: item.quantity, selectedOptions: itemOptions.map((option) => option.id), line: menuItem.price_cents * item.quantity + itemOptions.reduce((sum, option) => sum + option.price_cents * item.quantity, 0), options: itemOptions };
              });
              const fulfillment = candidate.fulfillment;
              const address = candidate.address?.trim() ?? "";
              if (!canonicalItems.length || (fulfillment !== "pickup" && fulfillment !== "delivery") || (fulfillment === "delivery" && address.length < 5)) {
                assistantText = aiResult.reply.slice(0, 1500);
              } else {
                const draft: OrderDraft = {
                  customerName: (candidate.customerName?.trim() || customerName).slice(0, 120),
                  fulfillment,
                  ...(fulfillment === "delivery" ? { address } : {}),
                  items: canonicalItems.map(({ menuItem, quantity, selectedOptions }) => ({ menuItemId: menuItem.id, quantity, selectedOptions })),
                };
                await db.from("conversations").update({ order_draft: draft }).eq("id", conversation.id);
                replacementDraftSaved = true;
                const total = canonicalItems.reduce((sum, item) => sum + item.line, 0);
                const itemLines = canonicalItems.map((item) => `• ${item.quantity}× ${item.menuItem.name}${item.options.length ? ` (${item.options.map((option) => option.name).join(", ")})` : ""} — ${money(item.line)}`);
                assistantText = `Resumo do pedido na ${store.name}:\n${itemLines.join("\n")}\n\n${fulfillment === "delivery" ? `Entrega: ${address}` : "Retirada na loja"}\nTotal: ${money(total)}\n\nPara confirmar, responda SIM. Para alterar algo, me diga o que mudar.`;
              }
            } else {
              assistantText = aiResult.reply.slice(0, 1500);
            }
          }

          if (!evolutionUrl || !evolutionKey) throw new Error("Evolution server secrets are not configured");
          const number = remoteJid.split("@")[0] ?? "";
          const sent = await sendEvolutionText(evolutionUrl!, evolutionKey!, instance, number, assistantText);
          const { error: outboundError } = await admin.from("messages").upsert({
            establishment_id: integration.establishment_id, conversation_id: conversation.id, direction: "outbound",
            provider_message_id: sent.key?.id ?? `reply:${deliveryId}`, body: assistantText,
            message_type: order ? "order_confirmation" : conversation.mode === "agent" ? "assistant" : "text",
            delivery_status: "accepted",
          }, { onConflict: "provider_message_id" });
          if (outboundError) throw outboundError;
          if (userConfirmed || (pendingDraft && !replacementDraftSaved)) {
            await db.from("conversations").update({ order_draft: null }).eq("id", conversation.id);
          }

          const { error: processedError } = await admin.from("whatsapp_webhook_events").update({ processed_at: new Date().toISOString(), processing_error: null }).eq("id", eventId);
          if (processedError) throw processedError;
          return Response.json({ ok: true, conversationId: conversation.id, order });
        } catch (error) {
          console.error("WhatsApp webhook processing failed", error);
          if (admin && eventId) {
            const { error: updateError } = await admin.from("whatsapp_webhook_events").update({
              attempts: 1, processing_error: error instanceof Error ? error.message.slice(0, 500) : "Processing failed",
            }).eq("id", eventId);
            if (updateError) console.error("Failed to record WhatsApp webhook error", updateError);
          }
          return Response.json({ ok: false, error: "Não foi possível processar a mensagem." }, { status: 503 });
        }
      },
    },
  },
});
