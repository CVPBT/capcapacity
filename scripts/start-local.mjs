#!/usr/bin/env node
// Serve o build de produção (`output: "standalone"`) na máquina local.
//
// O `next start` não suporta `output: "standalone"` e o servidor standalone
// não lê o `.env` sozinho. Este wrapper:
//   1. carrega o `.env` (sem sobrepor variáveis já definidas no ambiente);
//   2. copia `public/` e `.next/static/` para dentro de `.next/standalone`,
//      como o Dockerfile faz na imagem final;
//   3. arranca `node .next/standalone/server.js`.
//
// Uso:
//   pnpm build && pnpm start
//   PORT=3100 pnpm start
//   ENV_FILE=.env.demo pnpm start

import { spawn } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const envFile = process.env.ENV_FILE ?? ".env";
if (existsSync(envFile)) {
  dotenv.config({ path: envFile, quiet: true });
} else {
  console.warn(
    `[start] ${envFile} não encontrado; a usar apenas variáveis do ambiente.`,
  );
}

const standaloneDir = path.join(root, ".next", "standalone");
const serverFile = path.join(standaloneDir, "server.js");

if (!existsSync(serverFile)) {
  console.error(
    "[start] Build não encontrado em .next/standalone.\n" +
      "        Corre `pnpm build` primeiro (ou `pnpm local:up` para o setup completo).",
  );
  process.exit(1);
}

// O output standalone não inclui assets estáticos nem `public/`; em Docker a
// imagem copia-os explicitamente. Aqui fazemos o mesmo, de forma idempotente.
const assets = [
  [path.join(root, "public"), path.join(standaloneDir, "public")],
  [
    path.join(root, ".next", "static"),
    path.join(standaloneDir, ".next", "static"),
  ],
];

for (const [from, to] of assets) {
  if (!existsSync(from)) {
    continue;
  }

  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

const port = process.env.PORT ?? "3000";
// Na shell, HOSTNAME costuma ser o nome da máquina; o servidor Next usa essa
// variável como endereço de bind. Em local queremos todas as interfaces (ou o
// valor explícito em LOCAL_HOSTNAME).
process.env.HOSTNAME = process.env.LOCAL_HOSTNAME ?? "0.0.0.0";
process.env.PORT = port;
process.env.NEXT_TELEMETRY_DISABLED ??= "1";

if (!process.env.EMAIL_PROVIDER) {
  // Com SMTP configurado (ex.: MailDev arrancado pelo `pnpm local:up`) usamos
  // `smtp`; caso contrário o provider `console` imprime os emails no terminal
  // (ver docs/00-primeiros-passos.md §5).
  process.env.EMAIL_PROVIDER = process.env.EMAIL_SMTP_HOST ? "smtp" : "console";
}

if (process.env.EMAIL_PROVIDER === "smtp" && !process.env.EMAIL_FROM) {
  process.env.EMAIL_FROM = "CapCapacity <no-reply@capcapacity.local>";
}

const appUrl = `http://localhost:${port}`;
process.env.NEXT_PUBLIC_APP_URL ??= appUrl;
process.env.BETTER_AUTH_URL ??= appUrl;

const emailTarget =
  process.env.EMAIL_PROVIDER === "smtp"
    ? `smtp ${process.env.EMAIL_SMTP_HOST}:${process.env.EMAIL_SMTP_PORT ?? "1025"} (MailDev: http://localhost:1080)`
    : "terminal (console)";

console.log(`[start] a servir o build de produção em ${appUrl}`);
console.log(
  `[start] BD: ${process.env.DATABASE_URL ?? "(DATABASE_URL em falta)"}`,
);
console.log(`[start] emails: ${emailTarget}`);

const child = spawn(process.execPath, [serverFile], {
  stdio: "inherit",
  env: process.env,
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
