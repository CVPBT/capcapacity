"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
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
  const locale = useLocale();
  const router = useRouter();
  const nextPath = safeNextPath(next);
  const signUpHref = nextPath
    ? `/sign-up?next=${encodeURIComponent(nextPath)}`
    : "/sign-up";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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

    setPending(false);

    if (error) {
      // O Better Auth só devolve este código depois de validar a
      // palavra-passe; não revela a existência da conta a terceiros.
      if (error.code === "EMAIL_NOT_VERIFIED") {
        setNeedsVerification(true);
        return;
      }

      setHasError(true);
      return;
    }

    router.push(nextPath ?? "/company");
    router.refresh();
  }

  async function onResendVerification() {
    setResendPending(true);
    setResendSent(false);
    setResendError(false);

    // Resposta genérica quando não há sessão: não revela se o email existe.
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: `/${locale}/sign-in?verified=1${
        nextPath ? `&next=${encodeURIComponent(nextPath)}` : ""
      }`,
    });

    setResendPending(false);

    if (error) {
      setResendError(true);
      return;
    }

    setResendSent(true);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {emailVerified ? (
        <output className="block text-sm text-success">
          {t("verifiedNotice")}
        </output>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      {needsVerification ? (
        <div className="flex flex-col gap-2">
          <p role="alert" className="text-sm text-warning">
            {t("emailNotVerified")}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResendVerification}
            disabled={resendPending}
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
        <p className="text-sm text-destructive">{t("error")}</p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("signIn")}
      </Button>
      <div className="flex justify-between text-sm text-neutral-500">
        <Link href="/forgot-password" className="underline">
          {t("forgot")}
        </Link>
        <Link href={signUpHref} className="underline">
          {t("noAccount")}
        </Link>
      </div>
    </form>
  );
}
