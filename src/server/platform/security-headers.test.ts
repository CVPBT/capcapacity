import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "./security-headers";

function headerMap(options: Parameters<typeof buildSecurityHeaders>[0]) {
  return Object.fromEntries(
    buildSecurityHeaders(options).map((header) => [header.key, header.value]),
  );
}

function cspMap(options: Parameters<typeof buildContentSecurityPolicy>[0]) {
  return Object.fromEntries(
    buildContentSecurityPolicy(options)
      .split("; ")
      .map((directive) => {
        const [name, ...values] = directive.split(" ");
        return [name, values.join(" ")];
      }),
  );
}

describe("cabeçalhos de segurança", () => {
  it("em produção não usa unsafe-eval, ativa HSTS e restringe frames", () => {
    const headers = headerMap({
      isProduction: true,
      appUrl: "https://app.example.com",
    });

    expect(headers["Content-Security-Policy"]).toBeDefined();
    expect(headers["Content-Security-Policy"]).not.toContain("unsafe-eval");
    expect(headers["Content-Security-Policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["Content-Security-Policy"]).toContain(
      "upgrade-insecure-requests",
    );
    expect(headers["Content-Security-Policy"]).toContain(
      "connect-src 'self' https://app.example.com",
    );
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
    expect(headers["Strict-Transport-Security"]).toBe(
      "max-age=63072000; includeSubDomains",
    );
  });

  it("em desenvolvimento permite eval e WebSockets, mas não envia HSTS", () => {
    const headers = headerMap({ isProduction: false });

    expect(headers["Content-Security-Policy"]).toContain("'unsafe-eval'");
    expect(headers["Content-Security-Policy"]).toContain("ws:");
    expect(headers["Content-Security-Policy"]).not.toContain(
      "upgrade-insecure-requests",
    );
    expect(headers["Strict-Transport-Security"]).toBeUndefined();
  });

  it("ignora app URLs inválidas ou não HTTP", () => {
    const invalid = cspMap({ isProduction: true, appUrl: "not a url" });
    const nonHttp = cspMap({
      isProduction: true,
      appUrl: "javascript:alert(1)",
    });

    expect(invalid["connect-src"]).toBe("'self'");
    expect(nonHttp["connect-src"]).toBe("'self'");
  });

  it("mantém as defesas base em todos os ambientes", () => {
    const csp = cspMap({ isProduction: false });

    expect(csp["default-src"]).toBe("'self'");
    expect(csp["object-src"]).toBe("'none'");
    expect(csp["base-uri"]).toBe("'self'");
    expect(csp["form-action"]).toBe("'self'");
    expect(csp["img-src"]).toBe("'self' data: blob:");
    expect(csp["style-src"]).toBe("'self' 'unsafe-inline'");
  });
});
