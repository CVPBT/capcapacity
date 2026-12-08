"use client";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { loadManagedDealsContext } from "@/features/deals/client-context";
import { IntroRequestDialog } from "@/features/deals/components/intro-request-dialog";
import { type ActionResult, actionError } from "@/features/deals/errors";
import type {
  IntroRequestTarget,
  ListingSummary,
  ManagedDealsContext,
} from "@/features/deals/types";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type Props = {
  /** Listing of the signed-in company that matched the target. */
  ownListing: ListingSummary;
  /** Counterpart listing and organization. Never contains contacts. */
  target: IntroRequestTarget;
};

/**
 * CTA dos deals geridos no cartão de match. A flag é lida no servidor por uma
 * Server Action; quando está desligada o componente não renderiza nada e o
 * fluxo legado de contacto direto mantém-se intacto.
 */
function RequestIntroductionCta({ ownListing, target }: Props) {
  const t = useTranslations("Deals");
  const tIntroductions = useTranslations("Deals.introductions");
  const [context, setContext] = useState<ManagedDealsContext | null>(null);
  const [sent, setSent] = useState(false);
  const utils = trpc.useUtils();
  const requestIntroduction = trpc.intro.request.useMutation();

  useEffect(() => {
    let active = true;

    loadManagedDealsContext()
      .then((result) => {
        if (active) {
          setContext(result);
        }
      })
      .catch(() => {
        if (active) {
          setContext({ enabled: false, terms: null });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function request(message: string): Promise<ActionResult> {
    const terms = context?.terms;

    if (!terms) {
      return { ok: false, message: t("errors.UNKNOWN") };
    }

    try {
      await requestIntroduction.mutateAsync({
        ...(target.listing.kind === "offer"
          ? { offerId: target.listing.id }
          : { needId: target.listing.id }),
        message,
        acceptTerms: true,
        termsVersion: terms.version,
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

  if (!context?.enabled || !context.terms) {
    return null;
  }

  if (sent) {
    return (
      <output className="flex items-start gap-2 text-xs leading-relaxed text-success">
        <CircleCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        <span>
          {tIntroductions("notices.requested")}{" "}
          <Link
            href="/company/introductions"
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
      terms={context.terms}
      onConfirm={request}
    />
  );
}

export { RequestIntroductionCta };
