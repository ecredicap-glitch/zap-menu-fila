export function isHumanRequest(text: string): boolean {
  return /\b(atendente|falar com (alguém|alguem|uma pessoa|humano)|atendimento humano)\b/i.test(
    text,
  );
}

export function isHumanActive(mode: string, humanUntil: string | null, now = Date.now()): boolean {
  return mode === "human" || Boolean(humanUntil && new Date(humanUntil).getTime() > now);
}
