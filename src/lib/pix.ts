export interface PixPayloadInput {
  key: string;
  receiverName: string;
  receiverCity: string;
  amountCents: number;
  txid: string;
}

export function crc16Ccitt(value: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(value)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const tlv = (id: string, value: string) => {
  if (value.length > 99) throw new Error("Campo Pix muito longo.");
  return id + String(value.length).padStart(2, "0") + value;
};
const merchantText = (value: string, max: number) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9 $%*+\-./:]/g, "").trim().slice(0, max);

export function buildPixPayload(input: PixPayloadInput): string {
  const key = input.key.trim();
  const name = merchantText(input.receiverName, 25);
  const city = merchantText(input.receiverCity, 15);
  const txid = input.txid.replace(/[^a-zA-Z0-9]/g, "").slice(0, 25);
  if (!/^[\x21-\x7e]{3,77}$/.test(key) || !name || !city || !txid ||
      !Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) throw new Error("Dados Pix inválidos.");
  const account = tlv("00", "br.gov.bcb.pix") + tlv("01", key);
  const payload = tlv("00", "01") + tlv("26", account) + tlv("52", "0000") +
    tlv("53", "986") + tlv("54", (input.amountCents / 100).toFixed(2)) + tlv("58", "BR") +
    tlv("59", name) + tlv("60", city) + tlv("62", tlv("05", txid)) + "6304";
  return payload + crc16Ccitt(payload);
}

export type PixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random";

export function validateAndNormalizePixKey(type: string, rawKey: string): string {
  const trimmed = rawKey.trim();
  const digits = trimmed.replace(/\D/g, "");
  switch (type) {
    case "cpf":
      if (digits.length !== 11) throw new Error("Chave Pix CPF deve conter exatamente 11 dígitos.");
      return digits;
    case "cnpj":
      if (digits.length !== 14) throw new Error("Chave Pix CNPJ deve conter exatamente 14 dígitos.");
      return digits;
    case "phone": {
      const local = digits.startsWith("55") && (digits.length === 12 || digits.length === 13) ? digits.slice(2) : digits;
      if (local.length !== 10 && local.length !== 11) {
        throw new Error("Chave Pix telefone deve conter DDD e número válidos.");
      }
      return `+55${local}`;
    }
    case "email":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) throw new Error("Chave Pix e-mail inválida.");
      return trimmed;
    case "random":
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
        throw new Error("Chave Pix aleatória deve estar no formato UUID (36 caracteres).");
      }
      return trimmed;
    default:
      throw new Error("Tipo de chave Pix inválido.");
  }
}
