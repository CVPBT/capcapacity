import { z } from "zod";

const emailAddressPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidFromAddress(value: string): boolean {
  const bracketed = value.match(/^(.+?)\s*<([^<>]+)>$/);
  const address = (bracketed?.[2] ?? value).trim();

  return emailAddressPattern.test(address);
}

const providerSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.enum(["console", "resend", "smtp"]),
);

const booleanFlagSchema = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .pipe(z.enum(["true", "false"]))
  .transform((value) => value === "true");

// Validação de configuração. As variáveis são opcionais em build/test para não
// bloquear `next build`; em produção, `requireServerEnv` exige as essenciais.
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().min(1).optional(),
  DIRECT_URL: z.string().min(1).optional(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.string().min(1).optional(),
  NEXT_PUBLIC_APP_URL: z.string().min(1).optional(),
  NEXT_PUBLIC_SITE_URL: z.string().min(1).optional(),

  // Email transacional (D32). Em dev/test o provider por omissão é `console`;
  // em produção é `resend`. `smtp` é usado para MailDev local ou SMTP próprio.
  EMAIL_PROVIDER: providerSchema.optional(),
  EMAIL_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z
    .string()
    .trim()
    .min(3)
    .refine(
      isValidFromAddress,
      "EMAIL_FROM deve ser um email ou 'Nome <email>' válido.",
    )
    .optional(),
  EMAIL_SMTP_HOST: z.string().trim().min(1).optional(),
  EMAIL_SMTP_PORT: z.coerce.number().int().min(1).max(65_535).optional(),
  EMAIL_SMTP_SECURE: booleanFlagSchema.optional(),
  EMAIL_SMTP_USER: z.string().optional(),
  EMAIL_SMTP_PASSWORD: z.string().optional(),

  // Enforcement de verificação (D35). Por omissão: ligado em produção,
  // desligado em dev/test. `true`/`false` sobrepõem-se ao default.
  REQUIRE_EMAIL_VERIFICATION: booleanFlagSchema.optional(),
});

export type Env = z.infer<typeof schema>;

function formatEnvError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.join(".") || "env";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}

export function parseEnv(
  source: Record<string, string | undefined> = process.env,
): Env {
  const parsed = schema.safeParse(source);

  if (!parsed.success) {
    throw new Error(
      `Configuração de ambiente inválida: ${formatEnvError(parsed.error)}`,
    );
  }

  return parsed.data;
}

export const env = parseEnv(process.env);

const REQUIRED_IN_PRODUCTION = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "NEXT_PUBLIC_SITE_URL",
] as const;

export function resolveEmailProvider(
  config: Pick<Env, "NODE_ENV" | "EMAIL_PROVIDER">,
): "console" | "resend" | "smtp" {
  if (config.EMAIL_PROVIDER) {
    return config.EMAIL_PROVIDER;
  }

  return config.NODE_ENV === "production" ? "resend" : "console";
}

export function isEmailVerificationRequired(
  config: Pick<Env, "NODE_ENV" | "REQUIRE_EMAIL_VERIFICATION">,
): boolean {
  if (config.REQUIRE_EMAIL_VERIFICATION !== undefined) {
    return config.REQUIRE_EMAIL_VERIFICATION;
  }

  return config.NODE_ENV === "production";
}

export function requireServerEnv(config: Env = env): void {
  if (config.NODE_ENV !== "production") {
    return;
  }

  const provider = resolveEmailProvider(config);
  const missing: string[] = REQUIRED_IN_PRODUCTION.filter(
    (key) => !config[key],
  );

  if (provider === "resend") {
    if (!config.EMAIL_API_KEY) {
      missing.push("EMAIL_API_KEY");
    }

    if (!config.EMAIL_FROM) {
      missing.push("EMAIL_FROM");
    }
  }

  if (provider === "smtp") {
    if (!config.EMAIL_SMTP_HOST) {
      missing.push("EMAIL_SMTP_HOST");
    }

    if (!config.EMAIL_FROM) {
      missing.push("EMAIL_FROM");
    }

    if (config.EMAIL_SMTP_USER && !config.EMAIL_SMTP_PASSWORD) {
      missing.push("EMAIL_SMTP_PASSWORD");
    }
  }

  if (missing.length > 0) {
    const emailHint =
      provider === "resend"
        ? " EMAIL_PROVIDER=resend exige EMAIL_API_KEY e EMAIL_FROM."
        : provider === "smtp"
          ? " EMAIL_PROVIDER=smtp exige EMAIL_SMTP_HOST e EMAIL_FROM."
          : "";

    throw new Error(
      `Variáveis de ambiente obrigatórias em produção em falta: ${missing.join(", ")}.${emailHint}`,
    );
  }
}
