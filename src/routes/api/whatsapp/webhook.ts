import { createFileRoute } from "@tanstack/react-router";

interface EvolutionWebhookPayload {
  event?: string;
  instance?: string;
  data?: {
    key?: {
      remoteJid?: string;
      fromMe?: boolean;
      id?: string;
    };
    pushName?: string;
    message?: {
      conversation?: string;
      extendedTextMessage?: {
        text?: string;
      };
    };
  };
}

export const Route = createFileRoute("/api/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async () => {
        return Response.json({
          ok: true,
          service: "filapronta-whatsapp-webhook",
          provider: "evolution-api-v2",
        });
      },
      POST: async ({ request }) => {
        try {
          const payload = (await request.json()) as EvolutionWebhookPayload;
          const event = payload.event ?? "unknown";
          const fromMe = payload.data?.key?.fromMe ?? false;

          if (fromMe) {
            return Response.json({ ok: true, ignored: "fromMe" });
          }

          const remoteJid = payload.data?.key?.remoteJid ?? "";
          const senderName = payload.data?.pushName ?? "Cliente";
          const text =
            payload.data?.message?.conversation ??
            payload.data?.message?.extendedTextMessage?.text ??
            "";

          return Response.json({
            ok: true,
            event,
            instance: payload.instance ?? null,
            remoteJid,
            senderName,
            text,
          });
        } catch {
          return Response.json(
            { ok: false, error: "Invalid webhook payload" },
            { status: 400 }
          );
        }
      },
    },
  },
});
