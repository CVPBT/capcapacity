"use client";

import { Eye, EyeOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { safeNextPath } from "@/lib/safe-next";

type Props = {
  emailVerified?: boolean;
  next?: string;
};

export default function SignInForm({ emailVerified = false, next }: Props) {
  const t = useTranslations("Auth");
  const signUpT = useTranslations("SignUp");
  const locale = useLocale();
  const router = useRouter();
  const nextPath = safeNextPath(next);
  const signUpHref = nextPath
    ? `/sign-up?next=${encodeURIComponent(nextPath)}`
    : "/sign-up";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendPending, setResendPending] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setHasError(false);
    setNeedsVerification(false);
    setResendSent(false);
    setResendError(false);

    const { error } = await authClient.signIn.email({ email, password });

    if (error) {
      setPending(false);

      // O Better Auth só devolve este código depois de validar a
      // palavra-passe; não revela a existência da conta a terceiros.
      if (error.code === "EMAIL_NOT_VERIFIED") {
        setNeedsVerification(true);
        return;
      }

      setHasError(true);
      return;
    }

    // Mantém o botão ocupado durante a navegação para /post-login, que volta
    // a validar a sessão e pode encaminhar para outra área.
    router.push(nextPath ?? "/post-login");
    router.refresh();
  }

  async function onResendVerification() {
    setResendPending(true);
    setResendSent(false);
    setResendError(false);

    // O link confirma o email e inicia sessão. Segue para o destino pedido
    // ou para `/post-login`, que decide entre admin, empresa e onboarding.
    const nextWithLocale = nextPath
      ? nextPath === `/${locale}` || nextPath.startsWith(`/${locale}/`)
        ? nextPath
        : `/${locale}${nextPath}`
      : null;
    const verificationCallback = nextWithLocale ?? `/${locale}/post-login`;

    // Resposta genérica quando não há sessão: não revela se o email existe.
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: verificationCallback,
    });

    setResendPending(false);

    if (error) {
      setResendError(true);
      return;
    }

    setResendSent(true);
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-5"
      aria-busy={pending}
    >
      {emailVerified ? (
        <Alert variant="info" role="status" title={t("verifiedNotice")} />
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? "sign-in-error" : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Label htmlFor="password">{t("password")}</Label>
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("forgot")}
          </Link>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            aria-invalid={hasError || undefined}
            aria-describedby={hasError ? "sign-in-error" : undefined}
            onChange={(event) => setPassword(event.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={
              showPassword ? signUpT("hidePassword") : signUpT("showPassword")
            }
            className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </button>
        </div>
      </div>

      {needsVerification ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-md border border-warning/25 bg-warning-subtle p-4"
        >
          <p className="text-sm text-warning">{t("emailNotVerified")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResendVerification}
            disabled={resendPending}
            className="w-fit border-warning/30 bg-surface text-foreground"
          >
            {resendPending
              ? t("resendingVerification")
              : t("resendVerification")}
          </Button>
          {resendSent ? (
            <output className="block text-xs text-success">
              {t("verificationSent")}
            </output>
          ) : null}
          {resendError ? (
            <p role="alert" className="text-xs text-destructive">
              {t("verificationError")}
            </p>
          ) : null}
        </div>
      ) : null}

      {hasError ? (
        <Alert id="sign-in-error" variant="danger" title={t("error")} />
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? t("signingIn") : t("signIn")}
      </Button>

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        {t("noAccount")}{" "}
        <Link
          href={signUpHref}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("signUp")}
        </Link>
      </p>
    </form>
  );
}
