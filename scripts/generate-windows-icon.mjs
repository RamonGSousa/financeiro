/**
 * fix: ICO com várias resoluções (16–256) para Windows/NSIS; electron-builder exige ≥256×256 no ficheiro final.
 * fix: app-icon.ico não pode ser só copiado — muitos ICOs só têm tamanhos pequenos; decodifica-se e regenera-se.
 * Ordem: assets/app-icon.ico (decodificar + variantes) → app-icon.png → app-icon.jpg.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Jimp from "jimp";
import pngToIco from "png-to-ico";

const require = createRequire(import.meta.url);
const ICO = require("icojs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const icoPath = path.join(root, "assets", "icon.ico");
const icoInputPath = path.join(root, "assets", "app-icon.ico");
const pngPath = path.join(root, "assets", "app-icon.png");
const jpgPath = path.join(root, "assets", "app-icon.jpg");
const tmpDir = path.join(root, "assets", ".ico-build");

/** Windows ICONDIR: reservado 0, tipo 1 = ícone (não CUR 2). */
function isWindowsIco(buf) {
  if (!buf || buf.length < 6) return false;
  return buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0 && buf.readUInt16LE(4) >= 1;
}

function isPng(buf) {
  return (
    buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  );
}

function isJpeg(buf) {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

async function writeIconFromJimp(image) {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngPaths = [];
  for (const s of sizes) {
    const out = path.join(tmpDir, `${s}.png`);
    await image.clone().resize(s, s).quality(100).writeAsync(out);
    pngPaths.push(out);
  }
  const buf = await pngToIco(pngPaths);
  fs.writeFileSync(icoPath, buf);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return buf.length;
}

if (fs.existsSync(icoInputPath)) {
  const raw = fs.readFileSync(icoInputPath);
  if (isWindowsIco(raw)) {
    try {
      const images = await ICO.parse(raw, "image/png");
      if (!images?.length) throw new Error("ICO sem imagens");
      const best = images.reduce((a, b) => (a.width * a.height >= b.width * b.height ? a : b));
      const pngBuf = Buffer.from(best.buffer);
      const image = await Jimp.read(pngBuf);
      const n = await writeIconFromJimp(image);
      console.log("[generate-windows-icon] OK (app-icon.ico → 16–256px → icon.ico)", n, "bytes");
      process.exit(0);
    } catch (e) {
      console.error("[generate-windows-icon] Falha ao processar app-icon.ico:", e?.message ?? e);
      process.exit(1);
    }
  }
  console.warn(
    "[generate-windows-icon] assets/app-icon.ico existe mas não é um ICO Windows válido (cabeçalho esperado 00 00 01 00). A ignorar.",
  );
}

const input = fs.existsSync(pngPath) ? pngPath : jpgPath;
if (!fs.existsSync(input)) {
  console.error("Falta assets/app-icon.ico válido, ou assets/app-icon.png / assets/app-icon.jpg");
  process.exit(1);
}

const head = fs.readFileSync(input).subarray(0, 8);
if (input.endsWith(".png") && !isPng(head) && isJpeg(head)) {
  console.warn(
    "[generate-windows-icon] app-icon.png tem conteúdo JPEG (extensão enganadora). A tratar como imagem raster.",
  );
}

const image = await Jimp.read(input);
const n = await writeIconFromJimp(image);
console.log("[generate-windows-icon] OK", icoPath, `(${n} bytes)`);
