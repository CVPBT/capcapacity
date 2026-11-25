"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

// Recupera a empresa ativa quando a sessão foi renovada sem ela (ex.: após
// alteração de palavra-passe) sem forçar o utilizador a repetir o onboarding.
export default function ActivateCompany({
  organizationId,
}: {
  organizationId: string;
}) {
  const t = useTranslations("Company");
  const router = useRouter();
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;

    async function activate() {
      const { error } = await authClient.organization.setActive({
        organizationId,
      });

      if (!active) return;

      if (error) {
        setHasError(true);
        return;
      }

      router.refresh();
    }

    void activate();

    return () => {
      active = false;
    };
  }, [organizationId, router]);

  if (hasError) {
    return (
      <Alert variant="danger" title={t("activateError")}>
        {t("activateErrorBody")}
      </Alert>
    );
  }

  return (
    <output className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-sm text-muted-foreground">
      <LoaderCircle
        aria-hidden="true"
        className="size-4 animate-spin text-primary motion-reduce:animate-none"
      />
      <span>{t("activating")}</span>
    </output>
  );
}
