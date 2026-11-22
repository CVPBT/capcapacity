import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HelpContent } from "@/features/help/components/help-content";
import { privacySections, termsSections } from "@/features/legal/sections";
import en from "../../../../messages/en.json";
import pt from "../../../../messages/pt.json";
import { LegalDocument } from "./legal-document";

// O `next-intl/navigation` carrega `next/navigation`, que o Vite não resolve
// neste ambiente de teste. O comportamento do Link não é o alvo destes testes.
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  cleanup();
});

function renderWithMessages(
  locale: "pt" | "en",
  messages: typeof pt,
  node: React.ReactNode,
) {
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      {node}
    </NextIntlClientProvider>,
  );
}

describe("páginas legais e de ajuda", () => {
  it("renderiza a política de privacidade em português", () => {
    renderWithMessages(
      "pt",
      pt,
      <LegalDocument namespace="Legal.privacy" sections={privacySections} />,
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Política de privacidade",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Cookies e analytics" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Não usamos Google Analytics/)).toBeInTheDocument();
    expect(
      screen.getAllByText(/privacidade@capcapacity\.pt/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("link", { name: "Ir para a Ajuda" }),
    ).toHaveAttribute("href", "/help");
  });

  it("renderiza os termos em inglês", () => {
    renderWithMessages(
      "en",
      en,
      <LegalDocument namespace="Legal.terms" sections={termsSections} />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Terms of use" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Acceptable use" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Governing law" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/apoio@capcapacity\.pt/).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByRole("link", { name: "Go to Help" })).toHaveAttribute(
      "href",
      "/help",
    );
  });

  it("renderiza a ajuda com FAQ e contactos", () => {
    renderWithMessages("pt", pt, <HelpContent />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Como podemos ajudar?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Como funcionam as correspondências?"),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/apoio@capcapacity\.pt/).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getAllByText(/privacidade@capcapacity\.pt/).length,
    ).toBeGreaterThan(0);
  });
});
