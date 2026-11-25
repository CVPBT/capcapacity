"use client";

import {
  Download,
  KeyRound,
  Monitor,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

type AccountUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  locale?: string | null;
};

type ActiveOrganization = {
  id: string;
  name: string;
  slug: string;
} | null;

type SessionItem = {
  id: string;
  token: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  expiresAt: string | Date;
  ipAddress?: string | null;
  userAgent?: string | null;
};

function Section({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: typeof UserRound;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-24 gap-5 border-t border-border py-8 first:border-t-0 first:pt-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12"
    >
      <div className="flex flex-col gap-2">
        <h2
          id={`${id}-title`}
          className="flex items-center gap-2.5 text-h3 text-foreground"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-sm border border-border bg-surface text-primary">
            <Icon aria-hidden="true" className="size-3.5" />
          </span>
          {title}
        </h2>
        <p className="max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function AccountSettings({
  user,
  organization,
  role,
  currentSessionId,
}: {
  user: AccountUser;
  organization: ActiveOrganization;
  role: string | null;
  currentSessionId: string;
}) {
  const t = useTranslations("Account");
  const router = useRouter();

  const sections = [
    { id: "profile", label: t("profile.title") },
    { id: "email", label: t("email.title") },
    { id: "password", label: t("password.title") },
    { id: "sessions", label: t("sessions.title") },
    { id: "language", label: t("language.title") },
    { id: "privacy", label: t("privacy.title") },
  ];

  return (
    <div className="flex flex-col gap-8">
      <nav
        aria-label={t("title")}
        className="-mx-5 flex gap-1 overflow-x-auto border-b border-border px-5 pb-3 sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
      >
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="shrink-0 rounded-sm px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            {section.label}
          </a>
        ))}
      </nav>

      <div className="flex flex-col">
        <Section
          id="profile"
          icon={UserRound}
          title={t("profile.title")}
          description={t("profile.description")}
        >
          <ProfileForm user={user} />
        </Section>

        <Section
          id="email"
          icon={ShieldCheck}
          title={t("email.title")}
          description={t("email.description")}
        >
          <EmailSection user={user} />
        </Section>

        <Section
          id="password"
          icon={KeyRound}
          title={t("password.title")}
          description={t("password.description")}
        >
          <PasswordForm organizationId={organization?.id ?? null} />
        </Section>

        <Section
          id="sessions"
          icon={Monitor}
          title={t("sessions.title")}
          description={t("sessions.description")}
        >
          <SessionsSection currentSessionId={currentSessionId} />
        </Section>

        <Section
          id="language"
          icon={UserRound}
          title={t("language.title")}
          description={t("language.description")}
        >
          <LocaleSwitcher className="max-w-48" />
        </Section>

        <Section
          id="privacy"
          icon={Download}
          title={t("privacy.title")}
          description={t("privacy.description")}
        >
          <PrivacySection
            user={user}
            organization={organization}
            role={role}
            onDeleted={() => {
              router.push("/");
              router.refresh();
            }}
          />
        </Section>
      </div>
    </div>
  );
}

function ProfileForm({ user }: { user: AccountUser }) {
  const t = useTranslations("Account");
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setSaved(false);
    setHasError(false);

    const { error } = await authClient.updateUser({ name: name.trim() });

    setPending(false);

    if (error) {
      setHasError(true);
      return;
    }

    setSaved(true);
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex max-w-md flex-col gap-4"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="accountName">{t("profile.name")}</Label>
        <Input
          id="accountName"
          required
          maxLength={120}
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="accountEmail">{t("profile.email")}</Label>
        <Input id="accountEmail" value={user.email} readOnly disabled />
        <p className="text-xs text-muted-foreground">
          {t("profile.emailReadOnly")}
        </p>
      </div>

      {hasError ? (
        <Alert variant="danger" title={t("profile.errorTitle")}>
          {t("profile.errorBody")}
        </Alert>
      ) : null}
      {saved ? (
        <Alert variant="info" role="status" title={t("profile.saved")} />
      ) : null}

      <div>
        <Button type="submit" disabled={pending || !name.trim()}>
          {pending ? t("profile.saving") : t("profile.save")}
        </Button>
      </div>
    </form>
  );
}

function EmailSection({ user }: { user: AccountUser }) {
  const t = useTranslations("Account");
  const locale = useLocale();
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function onResend() {
    setPending(true);
    setSent(false);
    setHasError(false);

    const { error } = await authClient.sendVerificationEmail({
      email: user.email,
      callbackURL: `/${locale}/account`,
    });

    setPending(false);

    if (error) {
      setHasError(true);
      return;
    }

    setSent(true);
  }

  return (
    <div className="flex max-w-xl flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-foreground">{user.email}</span>
        <Badge variant={user.emailVerified ? "success" : "warning"}>
          {user.emailVerified ? t("email.verified") : t("email.unverified")}
        </Badge>
      </div>

      <p className="text-sm text-muted-foreground">
        {user.emailVerified
          ? t("email.verifiedBody")
          : t("email.unverifiedBody")}
      </p>

      {!user.emailVerified ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResend}
            disabled={pending}
          >
            {pending ? t("email.sending") : t("email.resend")}
          </Button>
        </div>
      ) : null}

      {hasError ? <Alert variant="danger" title={t("email.error")} /> : null}
      {sent ? (
        <Alert variant="info" role="status" title={t("email.sent")} />
      ) : null}
    </div>
  );
}

function PasswordForm({ organizationId }: { organizationId: string | null }) {
  const t = useTranslations("Account");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [hasMismatch, setHasMismatch] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    setHasError(false);
    setHasMismatch(false);

    if (newPassword !== confirmPassword) {
      setHasMismatch(true);
      return;
    }

    setPending(true);

    const { error } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });

    setPending(false);

    if (error) {
      setHasError(true);
      return;
    }

    // O Better Auth renova a sessão ao alterar a palavra-passe; repõe a
    // empresa ativa para o utilizador não cair no onboarding.
    if (organizationId) {
      await authClient.organization.setActive({ organizationId });
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setSaved(true);
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex max-w-md flex-col gap-4"
      aria-busy={pending}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="currentPassword">{t("password.current")}</Label>
        <Input
          id="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="newPassword">{t("password.new")}</Label>
        <Input
          id="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="confirmPassword">{t("password.confirm")}</Label>
        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
      </div>

      {hasMismatch ? (
        <Alert variant="danger" title={t("password.mismatch")} />
      ) : null}
      {hasError ? <Alert variant="danger" title={t("password.error")} /> : null}
      {saved ? (
        <Alert variant="info" role="status" title={t("password.saved")} />
      ) : null}

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? t("password.saving") : t("password.save")}
        </Button>
      </div>
    </form>
  );
}

function SessionsSection({ currentSessionId }: { currentSessionId: string }) {
  const t = useTranslations("Account");
  const locale = useLocale();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setHasError(false);

    const { data, error } = await authClient.listSessions();

    setIsLoading(false);

    if (error) {
      setHasError(true);
      return;
    }

    setSessions((data ?? []) as unknown as SessionItem[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke(session: SessionItem) {
    setPendingId(session.id);
    const { error } = await authClient.revokeSession({ token: session.token });
    setPendingId(null);

    if (error) {
      setHasError(true);
      return;
    }

    void load();
  }

  async function revokeOthers() {
    setPendingId("others");
    const { error } = await authClient.revokeOtherSessions();
    setPendingId(null);

    if (error) {
      setHasError(true);
      return;
    }

    void load();
  }

  const formatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  if (isLoading) {
    return (
      <output className="text-sm text-muted-foreground">
        {t("sessions.loading")}
      </output>
    );
  }

  return (
    <div className="flex max-w-2xl flex-col gap-3">
      {hasError ? <Alert variant="danger" title={t("sessions.error")} /> : null}

      {sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("sessions.empty")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {sessions.map((session) => {
            const isCurrent = session.id === currentSessionId;

            return (
              <li
                key={session.id}
                className="flex flex-wrap items-start justify-between gap-3 p-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {isCurrent ? t("sessions.current") : t("sessions.device")}
                    {isCurrent ? (
                      <Badge variant="success">
                        {t("sessions.thisDevice")}
                      </Badge>
                    ) : null}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {session.userAgent || t("sessions.unknownDevice")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {session.ipAddress || "—"} ·{" "}
                    {formatter.format(new Date(session.createdAt))}
                  </p>
                </div>

                {!isCurrent ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pendingId !== null}
                    onClick={() => revoke(session)}
                  >
                    {pendingId === session.id
                      ? t("sessions.revoking")
                      : t("sessions.revoke")}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {sessions.length > 1 ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pendingId !== null}
            onClick={revokeOthers}
          >
            {pendingId === "others"
              ? t("sessions.revoking")
              : t("sessions.revokeOthers")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function PrivacySection({
  user,
  organization,
  role,
  onDeleted,
}: {
  user: AccountUser;
  organization: ActiveOrganization;
  role: string | null;
  onDeleted: () => void;
}) {
  const t = useTranslations("Account");
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [hasError, setHasError] = useState(false);

  const canDelete =
    confirm.trim().toLowerCase() === user.email.toLowerCase() &&
    password.length > 0;

  async function onDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canDelete) return;

    setPending(true);
    setHasError(false);

    const { error } = await authClient.deleteUser({ password });

    if (error) {
      setPending(false);
      setHasError(true);
      return;
    }

    onDeleted();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">
          {t("privacy.exportTitle")}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t("privacy.exportBody")}
        </p>
        <div>
          <a
            href="/api/account/export"
            download
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Download aria-hidden="true" className="size-4" />
            {t("privacy.export")}
          </a>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-md border border-danger/20 border-l-2 border-l-danger bg-danger-subtle/60 p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <h3 className="text-h3 text-danger">{t("privacy.deleteTitle")}</h3>
          <p className="max-w-[65ch] text-sm leading-relaxed text-danger">
            {t("privacy.deleteBody")}
          </p>
          {organization && role === "owner" ? (
            <p className="max-w-[65ch] text-sm leading-relaxed text-danger">
              {t("privacy.ownerNote")}
            </p>
          ) : null}
        </div>

        <form
          onSubmit={onDelete}
          className="flex max-w-md flex-col gap-4"
          aria-busy={pending}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="deleteConfirm">{t("privacy.confirmLabel")}</Label>
            <Input
              id="deleteConfirm"
              autoComplete="off"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder={user.email}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="deletePassword">{t("privacy.passwordLabel")}</Label>
            <Input
              id="deletePassword"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>

          {hasError ? (
            <Alert variant="danger" title={t("privacy.error")} />
          ) : null}

          <div>
            <Button
              type="submit"
              variant="destructive"
              disabled={!canDelete || pending}
            >
              {pending ? t("privacy.deleting") : t("privacy.deleteButton")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
