export type CliArgs = {
  has(flag: string): boolean;
  get(name: string): string | undefined;
  number(name: string, fallback: number): number;
  list(name: string, fallback: string[]): string[];
};

/**
 * Parser mínimo para scripts operacionais: `--flag`, `--key value` e
 * `--key=value`. Não é uma dependência nova; evita repetir parsing em
 * backfill/worker/eval.
 */
export function parseCliArgs(
  argv: readonly string[] = process.argv.slice(2),
): CliArgs {
  const flags = new Set<string>();
  const values = new Map<string, string>();

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (!token?.startsWith("--")) {
      continue;
    }

    const [rawKey, inlineValue] = token.slice(2).split("=", 2);

    if (!rawKey) {
      continue;
    }

    if (inlineValue !== undefined) {
      values.set(rawKey, inlineValue);
      continue;
    }

    const next = argv[index + 1];

    if (next && !next.startsWith("--")) {
      values.set(rawKey, next);
      index += 1;
      continue;
    }

    flags.add(rawKey);
  }

  return {
    has: (flag) => flags.has(flag) || values.has(flag),
    get: (name) => values.get(name),
    number: (name, fallback) => {
      const raw = values.get(name);

      if (raw === undefined) {
        return fallback;
      }

      const parsed = Number(raw);

      if (!Number.isFinite(parsed)) {
        throw new Error(`--${name} deve ser numérico (recebido: ${raw}).`);
      }

      return parsed;
    },
    list: (name, fallback) => {
      const raw = values.get(name);
      return raw
        ? raw
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean)
        : fallback;
    },
  };
}
