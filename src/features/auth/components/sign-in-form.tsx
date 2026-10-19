"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export default function SignInForm() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hasError, setHasError] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setHasError(false);

    const { error } = await authClient.signIn.email({ email, password });

    setPending(false);

    if (error) {
      setHasError(true);
      return;
    }

    router.push("/account");
    router.refresh();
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
        <Link href="/sign-up" className="underline">
          {t("noAccount")}
        </Link>
      </div>
    </form>
  );
}
