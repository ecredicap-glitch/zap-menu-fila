/** Horários por dia da semana (0 = domingo). Objeto vazio significa sempre aberta. */
export type OpeningHours = Partial<Record<string, { open: string; close: string }>>;

export const weekDays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export const timezones = [
  { value: "America/Sao_Paulo", label: "Brasília" },
  { value: "America/Cuiaba", label: "Mato Grosso" },
  { value: "America/Manaus", label: "Amazonas" },
  { value: "America/Rio_Branco", label: "Acre" },
  { value: "America/Noronha", label: "Fernando de Noronha" },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseOpeningHours(value: unknown): OpeningHours {
  if (typeof value !== "object" || value === null) return {};
  const result: OpeningHours = {};
  for (const [day, slot] of Object.entries(value)) {
    const { open, close } = (slot ?? {}) as { open?: unknown; close?: unknown };
    if (
      /^[0-6]$/.test(day) &&
      typeof open === "string" &&
      typeof close === "string" &&
      TIME.test(open) &&
      TIME.test(close)
    )
      result[day] = { open, close };
  }
  return result;
}

/** Espelha public.is_store_open; a recusa definitiva é feita no banco. */
export function isStoreOpen(hours: OpeningHours, timezone: string, now = new Date()): boolean {
  if (Object.keys(hours).length === 0) return true;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts["weekday"] ?? "");
  const time = `${parts["hour"]}:${parts["minute"]}`;
  const today = hours[String(day)];
  const yesterday = hours[String((day + 6) % 7)];
  if (today && time >= today.open && (today.close <= today.open || time < today.close)) return true;
  return Boolean(yesterday && yesterday.close <= yesterday.open && time < yesterday.close);
}
