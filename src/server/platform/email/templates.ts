export type EmailLocale = "pt" | "en";

export type RenderedEmail = {
  subject: string;
  text: string;
  html: string;
};

export type VerificationEmailInput = {
  locale: EmailLocale;
  name?: string | null;
  url: string;
};

export type PasswordResetEmailInput = {
  locale: EmailLocale;
  name?: string | null;
  url: string;
};

export type InvitationEmailInput = {
  locale: EmailLocale;
  inviterName?: string | null;
  organizationName: string;
  url: string;
};

const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) => htmlEscapes[character] ?? character,
  );
}

function sanitizeSubject(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function greeting(locale: EmailLocale, name?: string | null): string {
  const trimmed = name?.trim();

  if (!trimmed) {
    return locale === "pt" ? "Olá." : "Hello.";
  }

  return locale === "pt" ? `Olá, ${trimmed}.` : `Hello, ${trimmed}.`;
}

function renderEmail(input: {
  locale: EmailLocale;
  subject: string;
  heading: string;
  greeting: string;
  body: string;
  cta: string;
  fallback: string;
  note: string;
  signOff: string;
  url: string;
}): RenderedEmail {
  const {
    locale,
    heading,
    greeting: greetingText,
    body,
    cta,
    fallback,
    note,
    signOff,
    url,
  } = input;
  const subject = sanitizeSubject(input.subject);

  const text = [
    greetingText,
    "",
    body,
    "",
    `${cta}: ${url}`,
    "",
    note,
    "",
    "—",
    signOff,
  ].join("\n");

  const html = `<!doctype html>
<html lang="${locale}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background:#f4f8fc;color:#0c1d33;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:520px;margin:0 auto;overflow:hidden;background:#ffffff;border:1px solid #d8e4f0;border-radius:12px;">
      <div style="height:4px;background:#0f5fae;"></div>
      <div style="padding:32px;">
        <p style="margin:0 0 24px;font-size:18px;font-weight:700;letter-spacing:-0.01em;color:#0c1d33;">CapCapacity</p>
        <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0c1d33;">${escapeHtml(heading)}</h1>
        <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#33475b;">${escapeHtml(greetingText)}</p>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#33475b;">${escapeHtml(body)}</p>
        <p style="margin:0 0 24px;">
          <a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#0f5fae;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">${escapeHtml(cta)}</a>
        </p>
        <p style="margin:0 0 20px;font-size:12px;line-height:1.6;color:#526a80;">
          ${escapeHtml(fallback)}<br />
          <span style="word-break:break-all;">${escapeHtml(url)}</span>
        </p>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#526a80;">${escapeHtml(note)}</p>
        <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#526a80;">— ${escapeHtml(signOff)}</p>
      </div>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}

export function renderVerificationEmail({
  locale,
  name,
  url,
}: VerificationEmailInput): RenderedEmail {
  if (locale === "en") {
    return renderEmail({
      locale,
      subject: "Confirm your email — CapCapacity",
      heading: "Confirm your email",
      greeting: greeting(locale, name),
      body: "One step left to activate your CapCapacity account. Please confirm that this email belongs to you.",
      cta: "Confirm email",
      fallback:
        "If the button does not work, copy this link into your browser:",
      note: "If you did not create a CapCapacity account, you can ignore this email.",
      signOff: "The CapCapacity team",
      url,
    });
  }

  return renderEmail({
    locale,
    subject: "Confirma o teu email — CapCapacity",
    heading: "Confirma o teu email",
    greeting: greeting(locale, name),
    body: "Falta um passo para ativares a tua conta CapCapacity. Confirma que este email te pertence.",
    cta: "Confirmar email",
    fallback: "Se o botão não funcionar, copia esta ligação para o navegador:",
    note: "Se não criaste uma conta na CapCapacity, podes ignorar este email.",
    signOff: "A equipa CapCapacity",
    url,
  });
}

export function renderPasswordResetEmail({
  locale,
  name,
  url,
}: PasswordResetEmailInput): RenderedEmail {
  if (locale === "en") {
    return renderEmail({
      locale,
      subject: "Reset your password — CapCapacity",
      heading: "Reset your password",
      greeting: greeting(locale, name),
      body: "You asked for a new password for your CapCapacity account. The link is single-use and expires soon.",
      cta: "Set a new password",
      fallback:
        "If the button does not work, copy this link into your browser:",
      note: "If you did not request this change, you can ignore this email; your password stays the same.",
      signOff: "The CapCapacity team",
      url,
    });
  }

  return renderEmail({
    locale,
    subject: "Redefinir a palavra-passe — CapCapacity",
    heading: "Redefinir a palavra-passe",
    greeting: greeting(locale, name),
    body: "Pediste uma nova palavra-passe para a tua conta CapCapacity. A ligação é de uso único e expira em breve.",
    cta: "Definir nova palavra-passe",
    fallback: "Se o botão não funcionar, copia esta ligação para o navegador:",
    note: "Se não pediste esta alteração, podes ignorar este email; a tua palavra-passe mantém-se.",
    signOff: "A equipa CapCapacity",
    url,
  });
}

export function renderInvitationEmail({
  locale,
  inviterName,
  organizationName,
  url,
}: InvitationEmailInput): RenderedEmail {
  const organization =
    organizationName.trim() || (locale === "pt" ? "uma empresa" : "a company");
  const inviter =
    inviterName?.trim() ||
    (locale === "pt" ? "Um administrador" : "An administrator");

  if (locale === "en") {
    return renderEmail({
      locale,
      subject: `Invitation to ${organization} — CapCapacity`,
      heading: "You have an invitation",
      greeting: greeting(locale),
      body: `${inviter} invited you to join ${organization} on CapCapacity.`,
      cta: "Accept invitation",
      fallback:
        "If the button does not work, copy this link into your browser:",
      note: "If you were not expecting this invitation, you can ignore this email.",
      signOff: "The CapCapacity team",
      url,
    });
  }

  return renderEmail({
    locale,
    subject: `Convite para ${organization} — CapCapacity`,
    heading: "Tens um convite",
    greeting: greeting(locale),
    body: `${inviter} convidou-te para te juntares a ${organization} na CapCapacity.`,
    cta: "Aceitar convite",
    fallback: "Se o botão não funcionar, copia esta ligação para o navegador:",
    note: "Se não esperavas este convite, podes ignorar este email.",
    signOff: "A equipa CapCapacity",
    url,
  });
}
