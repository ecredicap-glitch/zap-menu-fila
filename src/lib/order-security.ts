export const MAX_ORDER_BODY_CHARS = 32_000;

export function parseOrderBody(
  rawBody: string,
): { ok: true; data: unknown } | { ok: false; status: 400 | 413; error: string } {
  if (rawBody.length > MAX_ORDER_BODY_CHARS) {
    return { ok: false, status: 413, error: "Pedido muito grande." };
  }
  try {
    return { ok: true, data: JSON.parse(rawBody) };
  } catch {
    return { ok: false, status: 400, error: "Pedido inválido." };
  }
}

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string | null,
  secret: string | undefined,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; status: 403; error: string }> {
  if (!secret) {
    console.warn("TURNSTILE_SECRET_KEY not configured; skipping Turnstile verification");
    return { ok: true };
  }
  if (!token) {
    return {
      ok: false,
      status: 403,
      error: "Verificação de segurança falhou. Atualize a página e tente de novo.",
    };
  }
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp) body.set("remoteip", remoteIp);
    const res = await fetchFn(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(5_000),
      },
    );
    const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
    if (!res.ok || !data?.success) {
      return {
        ok: false,
        status: 403,
        error: "Verificação de segurança falhou. Atualize a página e tente de novo.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 403,
      error: "Verificação de segurança falhou. Atualize a página e tente de novo.",
    };
  }
}
