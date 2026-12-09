import type { Metadata } from "next";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";

// O onboarding não deve aparecer em motores de busca e lê a sessão no
// servidor; a rota é bloqueante para não mostrar o formulário errado.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export const instant = false;

type Props = {
  children: React.ReactNode;
};

export default function OnboardingLayout({ children }: Props) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-surface-subtle/30">
      <div
        aria-hidden="true"
        className="blueprint-grid pointer-events-none absolute inset-0 opacity-70"
      />

      <header className="relative z-10 border-b border-border bg-surface/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-5 sm:px-8">
          <Brand />
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="h-8 w-24 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
              />
            }
          >
            <LocaleSwitcher />
          </Suspense>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 py-10 sm:px-8 sm:py-14">
        {children}
      </main>

      <footer className="relative z-10 px-5 pb-6 text-center text-xs text-muted-foreground">
        © CapCapacity
      </footer>
    </div>
  );
}
