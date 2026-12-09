import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

function withSupabaseSslCompat(value) {
  if (!value || !/supabase\.(co|com)/i.test(value)) {
    return value;
  }

  const separator = value.includes("?") ? "&" : "?";
  const hasSslMode = /[?&]sslmode=/i.test(value);

  if (!hasSslMode) {
    return `${value}${separator}sslmode=require&uselibpqcompat=true`;
  }

  if (
    /[?&]sslmode=require(?:&|$)/i.test(value) &&
    !/[?&]uselibpqcompat=/i.test(value)
  ) {
    return `${value}${separator}uselibpqcompat=true`;
  }

  return value;
}

const rawDatabaseUrl = process.env.DATABASE_URL?.trim();
const rawDirectUrl = process.env.DIRECT_URL?.trim();

if (!rawDatabaseUrl || !rawDirectUrl) {
  console.error(
    "DATABASE_URL e DIRECT_URL têm de estar definidas no ficheiro de ambiente.",
  );
  process.exit(1);
}

const databaseUrl = withSupabaseSslCompat(rawDatabaseUrl);
const directUrl = withSupabaseSslCompat(rawDirectUrl);

const isSupabase = (value) => /supabase\.(co|com)/i.test(value);

if (!isSupabase(databaseUrl) && !isSupabase(directUrl)) {
  console.error(
    "As URLs não parecem ser da Supabase. Usa `pnpm demo:reset` para a base local.",
  );
  process.exit(1);
}

if (databaseUrl !== rawDatabaseUrl || directUrl !== rawDirectUrl) {
  console.log(
    "A aplicar compatibilidade SSL da Supabase (libpq) às connection strings.",
  );
}

console.log("");
console.log(
  "ATENÇÃO: este comando apaga e recria TODOS os dados da base Supabase.",
);
console.log("Inclui utilizadores, empresas, negócios, categorias e feedback.");
console.log("");

if (process.env.DEMO_RESET_YES !== "1") {
  const readline = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await readline.question('Escreve "RESET" para continuar: ');
  readline.close();

  if (answer.trim() !== "RESET") {
    console.error("Cancelado.");
    process.exit(1);
  }
}

console.log("A aplicar migrações pendentes na Supabase…");

const migrate = spawnSync("pnpm", ["db:deploy"], {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: databaseUrl,
    DIRECT_URL: directUrl,
    ALLOW_REMOTE_DEMO_RESET: "yes",
  },
});

if (migrate.status !== 0) {
  console.error("As migrações falharam; o reset foi abortado.");
  process.exit(migrate.status ?? 1);
}

const result = spawnSync("pnpm", ["demo:reset"], {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: databaseUrl,
    DIRECT_URL: directUrl,
    ALLOW_REMOTE_DEMO_RESET: "yes",
  },
});

process.exit(result.status ?? 1);
