"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);

    await authClient.requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/${locale}/redefinir-palavra-passe`,
    });

    setPending(false);
    setSent(true);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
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
      {sent ? (
        <p className="text-sm text-neutral-500">{t("checkEmail")}</p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("sendReset")}
      </Button>
      <Link href="/entrar" className="text-sm underline">
        {t("signIn")}
      </Link>
    </form>
  );
}
