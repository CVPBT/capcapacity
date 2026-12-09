"use client";

import { cn } from "cn";
import {
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Globe,
  LoaderCircle,
  LockKeyhole,
  Radar,
  Sparkles,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import { regionForCity } from "@/features/company/regions";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { safeNextPath } from "@/lib/safe-next";
import { trpc } from "@/lib/trpc/react";

type Step = "account" | "company" | "goal" | "verify";

type Props = {
  startAt?: Step;
  next?: string;
};

const CITIES = [
  "Braga",
  "Porto",
  "Guimarães",
  "Aveiro",
  "Coimbra",
  "Leiria",
  "Lisboa",
  "Setúbal",
  "Faro",
  "Viseu",
  "Viana do Castelo",
  "Santarém",
];

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export default function SignUpFlow({ startAt = "account", next }: Props) {
  const t = useTranslations("SignUp");
  const authT = useTranslations("Auth");
  const locale = useLocale();
  const router = useRouter();
  const nextPath = safeNextPath(next);
  const verificationCallback = `/${locale}/sign-in?verified=1${
    nextPath ? `&next=${encodeURIComponent(nextPath)}` : ""
  }`;
  const signInHref = nextPath
    ? `/sign-in?next=${encodeURIComponent(nextPath)}`
    : "/sign-in";
  const { data: session } = authClient.useSession();
  const { data: organizations } = authClient.useListOrganizations();
  const updateProfile = trpc.organization.updateProfile.useMutation();

  const [step, setStep] = useState<Step>(startAt);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [sector, setSector] = useState("");
  const [city, setCity] = useState("");
  const [website, setWebsite] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendPending, setResendPending] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState(false);
  // Distingue um fluxo iniciado neste ecrã (conta/empresa acabadas de criar)
  // de uma sessão que já existia quando a página abriu.
  const onboardingStarted = useRef(false);

  useEffect(() => {
    if (!session?.user) return;

    if (!onboardingStarted.current) {
      // Em /sign-up, quem chega autenticado não pertence a este fluxo: o
      // servidor já devia ter redirecionado, mas uma navegação cliente pode
      // chegar aqui primeiro.
      if (startAt === "account") {
        router.replace("/post-login");
        router.refresh();
        return;
      }

      // Em /onboarding, só quem já tem empresa sai do formulário. Sem
      // organizações continua no passo company (sem loop com o post-login).
      if (!organizations) return;

      if (organizations.length > 0) {
        router.replace("/post-login");
        router.refresh();
        return;
      }

      return;
    }

    if (organizations && organizations.length > 0) {
      setStep("goal");
      return;
    }

    if (step === "account") {
      setStep("company");
    }
  }, [session, organizations, step, startAt, router]);

  const steps = [
    { id: "account", label: t("stepAccount") },
    { id: "company", label: t("stepCompany") },
    { id: "goal", label: t("stepGoal") },
  ] as const;
  const currentIndex = steps.findIndex((item) => item.id === step);
  const showSteps = step !== "verify";

  async function onAccountSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const { data, error: signUpError } = await authClient.signUp.email({
      name,
      email,
      password,
      locale,
      callbackURL: verificationCallback,
    });

    setPending(false);

    if (signUpError) {
      setError(t("accountError"));
      return;
    }

    // Com verificação obrigatória o Better Auth não cria sessão e devolve
    // `token: null`; mostramos o estado de confirmação em vez do onboarding.
    if (!data?.token) {
      setStep("verify");
      return;
    }

    // A conta foi criada aqui: a sessão que vai aparecer é deste fluxo.
    onboardingStarted.current = true;

    // Convite: depois de criar conta, volta ao destino protegido (ex.:
    // /accept-invitation/[id]) em vez de forçar a criação de empresa.
    if (nextPath) {
      router.push(nextPath);
      router.refresh();
      return;
    }

    setStep("company");
    router.refresh();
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

  async function onCompanySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const { data, error: companyError } = await authClient.organization.create({
      name: companyName,
      slug: slugify(companyName),
    });

    if (companyError || !data) {
      setPending(false);
      setError(t("companyError"));
      return;
    }

    const { error: activeError } = await authClient.organization.setActive({
      organizationId: data.id,
    });

    if (activeError) {
      setPending(false);
      setError(t("companyError"));
      return;
    }

    // A empresa foi criada aqui: o fluxo segue para a escolha do objetivo
    // mesmo que a lista de organizações atualize entretanto.
    onboardingStarted.current = true;

    try {
      await updateProfile.mutateAsync({
        city: city || undefined,
        region: regionForCity(city) ?? undefined,
        website: website || undefined,
        metadata: { sector: sector || undefined },
      });
    } catch {
      // O perfil pode ser completado depois; não bloqueia o onboarding.
    }

    setPending(false);
    setStep("goal");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      {showSteps ? (
        <ol className="flex items-stretch gap-2 sm:gap-3">
          {steps.map((item, index) => {
            const completed = index < currentIndex;
            const active = index === currentIndex;

            return (
              <li
                key={item.id}
                aria-current={active ? "step" : undefined}
                className="flex min-w-0 flex-1 flex-col gap-2"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-0.5 w-full rounded-sm",
                    active || completed ? "bg-primary" : "bg-border",
                  )}
                />
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border text-[0.625rem] font-semibold tabular-nums",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : completed
                          ? "border-success/30 bg-success-subtle text-success"
                          : "border-border bg-surface text-muted-foreground",
                    )}
                  >
                    {completed ? (
                      <Check aria-hidden="true" className="size-3" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      "truncate text-xs font-medium",
                      active ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {step === "verify" ? (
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

          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onResendVerification}
            disabled={resendPending}
          >
            {resendPending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            ) : null}
            {resendPending ? t("verifyResending") : t("verifyResend")}
          </Button>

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
      ) : null}

      {step === "account" ? (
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
              <Label htmlFor="signup-name">{authT("name")}</Label>
              <Input
                id="signup-name"
                autoComplete="name"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="signup-email">{authT("email")}</Label>
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="signup-password">{authT("password")}</Label>
              <div className="relative">
                <Input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  aria-describedby="signup-password-hint"
                  onChange={(event) => setPassword(event.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={
                    showPassword ? t("hidePassword") : t("showPassword")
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
              <p
                id="signup-password-hint"
                className="text-xs text-muted-foreground"
              >
                {t("passwordHint")}
              </p>
            </div>

            {error ? <Alert variant="danger" title={error} /> : null}

            <Button type="submit" size="lg" disabled={pending}>
              {pending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
              ) : null}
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
      ) : null}

      {step === "company" ? (
        <div className="flex flex-col gap-5">
          <AuthPageHeader
            title={t("companyTitle")}
            description={t("companySubtitle")}
          />

          <form
            onSubmit={onCompanySubmit}
            className="flex flex-col gap-4"
            aria-busy={pending}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="company-name">{t("companyName")}</Label>
              <div className="relative">
                <Building2
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="company-name"
                  required
                  className="pl-9"
                  placeholder={t("companyNamePlaceholder")}
                  value={companyName}
                  onChange={(event) => setCompanyName(event.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="company-sector">{t("sector")}</Label>
                <Select
                  id="company-sector"
                  required
                  value={sector}
                  onChange={(event) => setSector(event.target.value)}
                >
                  <option value="">{t("sectorPlaceholder")}</option>
                  <option value="cnc">{t("sectorCnc")}</option>
                  <option value="storage">{t("sectorStorage")}</option>
                  <option value="equipment">{t("sectorEquipment")}</option>
                  <option value="other">{t("sectorOther")}</option>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="company-location">{t("location")}</Label>
                <Select
                  id="company-location"
                  required
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                >
                  <option value="">{t("locationPlaceholder")}</option>
                  {CITIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="company-website">{t("website")}</Label>
              <div className="relative">
                <Globe
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="company-website"
                  className="pl-9"
                  placeholder={t("websitePlaceholder")}
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </div>
            </div>

            {error ? <Alert variant="danger" title={error} /> : null}

            <div className="flex flex-wrap items-center gap-3">
              {startAt === "account" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => setStep("account")}
                  disabled={pending}
                >
                  {t("back")}
                </Button>
              ) : null}
              <Button
                type="submit"
                size="lg"
                className="flex-1"
                disabled={pending}
              >
                {pending ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                ) : null}
                {pending ? t("creatingCompany") : t("createCompany")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Button>
            </div>

            <p className="flex items-center gap-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              {t("companyPrivacy")}
            </p>
          </form>
        </div>
      ) : null}

      {step === "goal" ? (
        <div className="flex flex-col gap-5">
          <AuthPageHeader
            title={t("goalTitle")}
            description={t("goalSubtitle")}
          />

          <div className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            <GoalCard
              index={1}
              href="/company/offers/new"
              icon={Sparkles}
              title={t("goalOfferTitle")}
              body={t("goalOfferBody")}
            />
            <GoalCard
              index={2}
              href="/company/needs/new"
              icon={Radar}
              title={t("goalNeedTitle")}
              body={t("goalNeedBody")}
            />
            <GoalCard
              index={3}
              href="/company"
              icon={Building2}
              title={t("goalCompanyTitle")}
              body={t("goalCompanyBody")}
            />
          </div>

          <p className="text-xs text-muted-foreground">{t("goalNote")}</p>
        </div>
      ) : null}
    </div>
  );
}

function GoalCard({
  index,
  href,
  icon: Icon,
  title,
  body,
}: {
  index: number;
  href: string;
  icon: typeof Sparkles;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-surface-subtle"
    >
      <span
        aria-hidden="true"
        className="font-heading text-sm font-semibold text-muted-foreground tabular-nums transition-colors group-hover:text-primary"
      >
        {String(index).padStart(2, "0")}
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-background text-primary transition-colors group-hover:border-primary/30">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {body}
        </span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
      />
    </Link>
  );
}
