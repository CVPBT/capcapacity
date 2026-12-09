"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export default function AcceptInvitation({
  invitationId,
}: {
  invitationId: string;
}) {
  const t = useTranslations("Team");
  const router = useRouter();
  const { data: organizations, isPending: isLoadingOrganizations } =
    authClient.useListOrganizations();
  const [pending, setPending] = useState(false);
  const [hasError, setHasError] = useState(false);

  if (!isLoadingOrganizations && organizations && organizations.length > 0) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-neutral-600">{t("alreadyInCompany")}</p>
        <Link href="/company" className="underline">
          {t("goToAccount")}
        </Link>
      </div>
    );
  }

  async function onAccept() {
    setPending(true);
    setHasError(false);

    const { data, error } = await authClient.organization.acceptInvitation({
      invitationId,
    });

    if (error || !data) {
      setPending(false);
      setHasError(true);
      return;
    }

    const organizationId = (data as { organizationId?: string }).organizationId;

    if (organizationId) {
      await authClient.organization.setActive({ organizationId });
    }

    // Mantém o botão ocupado enquanto a área da empresa carrega.
    router.push("/company");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {hasError ? (
        <p className="text-sm text-destructive">{t("acceptError")}</p>
      ) : null}
      <Button onClick={onAccept} disabled={pending || isLoadingOrganizations}>
        {isLoadingOrganizations
          ? t("checkingInvitation")
          : pending
            ? t("accepting")
            : t("accept")}
      </Button>
    </div>
  );
}
