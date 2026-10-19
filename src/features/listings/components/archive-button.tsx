"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

export default function ArchiveButton({
  kind,
  id,
}: {
  kind: "offer" | "need";
  id: string;
}) {
  const t = useTranslations("Listings");
  const router = useRouter();
  const archiveOffer = trpc.offer.archive.useMutation();
  const archiveNeed = trpc.need.archive.useMutation();
  const pending = archiveOffer.isPending || archiveNeed.isPending;

  function onClick() {
    const onSuccess = () => router.refresh();

    if (kind === "offer") {
      archiveOffer.mutate({ offerId: id }, { onSuccess });
    } else {
      archiveNeed.mutate({ needId: id }, { onSuccess });
    }
  }

  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={onClick}>
      {t("archive")}
    </Button>
  );
}
