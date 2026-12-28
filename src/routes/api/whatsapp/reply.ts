import { createFileRoute } from "@tanstack/react-router";

interface ReplyRequest {
  conversationId?: string;
  text?: string;
}

export const Route = createFileRoute("/api/whatsapp/reply")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization") ?? "";
        if (!auth.startsWith("Bearer "))
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        try {
          const { supabaseAdmin } = await import("../../../integrations/supabase/client.server");
          const token = auth.slice(7);
          const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
          if (authError || !userData.user)
            return Response.json({ error: "Unauthorized" }, { status: 401 });

          const body = (await request.json()) as ReplyRequest;
          const text = body.text?.trim() ?? "";
          if (
            !body.conversationId ||
            !/^[0-9a-f-]{36}$/i.test(body.conversationId) ||
            !text ||
            text.length > 2000
          ) {
            return Response.json({ error: "Mensagem inválida." }, { status: 400 });
          }

          const { data: roles, error: rolesError } = await supabaseAdmin
            .from("user_roles")
            .select("establishment_id")
            .eq("user_id", userData.user.id)
            .in("role", ["owner", "attendant"]);
          if (rolesError) throw rolesError;
          const establishmentIds = (roles ?? []).map((role) => role.establishment_id);
          if (!establishmentIds.length)
            return Response.json({ error: "Acesso negado." }, { status: 403 });

          const { data: conversation, error: conversationError } = await supabaseAdmin
            .from("conversations")
            .select("id, establishment_id, whatsapp_contact, mode")
            .eq("id", body.conversationId)
            .in("establishment_id", establishmentIds)
            .maybeSingle();
          if (conversationError) throw conversationError;
          if (!conversation)
            return Response.json({ error: "Conversa não encontrada." }, { status: 404 });

          const baseUrl = process.env["EVOLUTION_API_URL"];
          const apiKey = process.env["EVOLUTION_API_KEY"];
          const { data: integration, error: integrationError } = await supabaseAdmin
            .from("establishment_integrations")
            .select("external_account_id")
            .eq("establishment_id", conversation.establishment_id)
            .eq("provider", "whatsapp")
            .eq("status", "connected")
            .maybeSingle();
          if (integrationError) throw integrationError;
          if (!baseUrl || !apiKey || !integration?.external_account_id) {
            return Response.json(
              { error: "A conexão de envio do WhatsApp ainda não está configurada." },
              { status: 503 },
            );
          }

          const number = conversation.whatsapp_contact.split("@")[0] ?? "";
          const response = await fetch(
            `${baseUrl.replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(integration.external_account_id)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json", apikey: apiKey },
              body: JSON.stringify({ number, text }),
              signal: AbortSignal.timeout(15_000),
            },
          );
          if (!response.ok) throw new Error(`Evolution send failed (${response.status})`);
          const sent = (await response.json()) as { key?: { id?: string } };
          const providerId = sent.key?.id ?? crypto.randomUUID();
          const { error: insertError } = await supabaseAdmin.from("messages").insert({
            establishment_id: conversation.establishment_id,
            conversation_id: conversation.id,
            direction: "outbound",
            provider_message_id: providerId,
            body: text,
            message_type: "text",
            delivery_status: "accepted",
            sender_type: "human_panel",
            sender_user_id: userData.user.id,
          });
          if (insertError) throw insertError;
          const { error: updateError } = await supabaseAdmin
            .from("conversations")
            .update({
              last_message_at: new Date().toISOString(),
              last_message_preview: text.slice(0, 80),
              mode: "human",
              assigned_to: userData.user.id,
              needs_human: false,
            })
            .eq("id", conversation.id);
          if (updateError) throw updateError;
          return Response.json({ ok: true });
        } catch (error) {
          console.error("Failed to send WhatsApp reply", error);
          return Response.json({ error: "Não foi possível enviar a mensagem." }, { status: 503 });
        }
      },
    },
  },
});
