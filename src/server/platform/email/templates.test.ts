import { describe, expect, it } from "vitest";
import {
  renderInvitationEmail,
  renderPasswordResetEmail,
  renderVerificationEmail,
} from "@/server/platform/email/templates";

const url = "https://app.example.com/pt/accept-invitation/inv_1?x=1&y=2";

describe("templates de email", () => {
  it("verificação em pt tem assunto, CTA e link", () => {
    const email = renderVerificationEmail({
      locale: "pt",
      name: "Ana",
      url,
    });

    expect(email.subject).toContain("Confirme o seu email");
    expect(email.text).toContain("Olá, Ana.");
    expect(email.text).toContain(url);
    expect(email.html).toContain('lang="pt"');
    expect(email.html).toContain("Confirmar email");
    expect(email.html).toContain("x=1&amp;y=2");
  });

  it("verificação em en usa o idioma do destinatário", () => {
    const email = renderVerificationEmail({
      locale: "en",
      name: "Ana",
      url,
    });

    expect(email.subject).toContain("Confirm your email");
    expect(email.text).toContain("Hello, Ana.");
    expect(email.html).toContain('lang="en"');
    expect(email.html).toContain("Confirm email");
  });

  it("recuperação em pt e en tem assunto e link próprios", () => {
    const pt = renderPasswordResetEmail({ locale: "pt", url });
    const en = renderPasswordResetEmail({ locale: "en", url });

    expect(pt.subject).toContain("Redefinir a palavra-passe");
    expect(pt.text).toContain("Definir nova palavra-passe");
    expect(en.subject).toContain("Reset your password");
    expect(en.text).toContain("Set a new password");
    expect(pt.text).toContain(url);
    expect(en.text).toContain(url);
  });

  it("convite em en inclui organização e link", () => {
    const email = renderInvitationEmail({
      locale: "en",
      inviterName: "Rui",
      organizationName: "Metalúrgica do Ave",
      url,
    });

    expect(email.subject).toBe(
      "Invitation to Metalúrgica do Ave — CapCapacity",
    );
    expect(email.text).toContain(
      "Rui invited you to join Metalúrgica do Ave on CapCapacity.",
    );
    expect(email.html).toContain("Accept invitation");
    expect(email.html).toContain("x=1&amp;y=2");
  });

  it("escapa HTML de nomes e organização", () => {
    const evil = '<img src=x onerror="alert(1)">';
    const email = renderInvitationEmail({
      locale: "pt",
      inviterName: evil,
      organizationName: evil,
      url,
    });

    expect(email.html).not.toContain("<img src=x");
    expect(email.html).toContain("&lt;img");
    expect(email.html).toContain("&quot;alert(1)&quot;");
    expect(email.subject).not.toContain("\n");
  });

  it("remove quebras de linha do assunto", () => {
    const email = renderInvitationEmail({
      locale: "pt",
      inviterName: "Rui",
      organizationName: "ACME\r\nBcc: evil@example.com",
      url,
    });

    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.subject).toContain("ACME Bcc: evil@example.com");
  });

  it("inclui logo, pré-cabeçalho e contacto de suporte", () => {
    const email = renderVerificationEmail({ locale: "pt", url });

    expect(email.html).toContain(
      'src="https://www.capcapacity.tech/brand/logo.png"',
    );
    expect(email.html).toContain("help@capcapacity.tech");
    expect(email.html).toContain("mso-hide:all");
  });

  it("gera texto simples e HTML em todos os templates", () => {
    const emails = [
      renderVerificationEmail({ locale: "pt", url }),
      renderPasswordResetEmail({ locale: "en", url }),
      renderInvitationEmail({
        locale: "pt",
        organizationName: "ACME",
        url,
      }),
    ];

    for (const email of emails) {
      expect(email.subject.length).toBeGreaterThan(0);
      expect(email.text).toContain(url);
      expect(email.html).toContain(`href="${url.replace("&", "&amp;")}"`);
    }
  });
});
