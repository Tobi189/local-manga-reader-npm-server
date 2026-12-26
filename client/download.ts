import type { Settings } from "../shared";
export async function download(s: Settings, label: string, sources: string[]) {
  const pages = await Promise.all(
    sources.map(async (src) => {
      if (!src) return null;
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    }),
  );
  const first = pages.find((p) => p)!;
  const canvas = document.createElement("canvas");
  canvas.width = pages.reduce((n, p) => n + (p || first).naturalWidth, 0);
  canvas.height = Math.max(...pages.map((p) => p?.naturalHeight || 0));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let x = 0;
  for (const p of pages) {
    if (p)
      ctx.drawImage(p, x, Math.floor((canvas.height - p.naturalHeight) / 2));
    x += (p || first).naturalWidth;
  }
  const blob = await new Promise<Blob | null>((ok) =>
    canvas.toBlob(
      ok,
      s.downloadFormat === "png" ? "image/png" : "image/jpeg",
      s.jpgQuality,
    ),
  );
  if (!blob) throw Error();
  const a = document.createElement("a");
  a.download =
    label.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/\s+/g, "-") +
    "." +
    s.downloadFormat;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  canvas.width = 0;
}
