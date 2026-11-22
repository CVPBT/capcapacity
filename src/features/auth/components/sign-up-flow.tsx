"use client";

import { cn } from "cn";
import {
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Globe,
  LockKeyhole,
  Radar,
  Sparkles,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { safeNextPath } from "@/lib/safe-next";
import { trpc } from "@/lib/trpc/react";

type Step = "account" | "company" | "goal" | "verify";

type Props = {
  startAt?: Step;
  next?: string;
};

const locations = [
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
  const [location, setLocation] = useState("");
  const [website, setWebsite] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendPending, setResendPending] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState(false);

  useEffect(() => {
    if (!session?.user) return;

    if (organizations && organizations.length > 0) {
      setStep("goal");
      return;
    }

    if (step === "account") {
      setStep("company");
    }
  }, [session, organizations, step]);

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

    try {
      await updateProfile.mutateAsync({
        location: location || undefined,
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
        <ol className="flex items-center gap-2">
          {steps.map((item, index) => {
            const completed = index < currentIndex;
            const active = index === currentIndex;

            return (
              <li key={item.id} className="flex flex-1 items-center gap-2">
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full border text-[0.6875rem] font-semibold",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : completed
                        ? "border-success/30 bg-success-subtle text-success"
                        : "border-border bg-surface text-muted-foreground",
                  )}
                >
                  {completed ? (
                    <Check aria-hidden="true" className="size-3.5" />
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
                {index < steps.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-px flex-1",
                      completed ? "bg-success/40" : "bg-border",
                    )}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      {step === "verify" ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="text-h2">{t("verifyTitle")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("verifySubtitle", { email })}
            </p>
          </div>

          <p className="text-sm text-muted-foreground">{t("verifyHint")}</p>

          {resendSent ? (
            <output className="block text-sm text-success">
              {t("verifySent")}
            </output>
          ) : null}
          {resendError ? (
            <p role="alert" className="text-sm text-destructive">
              {t("verifyError")}
            </p>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onResendVerification}
            disabled={resendPending}
          >
            {resendPending ? t("verifyResending") : t("verifyResend")}
          </Button>

          <p className="text-sm text-muted-foreground">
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
          <div className="flex flex-col gap-1">
            <h1 className="text-h2">{t("accountTitle")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("accountSubtitle")}
            </p>
          </div>

          <form onSubmit={onAccountSubmit} className="flex flex-col gap-4">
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
                  onChange={(event) => setPassword(event.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={
                    showPassword ? t("hidePassword") : t("showPassword")
                  }
                  className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="size-4" />
                  ) : (
                    <Eye aria-hidden="true" className="size-4" />
                  )}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("passwordHint")}
              </p>
            </div>

            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <Button type="submit" size="lg" disabled={pending}>
              {pending ? t("creatingAccount") : t("continue")}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>

            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Check aria-hidden="true" className="size-3.5 text-success" />
              {t("accountTrust")}
            </p>

            <p className="text-sm text-muted-foreground">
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
          <div className="flex flex-col gap-1">
            <h1 className="text-h2">{t("companyTitle")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("companySubtitle")}
            </p>
          </div>

          <form onSubmit={onCompanySubmit} className="flex flex-col gap-4">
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
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                >
                  <option value="">{t("locationPlaceholder")}</option>
                  {locations.map((value) => (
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

            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}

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
                {pending ? t("creatingCompany") : t("createCompany")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Button>
            </div>

            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              {t("companyPrivacy")}
            </p>
          </form>
        </div>
      ) : null}

      {step === "goal" ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="text-h2">{t("goalTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("goalSubtitle")}</p>
          </div>

          <div className="flex flex-col gap-2.5">
            <GoalCard
              href="/company/offers/new"
              icon={Sparkles}
              title={t("goalOfferTitle")}
              body={t("goalOfferBody")}
            />
            <GoalCard
              href="/company/needs/new"
              icon={Radar}
              title={t("goalNeedTitle")}
              body={t("goalNeedBody")}
            />
            <GoalCard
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
  href,
  icon: Icon,
  title,
  body,
}: {
  href: string;
  icon: typeof Sparkles;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-lg border border-border bg-surface p-3.5 transition-colors hover:border-primary/35 hover:bg-surface-subtle"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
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
