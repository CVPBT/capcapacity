"use client";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { IntroRequestDialog } from "@/features/deals/components/intro-request-dialog";
import { type ActionResult, actionError } from "@/features/deals/errors";
import type {
  IntroRequestTarget,
  ListingSummary,
} from "@/features/deals/types";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type Props = {
  /** Best active listing of the signed-in company, when one exists. */
  ownListing?: ListingSummary;
  /** Counterpart listing and organization. Never contains contacts. */
  target: IntroRequestTarget;
  /** Optional label for the trigger; the dialog title stays unchanged. */
  triggerLabel?: string;
};

/**
 * CTA dos deals geridos no cartão de match. A página `/matches` só renderiza
 * este componente com um contrato ativo; o pedido confirma apenas que os
 * termos foram lidos, não volta a assinar o contrato.
 */
function RequestIntroductionCta({ ownListing, target, triggerLabel }: Props) {
  const t = useTranslations("Deals");
  const tIntroductions = useTranslations("Deals.introductions");
  const [sent, setSent] = useState(false);
  const utils = trpc.useUtils();
  const requestIntroduction = trpc.intro.request.useMutation();

  async function request(message: string): Promise<ActionResult> {
    try {
      await requestIntroduction.mutateAsync({
        ...(target.listing.kind === "offer"
          ? { offerId: target.listing.id }
          : { needId: target.listing.id }),
        message,
        acknowledgeTerms: true,
      });

      await Promise.all([
        utils.intro.list.invalidate(),
        utils.match.list.invalidate(),
      ]);
      setSent(true);

      return { ok: true };
    } catch (error) {
      return actionError(error, t);
    }
  }

  if (sent) {
    return (
      <output className="flex items-start gap-2 text-xs leading-relaxed text-success">
        <CircleCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        <span>
          {tIntroductions("notices.requested")}{" "}
          <Link
            href="/company/deals"
            className="font-medium underline underline-offset-4"
          >
            {t("common.viewIntroductions")}
          </Link>
        </span>
      </output>
    );
  }

  return (
    <IntroRequestDialog
      target={target}
      ownListing={ownListing}
      onConfirm={request}
      triggerLabel={triggerLabel}
    />
  );
}

export { RequestIntroductionCta };
