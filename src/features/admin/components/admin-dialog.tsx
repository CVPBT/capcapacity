"use client";

import { cn } from "cn";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";

type AdminDialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg" | "xl";
  busy?: boolean;
  dismissible?: boolean;
};

/**
 * Diálogo nativo para a área de administração. `showModal()` oferece focus
 * trap, Escape e backdrop inerte; sincronizamos apenas a prop `open`.
 *
 * Enquanto `busy` estiver ativo, nem Escape nem o backdrop fecham o diálogo,
 * para não interromper operações sequenciais (ex.: criação de atributos).
 */
export function AdminDialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  busy = false,
  dismissible = true,
}: AdminDialogProps) {
  const t = useTranslations("Admin.categories");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const canDismiss = !busy && dismissible;

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (!open) {
      if (dialog.open) {
        dialog.close();
      }

      return;
    }

    if (!dialog.open) {
      dialog.showModal();
    }

    // Focar mesmo quando o diálogo já está aberto: em StrictMode o efeito
    // corre duas vezes e o segundo run encontra `dialog.open` verdadeiro.
    const frame = requestAnimationFrame(() => {
      const target =
        dialog.querySelector<HTMLElement>("[data-dialog-autofocus]") ??
        dialog.querySelector<HTMLElement>(
          'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])',
        );

      target?.focus();
    });

    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);

    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: O backdrop é um atalho; Escape e o botão X continuam disponíveis.
    <dialog
      ref={dialogRef}
      aria-busy={busy || undefined}
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget && canDismiss) {
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();

        if (canDismiss) {
          onClose();
        }
      }}
      className={cn(
        "m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] rounded-xl border border-border bg-surface p-0 text-foreground shadow-panel backdrop:bg-foreground/45",
        size === "xl" ? "max-w-4xl" : size === "lg" ? "max-w-2xl" : "max-w-lg",
      )}
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-border p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="text-h3">
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="text-sm leading-relaxed text-muted-foreground"
              >
                {description}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("close")}
            disabled={!canDismiss}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border p-5">
            {footer}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
