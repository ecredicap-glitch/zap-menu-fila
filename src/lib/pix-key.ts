export type PixKeyResult =
  | { ok: true; key: string }
  | { ok: false; error: string };

function isValidCpf(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i);
    const rem = (sum * 10) % 11;
    return rem === 10 ? 0 : rem;
  };
  return calc(9) === Number(digits[9]) && calc(10) === Number(digits[10]);
}

function isValidCnpj(digits: string): boolean {
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  const calc = (len: number, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * weights[i];
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return calc(12, w1) === Number(digits[12]) && calc(13, w2) === Number(digits[13]);
}

export function normalizePixKey(type: string, value: string): PixKeyResult {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");

  switch (type) {
    case "cpf":
      if (!isValidCpf(digits)) {
        return { ok: false, error: "CPF inválido. Informe 11 dígitos válidos." };
      }
      return { ok: true, key: digits };

    case "cnpj":
      if (!isValidCnpj(digits)) {
        return { ok: false, error: "CNPJ inválido. Informe 14 dígitos válidos." };
      }
      return { ok: true, key: digits };

    case "phone": {
      const local =
        digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
          ? digits.slice(2)
          : digits;
      if (local.length !== 10 && local.length !== 11) {
        return {
          ok: false,
          error: "Telefone inválido. Informe DDD e número (10 ou 11 dígitos).",
        };
      }
      return { ok: true, key: `+55${local}` };
    }

    case "email": {
      const lower = trimmed.toLowerCase();
      if (lower.length > 77 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower)) {
        return { ok: false, error: "E-mail inválido para chave Pix (máx. 77 caracteres)." };
      }
      return { ok: true, key: lower };
    }

    case "random":
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          trimmed,
        )
      ) {
        return {
          ok: false,
          error: "Chave aleatória inválida. Deve ser um UUID com 36 caracteres.",
        };
      }
      return { ok: true, key: trimmed.toLowerCase() };

    default:
      return { ok: false, error: "Tipo de chave Pix inválido." };
  }
}
