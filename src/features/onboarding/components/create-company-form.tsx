"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export default function CreateCompanyForm() {
  const t = useTranslations("Onboarding");
  const router = useRouter();
  const [name, setName] = useState("");
  const [hasError, setHasError] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setHasError(false);

    const { data, error } = await authClient.organization.create({
      name,
      slug: slugify(name),
    });

    if (error || !data) {
      setPending(false);
      setHasError(true);
      return;
    }

    await authClient.organization.setActive({ organizationId: data.id });

    setPending(false);
    router.push("/account");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="companyName">{t("companyName")}</Label>
        <Input
          id="companyName"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      {hasError ? (
        <p className="text-sm text-destructive">{t("error")}</p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {t("create")}
      </Button>
    </form>
  );
}
