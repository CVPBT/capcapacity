// Cabeçalhos de segurança da aplicação.
//
// A política CSP é deliberadamente conservadora: o Next.js injeta scripts e
// estilos inline no HTML e a aplicação usa `cacheComponents`, pelo que uma CSP
// com nonces obrigaria a renderização dinâmica em todas as páginas. Enquanto os
// nonces não forem implementados no `proxy.ts`, `script-src` inclui
// `'unsafe-inline'` (sem `'unsafe-eval'` em produção). Ver docs/runbook.md.

export type SecurityHeader = {
  key: string;
  value: string;
};

type SecurityHeaderOptions = {
  isProduction?: boolean;
  appUrl?: string;
};

function normalizeOrigin(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy(
  options: SecurityHeaderOptions = {},
): string {
  const isProduction =
    options.isProduction ?? process.env.NODE_ENV === "production";
  const appOrigin = normalizeOrigin(
    options.appUrl ?? process.env.NEXT_PUBLIC_APP_URL,
  );

  const connectSources = new Set(["'self'"]);

  if (appOrigin) {
    connectSources.add(appOrigin);
  }

  // O servidor de desenvolvimento usa WebSockets (HMR) e `eval` para
  // reconstruir stacks de erro no browser. Nada disto entra em produção.
  if (!isProduction) {
    connectSources.add("ws:");
    connectSources.add("wss:");
  }

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "form-action 'self'",
    `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    `connect-src ${Array.from(connectSources).join(" ")}`,
  ];

  if (isProduction) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

export function buildSecurityHeaders(
  options: SecurityHeaderOptions = {},
): SecurityHeader[] {
  const isProduction =
    options.isProduction ?? process.env.NODE_ENV === "production";

  const headers: SecurityHeader[] = [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  ];

  if (isProduction) {
    // `preload` só deve ser adicionado depois de confirmar que todos os
    // subdomínios servem HTTPS, porque a remoção é lenta.
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    });
  }

  return headers;
}
