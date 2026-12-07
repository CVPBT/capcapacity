"use client";

import { Handshake, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { TermsSummary } from "@/features/deals/components/terms-summary";
import {
  type DealDraftIssue,
  type DealMilestoneDraft,
  validateDealDraft,
} from "@/features/deals/deal-draft";
import { actionError } from "@/features/deals/errors";
import {
  formatCents,
  parseMoneyToCents,
  sumCents,
} from "@/features/deals/money";
import type { DealTerms, Introduction } from "@/features/deals/types";
import { useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type Props = {
  introduction: Introduction;
  terms: DealTerms;
};

type MilestoneRow = DealMilestoneDraft & { key: string };

function emptyMilestone(): MilestoneRow {
  return {
    key: crypto.randomUUID(),
    title: "",
    amount: "",
    dueDate: "",
    acceptanceCriteria: "",
  };
}

function issueMessage(
  issue: DealDraftIssue | null | undefined,
  t: (key: string) => string,
): string | null {
  return issue ? t(`errors.${issue}`) : null;
}

/**
 * Registo do negócio a partir de uma introdução aceite.
 *
 * O formulário espelha as validações de `deal.create` que o utilizador pode
 * corrigir localmente (valores positivos, duas casas decimais e soma dos
 * milestones igual ao total). Os erros do servidor continuam a ser mostrados
 * por código tRPC, nunca pelo texto em português devolvido pela API.
 */
function CreateDealDialog({ introduction, terms }: Props) {
  const t = useTranslations("Deals.createDeal");
  const tDeals = useTranslations("Deals");
  const tMilestones = useTranslations("Deals.createDeal.milestones");
  const locale = useLocale();
  const router = useRouter();
  const utils = trpc.useUtils();
  const createDeal = trpc.deal.create.useMutation();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState("");
  const [amount, setAmount] = useState("");
  const [milestones, setMilestones] = useState<MilestoneRow[]>([
    emptyMilestone(),
  ]);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [validation, setValidation] = useState<ReturnType<
    typeof validateDealDraft
  > | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const titleId = useId();
  const scopeId = useId();
  const amountId = useId();
  const currencyId = useId();
  const milestonesId = useId();
  const termsId = useId();
  const submitErrorId = useId();

  const counterpart =
    introduction.direction === "inbox"
      ? introduction.fromOrganization
      : introduction.toOrganization;
  const listingTitle =
    introduction.listing?.title ?? tDeals("introductions.listingUnavailable");
  const amountCents = parseMoneyToCents(amount);
  const milestoneCents = milestones.map((milestone) =>
    parseMoneyToCents(milestone.amount),
  );
  const totalCents = sumCents(
    milestoneCents.filter((cents): cents is number => cents !== null),
  );
  const remainingCents = amountCents === null ? null : amountCents - totalCents;
  const balanced =
    amountCents !== null && amountCents > 0 && amountCents === totalCents;

  function clearFeedback() {
    setValidation(null);
    setSubmitError(null);
  }

  function resetForm() {
    setTitle("");
    setScope("");
    setAmount("");
    setMilestones([emptyMilestone()]);
    setTermsAccepted(false);
    setValidation(null);
    setSubmitError(null);
  }

  function close() {
    resetForm();
    setOpen(false);
  }

  function updateMilestone(index: number, patch: Partial<DealMilestoneDraft>) {
    clearFeedback();
    setMilestones((current) =>
      current.map((milestone, candidate) =>
        candidate === index ? { ...milestone, ...patch } : milestone,
      ),
    );
  }

  function addMilestone() {
    clearFeedback();
    setMilestones((current) => [...current, emptyMilestone()]);
  }

  function removeMilestone(index: number) {
    clearFeedback();
    setMilestones((current) =>
      current.length <= 1
        ? current
        : current.filter((_, candidate) => candidate !== index),
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const result = validateDealDraft({
      title,
      amount,
      milestones,
      termsAccepted,
    });

    setValidation(result);
    setSubmitError(null);

    if (!result.ok || result.amountCents === null) {
      requestAnimationFrame(() => {
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus();
      });
      return;
    }

    setPending(true);

    try {
      const deal = await createDeal.mutateAsync({
        introId: introduction.id,
        title: title.trim(),
        scope: scope.trim() || undefined,
        amount: (result.amountCents / 100).toFixed(2),
        currency: "EUR",
        acceptTerms: true,
        termsVersion: terms.version,
        milestones: milestones.map((milestone, index) => ({
          title: milestone.title.trim(),
          amount: ((result.milestoneCents[index] ?? 0) / 100).toFixed(2),
          dueDate: milestone.dueDate || undefined,
          acceptanceCriteria: milestone.acceptanceCriteria.trim() || undefined,
        })),
      });

      await Promise.all([
        utils.intro.list.invalidate(),
        utils.deal.list.invalidate(),
        utils.match.list.invalidate(),
      ]);

      resetForm();
      setOpen(false);
      router.push(`/deals/${deal.id}`);
      router.refresh();
    } catch (error) {
      setSubmitError(actionError(error, tDeals).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="w-full"
        onClick={() => {
          clearFeedback();
          setOpen(true);
        }}
      >
        <Handshake aria-hidden="true" />
        {t("cta")}
      </Button>

      <DealDialog
        open={open}
        onClose={close}
        title={t("title")}
        description={t("description")}
        size="lg"
        initialFocusRef={titleRef}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={close}
              disabled={pending}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" form={formId} disabled={pending}>
              {pending ? t("submitting") : t("submit")}
            </Button>
          </>
        }
      >
        <form
          ref={formRef}
          id={formId}
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-col gap-6"
        >
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle p-4">
            <div>
              <p className="label-tech">{t("introSummary")}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {introduction.listing ? (
                  <Badge variant="outline">
                    {tDeals(
                      introduction.listing.kind === "offer"
                        ? "common.offer"
                        : "common.need",
                    )}
                  </Badge>
                ) : null}
                <p className="min-w-0 text-sm font-medium text-foreground">
                  {listingTitle}
                </p>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("between", {
                  from: introduction.fromOrganization.name,
                  to: introduction.toOrganization.name,
                })}
              </p>
            </div>
            <p className="border-t border-border pt-3 text-xs text-muted-foreground">
              {t("counterpartNote", { organization: counterpart.name })}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={titleId}>{t("titleLabel")}</Label>
            <Input
              id={titleId}
              ref={titleRef}
              value={title}
              onChange={(event) => {
                clearFeedback();
                setTitle(event.target.value);
              }}
              placeholder={t("titlePlaceholder")}
              maxLength={200}
              required
              aria-invalid={Boolean(validation?.errors.title)}
              aria-describedby={
                validation?.errors.title ? `${titleId}-error` : undefined
              }
            />
            {validation?.errors.title ? (
              <p
                id={`${titleId}-error`}
                role="alert"
                className="text-xs text-danger"
              >
                {issueMessage(validation.errors.title, t)}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={scopeId}>{t("scopeLabel")}</Label>
            <Textarea
              id={scopeId}
              value={scope}
              onChange={(event) => {
                clearFeedback();
                setScope(event.target.value);
              }}
              placeholder={t("scopePlaceholder")}
              maxLength={5000}
              className="min-h-24"
              aria-describedby={`${scopeId}-hint`}
            />
            <p id={`${scopeId}-hint`} className="text-xs text-muted-foreground">
              {t("scopeHint")}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={amountId}>{t("amountLabel")}</Label>
              <Input
                id={amountId}
                value={amount}
                onChange={(event) => {
                  clearFeedback();
                  setAmount(event.target.value);
                }}
                placeholder="0.00"
                inputMode="decimal"
                autoComplete="off"
                required
                aria-invalid={Boolean(validation?.errors.amount)}
                aria-describedby={
                  validation?.errors.amount
                    ? `${amountId}-error ${amountId}-hint`
                    : `${amountId}-hint`
                }
              />
              {validation?.errors.amount ? (
                <p
                  id={`${amountId}-error`}
                  role="alert"
                  className="text-xs text-danger"
                >
                  {issueMessage(validation.errors.amount, t)}
                </p>
              ) : null}
              <p
                id={`${amountId}-hint`}
                className="text-xs text-muted-foreground"
              >
                {t("amountHint")}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={currencyId}>{t("currencyLabel")}</Label>
              <Input
                id={currencyId}
                value="EUR"
                readOnly
                aria-readonly="true"
              />
              <p className="text-xs text-muted-foreground">
                {t("currencyHint")}
              </p>
            </div>
          </div>

          <section
            aria-labelledby={milestonesId}
            className="flex flex-col gap-3 border-t border-border pt-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex max-w-[60ch] flex-col gap-1">
                <h3 id={milestonesId} className="text-h3">
                  {tMilestones("title")}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {tMilestones("description")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addMilestone}
              >
                <Plus aria-hidden="true" />
                {tMilestones("add")}
              </Button>
            </div>

            {milestones.map((milestone, index) => {
              const fieldErrors = validation?.errors.milestones[index];
              const prefix = `${formId}-m-${index}`;

              return (
                <fieldset
                  key={milestone.key}
                  className="rounded-lg border border-border bg-surface-subtle/40 p-4"
                >
                  <legend className="sr-only">
                    {tMilestones("legend", { number: index + 1 })}
                  </legend>

                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-foreground">
                      {tMilestones("legend", { number: index + 1 })}
                    </p>
                    {milestones.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={tMilestones("removeLabel", {
                          number: index + 1,
                        })}
                        onClick={() => removeMilestone(index)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <Label htmlFor={`${prefix}-title`}>
                        {tMilestones("titleLabel")}
                      </Label>
                      <Input
                        id={`${prefix}-title`}
                        value={milestone.title}
                        onChange={(event) =>
                          updateMilestone(index, { title: event.target.value })
                        }
                        placeholder={tMilestones("titlePlaceholder")}
                        maxLength={200}
                        required
                        aria-invalid={Boolean(fieldErrors?.title)}
                        aria-describedby={
                          fieldErrors?.title
                            ? `${prefix}-title-error`
                            : undefined
                        }
                      />
                      {fieldErrors?.title ? (
                        <p
                          id={`${prefix}-title-error`}
                          role="alert"
                          className="text-xs text-danger"
                        >
                          {issueMessage(fieldErrors.title, t)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`${prefix}-amount`}>
                        {tMilestones("amountLabel")}
                      </Label>
                      <Input
                        id={`${prefix}-amount`}
                        value={milestone.amount}
                        onChange={(event) =>
                          updateMilestone(index, {
                            amount: event.target.value,
                          })
                        }
                        placeholder="0.00"
                        inputMode="decimal"
                        autoComplete="off"
                        required
                        aria-invalid={Boolean(fieldErrors?.amount)}
                        aria-describedby={
                          fieldErrors?.amount
                            ? `${prefix}-amount-error`
                            : undefined
                        }
                      />
                      {fieldErrors?.amount ? (
                        <p
                          id={`${prefix}-amount-error`}
                          role="alert"
                          className="text-xs text-danger"
                        >
                          {issueMessage(fieldErrors.amount, t)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`${prefix}-dueDate`}>
                        {tMilestones("dueDateLabel")}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({tMilestones("optional")})
                        </span>
                      </Label>
                      <Input
                        id={`${prefix}-dueDate`}
                        type="date"
                        value={milestone.dueDate}
                        onChange={(event) =>
                          updateMilestone(index, {
                            dueDate: event.target.value,
                          })
                        }
                        aria-invalid={Boolean(fieldErrors?.dueDate)}
                        aria-describedby={
                          fieldErrors?.dueDate
                            ? `${prefix}-dueDate-error`
                            : undefined
                        }
                      />
                      {fieldErrors?.dueDate ? (
                        <p
                          id={`${prefix}-dueDate-error`}
                          role="alert"
                          className="text-xs text-danger"
                        >
                          {issueMessage(fieldErrors.dueDate, t)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <Label htmlFor={`${prefix}-criteria`}>
                        {tMilestones("criteriaLabel")}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({tMilestones("optional")})
                        </span>
                      </Label>
                      <Textarea
                        id={`${prefix}-criteria`}
                        value={milestone.acceptanceCriteria}
                        onChange={(event) =>
                          updateMilestone(index, {
                            acceptanceCriteria: event.target.value,
                          })
                        }
                        placeholder={tMilestones("criteriaPlaceholder")}
                        maxLength={2000}
                      />
                    </div>
                  </div>
                </fieldset>
              );
            })}

            <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-muted-foreground">
                  {tMilestones("total")}
                </span>
                <span className="font-semibold text-foreground tabular-nums">
                  {formatCents(totalCents, "EUR", locale)}
                </span>
              </div>

              {amountCents === null ? (
                <p className="text-xs text-muted-foreground">
                  {tMilestones("addAmountHint")}
                </p>
              ) : balanced ? (
                <p className="text-xs text-success">
                  {tMilestones("balanced")}
                </p>
              ) : (
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <span className="text-warning">
                    {tMilestones("unbalanced")}
                  </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {tMilestones("remaining")}:{" "}
                    {formatCents(remainingCents ?? 0, "EUR", locale)}
                  </span>
                </div>
              )}

              {validation?.errors.total ? (
                <p role="alert" className="text-xs text-danger">
                  {issueMessage(validation.errors.total, t)}
                </p>
              ) : null}
            </div>
          </section>

          <div className="flex flex-col gap-3 border-t border-border pt-5">
            <TermsSummary terms={terms} />

            <div>
              <label
                htmlFor={termsId}
                className="flex items-start gap-2 text-sm text-foreground"
              >
                <input
                  id={termsId}
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(event) => {
                    clearFeedback();
                    setTermsAccepted(event.target.checked);
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(validation?.errors.terms)}
                  aria-describedby={
                    validation?.errors.terms ? `${termsId}-error` : undefined
                  }
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span>{tDeals("terms.accept")}</span>
              </label>
              {validation?.errors.terms ? (
                <p
                  id={`${termsId}-error`}
                  role="alert"
                  className="mt-1.5 pl-6 text-xs text-danger"
                >
                  {issueMessage(validation.errors.terms, t)}
                </p>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              {t("termsNote", { version: terms.version })}
            </p>
          </div>

          {submitError ? (
            <p id={submitErrorId} role="alert" className="text-sm text-danger">
              {submitError}
            </p>
          ) : null}
        </form>
      </DealDialog>
    </>
  );
}

export { CreateDealDialog };
