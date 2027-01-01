import { createFileRoute } from "@tanstack/react-router";
import { orderRuleMessage } from "../../../lib/order-rules";
import { samePhone } from "../../../lib/phone";
import { isHumanActive, isHumanRequest } from "../../../lib/conversation-routing";

interface EvolutionWebhookPayload {
  event?: string;
  instance?: string;
  data?: {
    key?: { remoteJid?: string; fromMe?: boolean; id?: string };
    pushName?: string;
    message?: {
      conversation?: string;
      extendedTextMessage?: { text?: string };
      audioMessage?: unknown;
      imageMessage?: unknown;
    };
  };
}

interface OrderDraft {
  createdAt?: string;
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
  /^(sim|confirmo|pode confirmar|pode fechar|isso mesmo|perfeito|fechado|ok|okay)[.!\s]*$/i.test(
    text.trim(),
  );

const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

async function sendEvolutionText(
  baseUrl: string,
  apiKey: string,
  instance: string,
  number: string,
  text: string,
) {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(instance)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: apiKey },
    body: JSON.stringify({ number, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Evolution send failed (${response.status})`);
  return (await response.json()) as { key?: { id?: string } };
}

async function getAssistantReply(
  apiUrl: string,
  apiKey: string,
  model: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  menu: unknown,
): Promise<AssistantResult> {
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
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content;
  if (!content || content.length > 8_000) throw new Error("AI returned an invalid response");
  const parsed = JSON.parse(content) as AssistantResult;
  if (typeof parsed.reply !== "string" || typeof parsed.readyToConfirm !== "boolean")
    throw new Error("AI returned an invalid response shape");
  return parsed;
}

export const Route = createFileRoute("/api/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async () =>
        Response.json({
          ok: true,
          service: "filapronta-whatsapp-webhook",
          provider: "evolution-api-v2",
        }),
      POST: async ({ request }) => {
        const secret = process.env["EVOLUTION_WEBHOOK_SECRET"];
        if (!secret)
          return Response.json({ ok: false, error: "Webhook não configurado." }, { status: 503 });
        if (!safeEqual(request.headers.get("x-webhook-secret") ?? "", secret)) {
          return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
        }

        let eventId = "";
        let attemptCount = 1;
        let admin:
          | Awaited<typeof import("../../../integrations/supabase/client.server")>["supabaseAdmin"]
          | undefined;
        try {
          const size = Number(request.headers.get("content-length") ?? 0);
          if (size > 64_000)
            return Response.json({ ok: false, error: "Payload too large" }, { status: 413 });
          const payload = (await request.json()) as EvolutionWebhookPayload;
          const instance = payload.instance?.trim();
          const remoteJid = payload.data?.key?.remoteJid ?? "";
          const messageId = payload.data?.key?.id ?? "";
          if (/@(g\.us|newsletter|broadcast)$/i.test(remoteJid))
            return Response.json({ ok: true, ignored: "non_private" });
          if (/@lid$/i.test(remoteJid)) {
            console.warn("Ignoring unsupported WhatsApp @lid contact", { instance });
            return Response.json({ ok: true, ignored: "lid_unsupported" });
          }
          const mediaType = payload.data?.message?.audioMessage
            ? "audio"
            : payload.data?.message?.imageMessage
              ? "image"
              : null;
          const text =
            payload.data?.message?.conversation ??
            payload.data?.message?.extendedTextMessage?.text ??
            (mediaType === "audio" ? "[Áudio]" : mediaType === "image" ? "[Imagem]" : "");
          if (!instance || !remoteJid || !messageId || !text.trim())
            return Response.json({ ok: true, ignored: "unsupported_event" });
          const fromMe = Boolean(payload.data?.key?.fromMe);

          const { supabaseAdmin } = await import("../../../integrations/supabase/client.server");
          admin = supabaseAdmin;
          const { data: integration, error: integrationError } = await admin
            .from("establishment_integrations")
            .select("id, establishment_id, status, external_account_id")
            .eq("provider", "whatsapp")
            .eq("status", "connected")
            .eq("external_account_id", instance)
            .maybeSingle();
          if (integrationError) throw integrationError;
          if (!integration)
            return Response.json({ ok: false, error: "Instância não vinculada." }, { status: 404 });
          const { data: store, error: storeError } = await admin
            .from("establishments")
            .select("slug, name")
            .eq("id", integration.establishment_id)
            .eq("is_active", true)
            .maybeSingle();
          if (storeError) throw storeError;
          if (!store)
            return Response.json({ ok: false, error: "Loja indisponível." }, { status: 404 });

          const deliveryId = `${instance}:${messageId}`;
          const { data: insertedEvent, error: insertEventError } = await admin
            .from("whatsapp_webhook_events")
            .insert({
              establishment_id: integration.establishment_id,
              delivery_id: deliveryId,
              event: payload.event ?? "messages.upsert",
              payload: payload as never,
            })
            .select("id")
            .single();
          if (insertEventError?.code === "23505") {
            const { data: existing, error } = await admin
              .from("whatsapp_webhook_events")
              .select("id, processed_at, attempts")
              .eq("delivery_id", deliveryId)
              .single();
            if (error) throw error;
            if (existing.processed_at) return Response.json({ ok: true, duplicate: true });
            eventId = existing.id;
            attemptCount = (existing.attempts ?? 0) + 1;
            if (attemptCount > 3) {
              await admin
                .from("whatsapp_webhook_events")
                .update({
                  processed_at: new Date().toISOString(),
                  processing_error: "Retry limit reached",
                })
                .eq("id", eventId);
              return Response.json({ ok: true, ignored: "retry_limit" });
            }
            await admin
              .from("whatsapp_webhook_events")
              .update({ attempts: attemptCount, processing_error: null })
              .eq("id", eventId);
          } else if (insertEventError) {
            throw insertEventError;
          } else {
            if (!insertedEvent) throw new Error("Webhook event insert returned no row");
            eventId = insertedEvent.id;
          }

          const phoneDigits = (remoteJid.split("@")[0] ?? "").replace(/\D/g, "");
          if (phoneDigits.length < 10 || phoneDigits.length > 15)
            throw new Error("WhatsApp contact does not contain a valid phone number");
          const phone = `+${phoneDigits}`;
          const customerName = (fromMe ? "Cliente" : (payload.data?.pushName ?? "Cliente")).slice(
            0,
            120,
          );
          const { data: customer, error: customerError } = await admin
            .from("customers")
            .upsert(
              { establishment_id: integration.establishment_id, phone, name: customerName },
              { onConflict: "establishment_id,phone", ignoreDuplicates: fromMe },
            )
            .select("id")
            .maybeSingle();
          if (customerError) throw customerError;

          const customerId =
            customer?.id ??
            (
              await admin
                .from("customers")
                .select("id")
                .eq("establishment_id", integration.establishment_id)
                .eq("phone", phone)
                .single()
            ).data?.id;
          if (!customerId) throw new Error("Customer not found");

          const db = admin as unknown as import("@supabase/supabase-js").SupabaseClient;
          const { data: conversation, error: conversationError } = await db
            .from("conversations")
            .upsert(
              {
                establishment_id: integration.establishment_id,
                customer_id: customerId,
                whatsapp_contact: remoteJid,
                mode: "agent",
              },
              { onConflict: "establishment_id,whatsapp_contact", ignoreDuplicates: true },
            )
            .select("id, mode, order_draft, human_until, needs_human, unread_count")
            .maybeSingle();
          if (conversationError) throw conversationError;

          const existingConversation =
            conversation ??
            (
              await db
                .from("conversations")
                .select("id, mode, order_draft, human_until, needs_human, unread_count")
                .eq("establishment_id", integration.establishment_id)
                .eq("whatsapp_contact", remoteJid)
                .single()
            ).data;
          if (!existingConversation) throw new Error("Conversation not found");
          const current = existingConversation;

          if (fromMe) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            const { data: known, error: lookupError } = await db
              .from("messages")
              .select("id")
              .eq("establishment_id", integration.establishment_id)
              .in("provider_message_id", [messageId, deliveryId])
              .limit(1)
              .maybeSingle();
            if (lookupError) throw lookupError;
            if (!known) {
              const now = new Date();
              const { error: saveError } = await db.from("messages").insert({
                establishment_id: integration.establishment_id,
                conversation_id: current.id,
                direction: "outbound",
                provider_message_id: messageId,
                body: text.slice(0, 4000),
                message_type: "text",
                delivery_status: "accepted",
                sender_type: "human_phone",
              });
              if (saveError) throw saveError;
              const { error: updateError } = await db
                .from("conversations")
                .update({
                  human_until: new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString(),
                  needs_human: false,
                  last_message_at: now.toISOString(),
                  last_message_preview: text.slice(0, 80),
                })
                .eq("id", current.id);
              if (updateError) throw updateError;
            }
            const { error: doneError } = await db
              .from("whatsapp_webhook_events")
              .update({ processed_at: new Date().toISOString() })
              .eq("id", eventId);
            if (doneError) throw doneError;
            return Response.json({ ok: true, ignored: Boolean(known) });
          }

          const { data: incoming, error: messageError } = await db
            .from("messages")
            .upsert(
              {
                establishment_id: integration.establishment_id,
                conversation_id: current.id,
                direction: "inbound",
                sender_type: "customer",
                provider_message_id: deliveryId,
                body: text.slice(0, 4000),
                message_type: mediaType ?? "text",
                delivery_status: "accepted",
              },
              { onConflict: "provider_message_id", ignoreDuplicates: true },
            )
            .select("id")
            .maybeSingle();
          if (messageError) throw messageError;
          const humanActive = isHumanActive(current.mode, current.human_until);
          if (incoming) {
            for (let attempt = 0; attempt < 8; attempt++) {
              const { data: state, error: readError } = await db
                .from("conversations")
                .select("unread_count")
                .eq("id", current.id)
                .single();
              if (readError || !state) throw readError ?? new Error("Conversation not found");
              const now = new Date().toISOString();
              const { data: updated, error: updateError } = await db
                .from("conversations")
                .update({
                  unread_count: state.unread_count + 1,
                  last_message_preview: text.slice(0, 80),
                  last_message_at: now,
                  last_customer_message_at: now,
                  ...(humanActive ? { needs_human: true } : {}),
                })
                .eq("id", current.id)
                .eq("unread_count", state.unread_count)
                .select("id")
                .maybeSingle();
              if (updateError) throw updateError;
              if (updated) break;
              if (attempt === 7) throw new Error("Conversation update conflict");
            }
          }
          if (humanActive) {
            const { error: updateError } = await db
              .from("conversations")
              .update({ needs_human: true })
              .eq("id", current.id);
            if (updateError) throw updateError;
            const { error: doneError } = await db
              .from("whatsapp_webhook_events")
              .update({ processed_at: new Date().toISOString() })
              .eq("id", eventId);
            if (doneError) throw doneError;
            return Response.json({ ok: true, conversationId: current.id });
          }

          const { data: menuItems, error: menuError } = await admin
            .from("menu_items")
            .select("id, name, description, price_cents, is_active, preparation_minutes")
            .eq("establishment_id", integration.establishment_id)
            .eq("is_active", true);
          if (menuError) throw menuError;
          const { data: options, error: optionsError } = await admin
            .from("item_options")
            .select("id, menu_item_id, name, price_cents, is_active")
            .eq("establishment_id", integration.establishment_id)
            .eq("is_active", true);
          if (optionsError) throw optionsError;
          const menu = (menuItems ?? []).map((item) => ({
            id: item.id,
            name: item.name,
            description: item.description,
            price: money(item.price_cents),
            options: (options ?? [])
              .filter((option) => option.menu_item_id === item.id)
              .map((option) => ({
                id: option.id,
                name: option.name,
                price: money(option.price_cents),
              })),
          }));

          let assistantText = "";
          let order: unknown;
          let replacementDraftSaved = false;
          const storedDraft = current.order_draft as OrderDraft | null;
          const pendingDraft =
            storedDraft?.createdAt &&
            Date.now() - Date.parse(storedDraft.createdAt) < 30 * 60 * 1000
              ? storedDraft
              : null;
          if (storedDraft && !pendingDraft) {
            const { error: draftError } = await db
              .from("conversations")
              .update({ order_draft: null })
              .eq("id", current.id);
            if (draftError) throw draftError;
          }
          const evolutionUrl = process.env["EVOLUTION_API_URL"];
          const evolutionKey = process.env["EVOLUTION_API_KEY"];
          const aiEnabled = process.env["WHATSAPP_AI_ENABLED"] === "true";
          const userConfirmed = Boolean(aiEnabled && pendingDraft && isConfirmation(text));
          const requestHuman = isHumanRequest(text);
          let handoff = requestHuman;
          if (mediaType) {
            assistantText =
              "Recebi sua mensagem. A equipe pode ajudar por aqui. Se puder, envie os detalhes em texto.";
            handoff = true;
          } else if (!aiEnabled) {
            const orderCode = text.toUpperCase().match(/\bFP-[A-Z0-9]{6}\b/)?.[0];
            if (orderCode) {
              const { data: found, error: lookupError } = await db
                .from("orders")
                .select("id, code, status, estimated_wait_max, conversation_id, customers(phone)")
                .eq("establishment_id", integration.establishment_id)
                .eq("code", orderCode)
                .maybeSingle();
              if (lookupError) throw lookupError;
              const orderCustomer = Array.isArray(found?.customers)
                ? found?.customers[0]
                : found?.customers;
              if (found && samePhone(orderCustomer?.phone, phone)) {
                const labels: Record<string, string> = {
                  received: "recebido",
                  confirmed: "confirmado",
                  preparing: "em preparo",
                  ready: "pronto",
                  out_for_delivery: "saiu para entrega",
                  completed: "concluído",
                  cancelled: "cancelado",
                };
                assistantText =
                  "Pedido " +
                  found.code +
                  ": " +
                  (labels[found.status] ?? found.status) +
                  ". Previsão de até " +
                  found.estimated_wait_max +
                  " min.";
                if (!found.conversation_id) {
                  const { error: linkError } = await db
                    .from("orders")
                    .update({ conversation_id: current.id })
                    .eq("id", found.id)
                    .eq("establishment_id", integration.establishment_id)
                    .is("conversation_id", null);
                  if (linkError) throw linkError;
                }
              } else {
                assistantText =
                  "Não encontrei esse pedido na loja. Confira o código ou aguarde a equipe.";
                handoff = true;
              }
            } else {
              const { data: recent, error: recentError } = await db
                .from("messages")
                .select("id")
                .eq("conversation_id", current.id)
                .eq("sender_type", "assistant")
                .gte("created_at", new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString())
                .limit(1)
                .maybeSingle();
              if (recentError) throw recentError;
              if (!recent) {
                const publicUrl = process.env["PUBLIC_APP_URL"];
                if (!publicUrl) throw new Error("PUBLIC_APP_URL is not configured");
                const menuUrl = new URL(
                  "/loja/" + encodeURIComponent(store.slug),
                  publicUrl,
                ).toString();
                assistantText =
                  "Olá! Você está falando com " +
                  store.name +
                  ". Faça seu pedido pelo cardápio: " +
                  menuUrl +
                  ". Nossa equipe atende suas dúvidas por aqui.";
                handoff = false;
              } else if (current.needs_human) {
                const { error: doneError } = await db
                  .from("whatsapp_webhook_events")
                  .update({ processed_at: new Date().toISOString() })
                  .eq("id", eventId);
                if (doneError) throw doneError;
                return Response.json({ ok: true, conversationId: current.id });
              } else {
                assistantText = "A equipe vai atender você em instantes.";
                handoff = true;
              }
            }
          } else if (requestHuman) {
            assistantText = "Vou chamar a equipe. Um atendente vai responder por aqui.";
          } else if (userConfirmed && pendingDraft) {
            const rpcClient = admin as unknown as {
              rpc: (
                name: string,
                args: Record<string, unknown>,
              ) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
            };
            const { data, error } = await rpcClient.rpc("create_customer_order", {
              p_slug: store.slug,
              p_customer_name: pendingDraft.customerName,
              p_customer_phone: phone,
              p_fulfillment: pendingDraft.fulfillment,
              p_delivery_address: pendingDraft.address ?? null,
              p_items: pendingDraft.items.map((item) => ({
                menu_item_id: item.menuItemId,
                quantity: item.quantity,
                options: item.selectedOptions,
              })),
              p_channel: "whatsapp",
              p_idempotency_key: `whatsapp:${current.id}:${messageId}`,
              p_conversation_id: current.id,
            });
            const ruleMessage = orderRuleMessage(error?.code);
            if (error && !ruleMessage) throw error;
            const publicUrl = process.env["PUBLIC_APP_URL"];
            if (!publicUrl) throw new Error("PUBLIC_APP_URL is not configured");
            if (ruleMessage) {
              assistantText = `${ruleMessage} Confira o cardápio: ${new URL("/loja/" + encodeURIComponent(store.slug), publicUrl).toString()}`;
            } else {
              order = data;
              const created = data as {
                code: string;
                tracking_token: string;
                estimated_wait_max: number;
              };
              assistantText = `Pedido ${created.code} confirmado! Previsão de até ${created.estimated_wait_max} min. Acompanhe por este link: ${new URL(`/acompanhar?token=${encodeURIComponent(created.tracking_token)}`, publicUrl).toString()}`;
            }
          } else {
            const aiApiKey = process.env["AI_API_KEY"];
            const aiApiUrl = process.env["AI_API_URL"] ?? "https://api.openai.com/v1";
            const aiModel = process.env["AI_MODEL"] ?? "gpt-4o-mini";
            if (!aiApiKey || !evolutionUrl || !evolutionKey)
              throw new Error("WhatsApp AI/Evolution server secrets are not configured");

            const { data: history, error: historyError } = await admin
              .from("messages")
              .select("direction, body, created_at")
              .eq("conversation_id", current.id)
              .order("created_at", { ascending: false })
              .limit(16);
            if (historyError) throw historyError;
            const aiMessages = (history ?? []).reverse().map((message) => ({
              role: message.direction === "inbound" ? ("user" as const) : ("assistant" as const),
              content: message.body.slice(0, 4000),
            }));
            let aiResult: AssistantResult;
            try {
              aiResult = await getAssistantReply(aiApiUrl, aiApiKey, aiModel, aiMessages, menu);
            } catch {
              try {
                aiResult = await getAssistantReply(aiApiUrl, aiApiKey, aiModel, aiMessages, menu);
              } catch {
                handoff = true;
                aiResult = {
                  reply: "Vou chamar a equipe. Um atendente vai responder por aqui.",
                  readyToConfirm: false,
                };
              }
            }
            if (/não (entendi|compreendi)|nao (entendi|compreendi)/i.test(aiResult.reply)) {
              handoff = true;
              aiResult = {
                reply: "Vou chamar a equipe. Um atendente vai responder por aqui.",
                readyToConfirm: false,
              };
            }

            if (aiResult.readyToConfirm && aiResult.order) {
              const candidate = aiResult.order;
              const canonicalItems = (candidate.items ?? []).map((item) => {
                const menuItem = menuItems?.find(
                  (entry) => entry.id === item.menuItemId && entry.is_active,
                );
                if (
                  !menuItem ||
                  !Number.isInteger(item.quantity) ||
                  item.quantity < 1 ||
                  item.quantity > 50
                )
                  throw new Error("Assistant returned an invalid menu item");
                const selectedOptions = item.selectedOptions ?? [];
                const allowedOptions = (options ?? []).filter(
                  (option) => option.menu_item_id === menuItem.id && option.is_active,
                );
                if (
                  selectedOptions.some(
                    (name) => !allowedOptions.some((option) => option.name === name),
                  )
                )
                  throw new Error("Assistant returned an invalid item option");
                const itemOptions = selectedOptions.map((name) =>
                  allowedOptions.find((option) => option.name === name)!,
                );
                return {
                  menuItem,
                  quantity: item.quantity,
                  selectedOptions: itemOptions.map((option) => option.id),
                  line:
                    menuItem.price_cents * item.quantity +
                    itemOptions.reduce(
                      (sum, option) => sum + option.price_cents * item.quantity,
                      0,
                    ),
                  options: itemOptions,
                };
              });
              const fulfillment = candidate.fulfillment;
              const address = candidate.address?.trim() ?? "";
              // A taxa depende do bairro, que só o cardápio coleta.
              const { data: zones } = await db
                .from("delivery_zones")
                .select("id")
                .eq("establishment_id", integration.establishment_id)
                .eq("is_active", true)
                .limit(1);
              if (fulfillment === "delivery" && zones?.length) {
                const publicUrl = process.env["PUBLIC_APP_URL"];
                if (!publicUrl) throw new Error("PUBLIC_APP_URL is not configured");
                const menuUrl = new URL("/loja/" + encodeURIComponent(store.slug), publicUrl);
                assistantText = `Para entrega, finalize pelo cardápio, onde você escolhe o bairro e vê a taxa: ${menuUrl.toString()}`;
              } else if (
                !canonicalItems.length ||
                (fulfillment !== "pickup" && fulfillment !== "delivery") ||
                (fulfillment === "delivery" && address.length < 5)
              ) {
                assistantText = aiResult.reply.slice(0, 1500);
              } else {
                const draft: OrderDraft = {
                  createdAt: new Date().toISOString(),
                  customerName: (candidate.customerName?.trim() || customerName).slice(0, 120),
                  fulfillment,
                  ...(fulfillment === "delivery" ? { address } : {}),
                  items: canonicalItems.map(({ menuItem, quantity, selectedOptions }) => ({
                    menuItemId: menuItem.id,
                    quantity,
                    selectedOptions,
                  })),
                };
                await db.from("conversations").update({ order_draft: draft }).eq("id", current.id);
                replacementDraftSaved = true;
                const total = canonicalItems.reduce((sum, item) => sum + item.line, 0);
                const itemLines = canonicalItems.map(
                  (item) =>
                    `• ${item.quantity}× ${item.menuItem.name}${item.options.length ? ` (${item.options.map((option) => option.name).join(", ")})` : ""} — ${money(item.line)}`,
                );
                assistantText = `Resumo do pedido na ${store.name}:\n${itemLines.join("\n")}\n\n${fulfillment === "delivery" ? `Entrega: ${address}` : "Retirada na loja"}\nTotal: ${money(total)}\n\nPara confirmar, responda SIM. Para alterar algo, me diga o que mudar.`;
              }
            } else {
              assistantText = aiResult.reply.slice(0, 1500);
            }
          }

          if (!evolutionUrl || !evolutionKey)
            throw new Error("Evolution server secrets are not configured");
          const number = remoteJid.split("@")[0] ?? "";
          const sent = await sendEvolutionText(
            evolutionUrl!,
            evolutionKey!,
            instance,
            number,
            assistantText,
          );
          const { error: outboundError } = await admin.from("messages").upsert(
            {
              establishment_id: integration.establishment_id,
              conversation_id: current.id,
              direction: "outbound",
              sender_type: "assistant",
              provider_message_id: sent.key?.id ?? `reply:${deliveryId}`,
              body: assistantText,
              message_type: order ? "order_confirmation" : "assistant",
              delivery_status: "accepted",
            },
            { onConflict: "provider_message_id" },
          );
          if (outboundError) throw outboundError;
          if (userConfirmed || (pendingDraft && !replacementDraftSaved)) {
            await db.from("conversations").update({ order_draft: null }).eq("id", current.id);
          }
          const { error: previewError } = await db
            .from("conversations")
            .update({
              last_message_at: new Date().toISOString(),
              last_message_preview: assistantText.slice(0, 80),
              ...(handoff ? { needs_human: true } : {}),
            })
            .eq("id", current.id);
          if (previewError) throw previewError;

          const { error: processedError } = await admin
            .from("whatsapp_webhook_events")
            .update({ processed_at: new Date().toISOString(), processing_error: null })
            .eq("id", eventId);
          if (processedError) throw processedError;
          return Response.json({ ok: true, conversationId: current.id, order });
        } catch (error) {
          console.error("WhatsApp webhook processing failed", error);
          if (admin && eventId) {
            const { error: updateError } = await admin
              .from("whatsapp_webhook_events")
              .update({
                attempts: attemptCount,
                processing_error:
                  error instanceof Error ? error.message.slice(0, 500) : "Processing failed",
              })
              .eq("id", eventId);
            if (updateError) console.error("Failed to record WhatsApp webhook error", updateError);
          }
          return Response.json(
            { ok: false, error: "Não foi possível processar a mensagem." },
            { status: 503 },
          );
        }
      },
    },
  },
});
