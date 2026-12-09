"use client";

import { ArrowRight, Check, Eye, EyeOff, UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import { Link, useRouter } from "@/i18n/navigation";
import { EMAIL_VERIFICATION_ENABLED } from "@/lib/auth/verification";
import { authClient } from "@/lib/auth-client";
import type { OnboardingCompany, OnboardingUser } from "../../types";

type Props = {
  user: OnboardingUser | null;
  company: OnboardingCompany | null;
  nextPath: string | null;
  onCompany: () => void;
  onGoal: () => void;
};

const VERIFICATION_KEY = "capcapacity:onboarding-pending-verification";

function readPendingVerification(): string | null {
  try {
    return window.sessionStorage.getItem(VERIFICATION_KEY);
  } catch {
    return null;
  }
}

function setPendingVerification(email: string) {
  try {
    window.sessionStorage.setItem(VERIFICATION_KEY, email);
  } catch {
    // Sem storage, o estado de confirmação continua a funcionar nesta vista.
  }
}

function clearPendingVerification() {
  try {
    window.sessionStorage.removeItem(VERIFICATION_KEY);
  } catch {
    // Idem: a limpeza é uma conveniência.
  }
}

export default function AccountStep({
  user,
  company,
  nextPath,
  onCompany,
  onGoal,
}: Props) {
  const t = useTranslations("SignUp");
  const authT = useTranslations("Auth");
  const locale = useLocale();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [resendPending, setResendPending] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState(false);

  // Se o utilizador atualizar a página enquanto espera pela confirmação,
  // recupera o email pendente em vez de mostrar um registo vazio.
  useEffect(() => {
    // Com a verificação desligada, um estado pendente antigo não pode
    // prender o utilizador num ecrã de confirmação que já não envia email.
    if (user || !EMAIL_VERIFICATION_ENABLED) {
      clearPendingVerification();
      return;
    }

    const pendingEmail = readPendingVerification();

    if (pendingEmail) {
      setEmail(pendingEmail);
      setVerificationSent(true);
    }
  }, [user]);

  // Depois de confirmar o email, o Better Auth inicia a sessão e redireciona
  // para o onboarding (ou para o `next`, nos convites), sem um segundo login.
  // O `next` vem sem locale; localizá-lo evita duplicar o prefixo.
  const nextWithLocale = nextPath
    ? nextPath === `/${locale}` || nextPath.startsWith(`/${locale}/`)
      ? nextPath
      : `/${locale}${nextPath}`
    : null;
  const verificationCallback = nextWithLocale ?? `/${locale}/onboarding`;
  const signInHref = nextPath
    ? `/sign-in?next=${encodeURIComponent(nextPath)}`
    : "/sign-in";

  if (user) {
    // Bypass temporário: sem verificação de email, a conta é apresentada
    // como verificada mesmo que o campo ainda venha a `false`.
    const emailVerified = user.emailVerified || !EMAIL_VERIFICATION_ENABLED;

    return (
      <div className="flex flex-col gap-5">
        <AuthPageHeader
          title={t("accountSummaryTitle")}
          description={t("accountSummarySubtitle")}
        />

        <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface-subtle/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full border border-primary/20 bg-primary/10 text-primary">
              <UserRound aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">
                {user.name}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {user.email}
              </p>
            </div>
          </div>

          <Badge
            variant={emailVerified ? "success" : "neutral"}
            className="shrink-0"
          >
            {emailVerified ? t("accountVerified") : t("accountUnverified")}
          </Badge>
        </div>

        {company ? (
          <p className="text-sm text-muted-foreground">
            {t("accountCompanyReady", { name: company.name })}
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/account#profile"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            <UserRound aria-hidden="true" className="size-4" />
            {t("accountEdit")}
          </Link>

          <Button
            type="button"
            size="lg"
            className="flex-1"
            onClick={company ? onGoal : onCompany}
          >
            {company ? t("accountContinueGoal") : t("accountContinueCompany")}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>

        <p className="flex items-center gap-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
          <Check aria-hidden="true" className="size-3.5 text-success" />
          {t("accountTrust")}
        </p>
      </div>
    );
  }

  async function onResendVerification() {
    setResendPending(true);
    setResendSent(false);
    setResendError(false);

    const { error: resendRequestError } =
      await authClient.sendVerificationEmail({
        email,
        callbackURL: verificationCallback,
      });

    setResendPending(false);

    if (resendRequestError) {
      setResendError(true);
      return;
    }

    setResendSent(true);
  }

  async function onAccountSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const { data, error: signUpError } = await authClient.signUp.email({
      name: name.trim(),
      email: email.trim(),
      password,
      locale,
      callbackURL: verificationCallback,
    });

    if (signUpError) {
      setPending(false);
      setError(t("accountError"));
      return;
    }

    // Com verificação obrigatória o Better Auth não cria sessão e devolve
    // `token: null`; mostramos o estado de confirmação no mesmo passo.
    if (!data?.token) {
      setPending(false);

      if (!EMAIL_VERIFICATION_ENABLED) {
        setError(t("accountError"));
        return;
      }

      setPendingVerification(email.trim());
      setVerificationSent(true);
      return;
    }

    clearPendingVerification();

    // Mantém o botão ocupado durante a navegação para o destino seguinte.
    if (nextPath) {
      router.push(nextPath);
      router.refresh();
      return;
    }

    onCompany();
  }

  if (verificationSent && EMAIL_VERIFICATION_ENABLED) {
    return (
      <div className="flex flex-col gap-5">
        <AuthPageHeader
          title={t("verifyTitle")}
          description={t("verifySubtitle", { email })}
        />

        <p className="text-sm text-muted-foreground">{t("verifyHint")}</p>

        {resendSent ? (
          <Alert variant="info" role="status" title={t("verifySent")} />
        ) : null}
        {resendError ? (
          <Alert variant="danger" title={t("verifyError")} />
        ) : null}

        <div className="flex flex-col gap-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onResendVerification}
            disabled={resendPending}
          >
            {resendPending ? t("verifyResending") : t("verifyResend")}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              clearPendingVerification();
              setVerificationSent(false);
              setResendSent(false);
              setResendError(false);
              setEmail("");
              setPassword("");
            }}
          >
            {t("verifyUseAnother")}
          </Button>
        </div>

        <p className="border-t border-border pt-4 text-sm text-muted-foreground">
          {authT("haveAccount")}{" "}
          <Link
            href={signInHref}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {authT("signIn")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <AuthPageHeader
        title={t("accountTitle")}
        description={t("accountSubtitle")}
      />

      <form
        onSubmit={onAccountSubmit}
        className="flex flex-col gap-4"
        aria-busy={pending}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="onboarding-name">{authT("name")}</Label>
          <Input
            id="onboarding-name"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="onboarding-email">{authT("email")}</Label>
          <Input
            id="onboarding-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="onboarding-password">{authT("password")}</Label>
          <div className="relative">
            <Input
              id="onboarding-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              aria-describedby="onboarding-password-hint"
              onChange={(event) => setPassword(event.target.value)}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? t("hidePassword") : t("showPassword")}
              className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
          <p
            id="onboarding-password-hint"
            className="text-xs text-muted-foreground"
          >
            {t("passwordHint")}
          </p>
        </div>

        {error ? <Alert variant="danger" title={error} /> : null}

        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t("creatingAccount") : t("continue")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>

        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Check aria-hidden="true" className="size-3.5 text-success" />
          {t("accountTrust")}
        </p>

        <p className="border-t border-border pt-4 text-sm text-muted-foreground">
          {authT("haveAccount")}{" "}
          <Link
            href={signInHref}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {authT("signIn")}
          </Link>
        </p>
      </form>
    </div>
  );
}
