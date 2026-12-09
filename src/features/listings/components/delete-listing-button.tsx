"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

export default function DeleteListingButton({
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

  const deleteOffer = trpc.offer.delete.useMutation();
  const deleteNeed = trpc.need.delete.useMutation();
  const pending = deleteOffer.isPending || deleteNeed.isPending;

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
      deleteOffer.mutate({ offerId: id }, { onSuccess, onError });
    } else {
      deleteNeed.mutate({ needId: id }, { onSuccess, onError });
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        className="text-danger hover:border-danger/35 hover:bg-danger-subtle hover:text-danger"
        onClick={(event) => {
          triggerRef.current = event.currentTarget;
          openDialog();
        }}
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
        {t("delete")}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`delete-title-${id}`}
        aria-describedby={`delete-body-${id}`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-surface p-0 text-foreground shadow-lg backdrop:bg-neutral-950/40"
        onClose={() => {
          setHasError(false);
          returnFocusToTrigger();
        }}
      >
        <div className="flex flex-col gap-4 p-5" aria-busy={pending}>
          <h2 id={`delete-title-${id}`} className="text-h3 font-semibold">
            {t("deleteConfirmTitle")}
          </h2>
          <p
            id={`delete-body-${id}`}
            className="text-sm leading-relaxed text-muted-foreground"
          >
            {t("deleteConfirmBody", { title })}
          </p>

          {hasError ? (
            <Alert variant="danger" title={t("deleteError")} />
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
              {pending ? t("deleting") : t("deleteConfirm")}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
