"use client";

import { ArrowRight, CircleCheck, LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FullTermsLink } from "@/features/deals/components/full-terms-link";
import { Link } from "@/i18n/navigation";

type Props = {
  /** Internal path to return to after signing, e.g. "/matches". */
  returnTo?: string;
};

function contractHref(returnTo?: string): string {
  return returnTo
    ? `/company/contract?returnTo=${encodeURIComponent(returnTo)}`
    : "/company/contract";
}

/**
 * Gate visual reutilizável para funcionalidades que exigem o contrato da
 * empresa. A autorização real é sempre do servidor; este componente apenas
 * explica o que está bloqueado e leva à assinatura.
 */
function ContractGate({ returnTo }: Props) {
  const t = useTranslations("Contracts.gate");

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid size-9 place-items-center rounded-md border border-warning/30 bg-warning-subtle text-warning">
            <LockKeyhole aria-hidden="true" className="size-4" />
          </span>
          <Badge variant="warning">{t("badge")}</Badge>
        </div>
        <CardTitle className="mt-2 text-h3">{t("title")}</CardTitle>
        <CardDescription>{t("body")}</CardDescription>
      </CardHeader>

      <CardContent>
        <p className="label-tech">{t("unlocksTitle")}</p>
        <ul className="mt-2 flex flex-col gap-2">
          {[
            t("unlockMatches"),
            t("unlockDetails"),
            t("unlockCreate"),
            t("unlockContacts"),
          ].map((item) => (
            <li
              key={item}
              className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"
            >
              <CircleCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-success"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={contractHref(returnTo)}
          className={buttonVariants({ size: "sm" })}
        >
          {t("cta")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <FullTermsLink />
      </CardFooter>
    </Card>
  );
}

export { ContractGate };
