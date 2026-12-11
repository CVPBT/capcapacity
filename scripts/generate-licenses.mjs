#!/usr/bin/env node
/**
 * Gera THIRD_PARTY_NOTICES.md a partir das dependências de produção.
 *
 * Uso: pnpm licenses:generate
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(root, "THIRD_PARTY_NOTICES.md");

function escapeCell(value) {
  return String(value).replace(/\|/g, "\\|");
}

function main() {
  const raw = execFileSync("pnpm", ["licenses", "list", "--prod", "--json"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });

  const data = JSON.parse(raw);
  const groups = Object.entries(data)
    .map(([license, packages]) => ({
      license,
      packages: [...packages].sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort(
      (a, b) =>
        b.packages.length - a.packages.length ||
        a.license.localeCompare(b.license),
    );

  const total = groups.reduce(
    (count, group) => count + group.packages.length,
    0,
  );
  const notable = groups.filter((group) =>
    /GPL|CC-BY|BlueOak|MPL|EPL|CDDL/.test(group.license),
  );

  const lines = [
    "# Third-party notices",
    "",
    "Este ficheiro lista as dependências de **produção** e as respetivas licenças.",
    "É gerado automaticamente por `pnpm licenses:generate`; não editar à mão.",
    "",
    `Total: **${total} pacotes** em **${groups.length} licenças**.`,
    "",
    "A licença indicada é a declarada pelo pacote; o texto completo acompanha cada",
    "dependência instalada. Antes de distribuir binários, confirma os requisitos",
    "das licenças assinaladas abaixo.",
    "",
  ];

  if (notable.length > 0) {
    lines.push(
      "## Licenças com requisitos adicionais",
      "",
      "Revê estas licenças antes de distribuir a aplicação:",
      "",
      ...notable.map(
        (group) =>
          `- **${group.license}** — ${group.packages.length} pacote(s)`,
      ),
      "",
    );
  }

  lines.push(
    "## Resumo",
    "",
    "| Licença | Pacotes |",
    "|---|---:|",
    ...groups.map(
      (group) => `| ${escapeCell(group.license)} | ${group.packages.length} |`,
    ),
    "",
  );

  for (const group of groups) {
    lines.push(`## ${group.license}`, "");
    for (const pkg of group.packages) {
      const versions = pkg.versions?.join(", ") ?? "";
      const homepage = pkg.homepage ? ` — ${pkg.homepage}` : "";
      lines.push(`- \`${pkg.name}@${versions}\`${homepage}`);
    }
    lines.push("");
  }

  writeFileSync(output, lines.join("\n"), "utf8");
  console.log(
    `Escrito ${output} (${total} pacotes, ${groups.length} licenças).`,
  );
}

main();
