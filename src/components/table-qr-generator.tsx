import { useState } from "react";
import { buildTableLinks } from "../lib/table-orders";

export function TableQrGenerator({ storeSlug }: { storeSlug: string }) {
  const [totalTables, setTotalTables] = useState(10);
  const [baseUrl, setBaseUrl] = useState("");
  const [codes, setCodes] = useState<Array<{ table: string; url: string; image: string }>>([]);
  const [notice, setNotice] = useState("");
  const [generating, setGenerating] = useState(false);
  const generate = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice("");
    setCodes([]);
    setGenerating(true);
    try {
      const links = buildTableLinks(baseUrl, storeSlug, totalTables);
      const { default: QRCode } = await import("qrcode");
      const result = await Promise.all(
        links.map(async (link) => ({
          ...link,
          image: await QRCode.toDataURL(link.url, {
            width: 240,
            margin: 4,
            errorCorrectionLevel: "M",
          }),
        })),
      );
      setCodes(result);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível gerar os códigos.");
    } finally {
      setGenerating(false);
    }
  };
  const print = async () => {
    const popup = window.open("", "_blank");
    if (!popup) {
      setNotice("Permita abrir uma nova janela para imprimir as mesas.");
      return;
    }
    popup.opener = null;
    popup.document.title = "Mesas — FilaPronta";
    const style = popup.document.createElement("style");
    style.textContent =
      "body{font-family:Arial,sans-serif;color:#000;background:#fff}main{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}section{text-align:center;border:1px solid #ccc;padding:16px;break-inside:avoid}img{width:180px;height:180px}p{overflow-wrap:anywhere;font-size:10px}@page{size:A4;margin:12mm}";
    popup.document.head.append(style);
    const main = popup.document.createElement("main");
    const images = codes.map((code) => {
      const card = popup.document.createElement("section");
      const title = popup.document.createElement("h2");
      title.textContent = `Mesa ${code.table}`;
      const image = popup.document.createElement("img");
      image.src = code.image;
      image.alt = `QR Code da mesa ${code.table}`;
      const text = popup.document.createElement("p");
      text.textContent = code.url;
      card.append(title, image, text);
      main.append(card);
      return image;
    });
    popup.document.body.append(main);
    try {
      await Promise.all(images.map((image) => image.decode()));
      popup.focus();
      popup.print();
    } catch {
      setNotice("Não foi possível preparar a impressão. Gere os códigos novamente.");
      popup.close();
    }
  };
  return (
    <section className="fp-card space-y-5 p-5">
      <div>
        <h3 className="text-xl font-bold">QR Codes das mesas</h3>
        <p className="mt-2 text-sm text-luxury-text-body">
          Gere e imprima os códigos para os clientes pedirem na própria mesa.
        </p>
      </div>
      <p className="text-sm text-luxury-support-warning">
        Use o endereço do site publicado, não o da prévia. A ativação de pedidos por mesa depende da
        configuração de dados.
      </p>
      <form
        onSubmit={(event) => void generate(event)}
        className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_150px_auto] sm:items-end"
      >
        <label className="text-sm font-bold">
          Endereço público do site
          <input
            required
            type="url"
            className="fp-input mt-2"
            value={baseUrl}
            onChange={(event) => {
              setBaseUrl(event.target.value);
              setCodes([]);
            }}
            placeholder="https://seu-site.com.br"
          />
        </label>
        <label className="text-sm font-bold">
          Quantidade de mesas
          <input
            required
            type="number"
            min={1}
            max={100}
            step={1}
            className="fp-input mt-2"
            value={totalTables}
            onChange={(event) => {
              setTotalTables(Number(event.target.value));
              setCodes([]);
            }}
          />
        </label>
        <button type="submit" className="fp-button-primary" disabled={generating || !storeSlug}>
          {generating ? "Gerando códigos…" : "Gerar QR Codes"}
        </button>
      </form>
      {notice && <p role="alert">{notice}</p>}
      {codes.length > 0 && (
        <>
          <button type="button" className="fp-button-secondary" onClick={() => void print()}>
            Imprimir mesas
          </button>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {codes.map((code) => (
              <article
                key={code.table}
                className="rounded-md border border-luxury-border-subtle bg-luxury-surface-card p-4 text-center"
              >
                <h4 className="font-bold">Mesa {code.table}</h4>
                <img
                  src={code.image}
                  width={240}
                  height={240}
                  alt={`QR Code da mesa ${code.table}`}
                  className="mx-auto mt-2 h-44 w-44 bg-white"
                />
                <a
                  href={code.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-sm underline"
                >
                  Abrir mesa {code.table}
                </a>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
