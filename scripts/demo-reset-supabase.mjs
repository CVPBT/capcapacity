import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

const databaseUrl = process.env.DATABASE_URL?.trim();
const directUrl = process.env.DIRECT_URL?.trim();

if (!databaseUrl || !directUrl) {
  console.error(
    "DATABASE_URL e DIRECT_URL têm de estar definidas no ficheiro de ambiente.",
  );
  process.exit(1);
}

const isSupabase = (value) => /supabase\.(co|com)/i.test(value);

if (!isSupabase(databaseUrl) && !isSupabase(directUrl)) {
  console.error(
    "As URLs não parecem ser da Supabase. Usa `pnpm demo:reset` para a base local.",
  );
  process.exit(1);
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

const result = spawnSync("pnpm", ["demo:reset"], {
  stdio: "inherit",
  env: {
    ...process.env,
    ALLOW_REMOTE_DEMO_RESET: "yes",
  },
});

process.exit(result.status ?? 1);
