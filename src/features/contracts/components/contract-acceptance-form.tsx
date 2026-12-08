"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import {
  acceptOrganizationContractAction,
  type ContractAcceptanceState,
} from "@/features/contracts/actions";

type Props = {
  termsVersion: string;
  returnTo: string;
};

const ERROR_KEYS: Record<string, string> = {
  ACKNOWLEDGEMENT_REQUIRED: "errors.acknowledgementRequired",
  FORBIDDEN: "errors.forbidden",
  UNAUTHORIZED: "errors.unauthorized",
  VERSION_MISMATCH: "errors.versionMismatch",
  INVALID_RETURN_TO: "errors.unknown",
  UNKNOWN: "errors.unknown",
};

function ContractAcceptanceForm({ termsVersion, returnTo }: Props) {
  const t = useTranslations("Contracts.page.form");
  const checkboxId = useId();
  const errorId = useId();
  const [state, formAction, pending] = useActionState<
    ContractAcceptanceState,
    FormData
  >(acceptOrganizationContractAction, { error: null });
  const errorKey = state.error
    ? (ERROR_KEYS[state.error] ?? "errors.unknown")
    : null;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="termsVersion" value={termsVersion} />
      <input type="hidden" name="returnTo" value={returnTo} />

      <div>
        <label
          htmlFor={checkboxId}
          className="flex items-start gap-2 text-sm leading-relaxed text-foreground"
        >
          <input
            id={checkboxId}
            name="accepted"
            type="checkbox"
            required
            aria-required="true"
            aria-invalid={Boolean(errorKey)}
            aria-describedby={errorKey ? errorId : undefined}
            className="mt-0.5 size-4 shrink-0 accent-primary"
          />
          <span>{t("checkbox")}</span>
        </label>
        {errorKey ? (
          <p
            id={errorId}
            role="alert"
            className="mt-1.5 pl-6 text-xs text-danger"
          >
            {t(errorKey)}
          </p>
        ) : null}
      </div>

      <div>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("pending") : t("submit")}
        </Button>
      </div>
    </form>
  );
}

export { ContractAcceptanceForm };
