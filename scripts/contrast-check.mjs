/**
 * Verifica o contraste WCAG AA dos tokens semânticos definidos em
 * src/app/globals.css. Não precisa de dependências.
 *
 * Uso: node scripts/contrast-check.mjs
 */
import fs from "node:fs";

const css = fs.readFileSync("src/app/globals.css", "utf8");
const rootBlock = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const declarations = new Map();

for (const match of rootBlock.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
  declarations.set(match[1], match[2].trim());
}

function resolve(name, depth = 0) {
  if (depth > 10) throw new Error(`Ciclo de variáveis em --${name}`);
  const value = declarations.get(name);
  if (!value) throw new Error(`Token --${name} não encontrado`);
  const reference = value.match(/^var\(--([\w-]+)\)$/);
  return reference ? resolve(reference[1], depth + 1) : value;
}

function toLinear(channel) {
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

function parseOklch(value) {
  const match = value.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/);

  if (!match) {
    return null;
  }

  const [, L, C, H] = match.map(Number);
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function hexToLinearSrgb(value, name) {
  const hex = value.slice(1);
  const expanded =
    hex.length === 3
      ? hex
          .split("")
          .map((char) => char + char)
          .join("")
      : hex;
  const match = expanded.match(/^([0-9a-f]{6})$/i);

  if (!match) {
    throw new Error(`--${name} não é um hex simples: ${value}`);
  }

  return [0, 2, 4].map((index) => {
    const channel = Number.parseInt(match[1].slice(index, index + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
}

function luminance(name) {
  const value = resolve(name);
  const [r, g, b] = value.startsWith("#")
    ? hexToLinearSrgb(value, name)
    : toLinearSrgb(parseOklch(value, name));
  const clamp = (channel) => Math.min(1, Math.max(0, channel));

  return 0.2126 * clamp(r) + 0.7152 * clamp(g) + 0.0722 * clamp(b);
}

function contrast(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const checks = [
  ["texto / fundo", "foreground", "background", 4.5],
  ["texto / superfície", "foreground", "surface", 4.5],
  ["texto muted / fundo", "muted-foreground", "background", 4.5],
  ["texto muted / superfície", "muted-foreground", "surface", 4.5],
  [
    "texto muted / superfície subtil",
    "muted-foreground",
    "surface-subtle",
    4.5,
  ],
  ["texto sobre primário", "primary-foreground", "primary", 4.5],
  ["primário / fundo", "primary", "background", 4.5],
  ["texto sobre acento", "accent-foreground", "accent", 4.5],
  ["texto suave sobre primário", "primary-muted", "primary", 4.5],
  ["sucesso / fundo sucesso", "success", "success-subtle", 4.5],
  ["aviso / fundo aviso", "warning", "warning-subtle", 4.5],
  ["perigo / fundo perigo", "danger", "danger-subtle", 4.5],
  ["borda de input / superfície", "input", "surface", 3],
  ["anel de foco / superfície", "ring", "surface", 3],
  ["anel de foco / fundo", "ring", "background", 3],
];

let failed = false;

console.log("Token                 Contraste  Mínimo  Resultado");
console.log("---------------------------------------------------");

for (const [label, foreground, background, minimum] of checks) {
  const ratio = contrast(foreground, background);
  const pass = ratio >= minimum;
  if (!pass) failed = true;
  console.log(
    `${label.padEnd(30)} ${ratio.toFixed(2).padStart(5)}    ${minimum.toFixed(1).padStart(4)}   ${pass ? "OK" : "FALHA"}`,
  );
}

console.log(
  "\nNota: bordas decorativas (--border) não são avaliadas como texto.",
);
process.exit(failed ? 1 : 0);
