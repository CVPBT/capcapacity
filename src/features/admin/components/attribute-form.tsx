"use client";

import { Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  type AttributeDraft,
  type AttributeReference,
  attributeDraftFromDefinition,
  attributeReferenceFromDefinition,
  buildAttributePayload,
  createAttributeDraft,
  type DraftIssue,
  nextAttributeSortOrder,
  validateAttributeDraft,
} from "@/features/admin/category-draft";
import { getAdminErrorMessage } from "@/features/admin/errors";
import { trpc } from "@/lib/trpc/react";
import { AttributeDefinitionEditor } from "./attribute-definition-editor";
import type { AdminAttributeDefinition } from "./category-types";

export function AttributeForm({
  categoryId,
  attributes,
  attribute,
  groupSuggestions,
  onDone,
  onCancel,
  onBusyChange,
}: {
  categoryId: string;
  attributes: AdminAttributeDefinition[];
  attribute?: AdminAttributeDefinition;
  groupSuggestions: string[];
  onDone: () => void;
  onCancel: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const utils = trpc.useUtils();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<AttributeDraft>(() =>
    attribute
      ? attributeDraftFromDefinition(attribute)
      : createAttributeDraft({
          sortOrder: nextAttributeSortOrder(attributes),
        }),
  );

  const siblings: AttributeReference[] = attributes
    .filter((definition) => definition.id !== attribute?.id)
    .map(attributeReferenceFromDefinition);
  const issues: DraftIssue[] =
    attempt > 0 ? validateAttributeDraft(draft, siblings) : [];

  const create = trpc.admin.categories.createAttribute.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      onDone();
    },
  });
  const update = trpc.admin.categories.updateAttribute.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      onDone();
    },
  });
  const mutation = attribute ? update : create;
  const isPending = mutation.isPending;

  useEffect(() => {
    onBusyChange?.(isPending);

    return () => onBusyChange?.(false);
  }, [isPending, onBusyChange]);

  useEffect(() => {
    if (attempt === 0) return;

    wrapperRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [attempt]);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isPending) return;

    const currentIssues = validateAttributeDraft(draft, siblings);
    setAttempt((value) => value + 1);

    if (currentIssues.length > 0) return;

    const payload = buildAttributePayload(draft, siblings);

    if (attribute) {
      update.mutate({
        ...payload,
        categoryId,
        attributeId: attribute.id,
      });
    } else {
      create.mutate({ ...payload, categoryId });
    }
  }

  return (
    <div ref={wrapperRef} className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <AttributeDefinitionEditor
          draft={draft}
          onChange={setDraft}
          siblings={siblings}
          groupSuggestions={groupSuggestions}
          issues={issues}
          disabled={isPending}
        />

        {mutation.error ? (
          <Alert variant="danger" title={errorT("errors.title")}>
            <p>{getAdminErrorMessage(errorT, mutation.error)}</p>
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={isPending}>
            <Save aria-hidden="true" className="size-4" />
            {isPending ? t("saving") : t("saveAttribute")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={onCancel}
          >
            {t("cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}
