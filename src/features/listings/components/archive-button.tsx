"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

export default function ArchiveButton({
  kind,
  id,
  title,
}: {
  kind: "offer" | "need";
  id: string;
  title: string;
}) {
  const t = useTranslations("Listings");
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [hasError, setHasError] = useState(false);

  const archiveOffer = trpc.offer.archive.useMutation();
  const archiveNeed = trpc.need.archive.useMutation();
  const pending = archiveOffer.isPending || archiveNeed.isPending;

  function openDialog() {
    setHasError(false);
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function returnFocusToTrigger() {
    triggerRef.current?.focus();
  }

  function onConfirm() {
    setHasError(false);

    const onSuccess = () => {
      closeDialog();
      router.refresh();
    };
    const onError = () => setHasError(true);

    if (kind === "offer") {
      archiveOffer.mutate({ offerId: id }, { onSuccess, onError });
    } else {
      archiveNeed.mutate({ needId: id }, { onSuccess, onError });
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        onClick={(event) => {
          triggerRef.current = event.currentTarget;
          openDialog();
        }}
      >
        {t("archive")}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`archive-title-${id}`}
        aria-describedby={`archive-body-${id}`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-surface p-0 text-foreground shadow-lg backdrop:bg-neutral-950/40"
        onClose={() => {
          setHasError(false);
          returnFocusToTrigger();
        }}
      >
        <div className="flex flex-col gap-4 p-5" aria-busy={pending}>
          <h2 id={`archive-title-${id}`} className="text-h3 font-semibold">
            {t("archiveConfirmTitle")}
          </h2>
          <p
            id={`archive-body-${id}`}
            className="text-sm text-muted-foreground"
          >
            {t("archiveConfirmBody", { title })}
          </p>

          {hasError ? (
            <Alert variant="danger" title={t("archiveError")} />
          ) : null}

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={closeDialog}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={onConfirm}
            >
              {pending ? t("archiving") : t("archiveConfirm")}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
