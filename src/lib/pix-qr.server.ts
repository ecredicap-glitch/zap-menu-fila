import QRCode from "qrcode";
import { buildPixPayload } from "./pix";

export async function createPixQr(input: Parameters<typeof buildPixPayload>[0]) {
  const payload = buildPixPayload(input);
  const svg = await QRCode.toString(payload, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return { payload, qrDataUrl: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) };
}
