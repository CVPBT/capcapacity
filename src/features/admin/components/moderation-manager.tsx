"use client";

import { Archive, Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getAdminErrorMessage } from "@/features/admin/errors";
import { ListingStatusBadge } from "@/features/listings/components/listing-status-badge";
import { trpc } from "@/lib/trpc/react";

type Kind = "OFFER" | "NEED";
type Status = "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";

type ModerationListing = {
  id: string;
  kind: "offer" | "need";
  title: string;
  status: string;
  createdAt: string | Date;
  organization: { name: string; slug: string };
  category: { name: string };
};

export default function ModerationManager() {
  const t = useTranslations("Admin.moderation");
  const errorT = useTranslations("Admin");
  const [kind, setKind] = useState<Kind>("OFFER");
  const [status, setStatus] = useState<Status | "">("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [target, setTarget] = useState<ModerationListing | null>(null);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<"archived" | "already" | null>(null);
  const utils = trpc.useUtils();

  const list = trpc.admin.moderation.list.useQuery({
    kind,
    status: status || undefined,
    query: deferredSearch || undefined,
    limit: 50,
  });

  const archive = trpc.admin.moderation.archive.useMutation({
    onSuccess: async (data) => {
      setResult(data.alreadyArchived ? "already" : "archived");
      setTarget(null);
      setReason("");
      await Promise.all([
        utils.admin.moderation.list.invalidate(),
        utils.admin.moderation.history.invalidate(),
      ]);
    },
  });

  function startArchive(listing: ModerationListing) {
    setTarget(listing);
    setReason("");
    setResult(null);
    archive.reset();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <h2 className="text-h2">{t("title")}</h2>
        <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5">
        <fieldset className="flex w-fit rounded-md border border-border bg-background p-1">
          <legend className="sr-only">{t("tabsLabel")}</legend>
          {(["OFFER", "NEED"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => {
                setKind(value);
                setTarget(null);
                setResult(null);
              }}
              className={
                kind === value
                  ? "rounded-sm bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
                  : "rounded-sm px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              }
            >
              {t(`kinds.${value}`)}
            </button>
          ))}
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
          <div className="flex flex-col gap-2">
            <Label htmlFor="moderationSearch">{t("search")}</Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="moderationSearch"
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("searchPlaceholder")}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="moderationStatus">{t("statusFilter")}</Label>
            <Select
              id="moderationStatus"
              value={status}
              onChange={(event) => setStatus(event.target.value as Status | "")}
            >
              <option value="">{t("allStatuses")}</option>
              {(["ACTIVE", "DRAFT", "PAUSED", "ARCHIVED"] as const).map(
                (value) => (
                  <option key={value} value={value}>
                    {t(`statuses.${value}`)}
                  </option>
                ),
              )}
            </Select>
          </div>
        </div>
      </div>

      {result ? <Alert variant="info" title={t(`result.${result}`)} /> : null}

      {archive.error ? (
        <Alert variant="danger" title={t("archiveErrorTitle")}>
          <p>{getAdminErrorMessage(errorT, archive.error)}</p>
        </Alert>
      ) : null}

      {list.isLoading ? (
        <div className="grid gap-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : null}

      {list.isError ? (
        <Alert variant="danger" title={t("loadError")}>
          <p>{t("loadErrorBody")}</p>
        </Alert>
      ) : null}

      {list.data?.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong bg-surface p-6">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : null}

      <ul className="flex flex-col gap-3">
        {list.data?.map((listing) => (
          <li
            key={listing.id}
            className="rounded-lg border border-border bg-surface p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-base leading-snug font-semibold">
                    {listing.title}
                  </h3>
                  <ListingStatusBadge status={listing.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {listing.organization.name} · {listing.category.name}
                </p>
              </div>
              <Button
                type="button"
                variant={
                  listing.status === "ARCHIVED" ? "outline" : "destructive"
                }
                size="sm"
                onClick={() => startArchive(listing)}
              >
                <Archive aria-hidden="true" className="size-4" />
                {t("archive")}
              </Button>
            </div>

            {listing.status === "ARCHIVED" ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t("alreadyArchivedNote")}
              </p>
            ) : null}

            {target?.id === listing.id ? (
              <form
                className="mt-4 flex flex-col gap-3 border-t border-border pt-4"
                onSubmit={(event) => {
                  event.preventDefault();

                  if (reason.trim().length < 3) return;

                  archive.mutate({
                    kind: listing.kind === "offer" ? "OFFER" : "NEED",
                    entityId: listing.id,
                    reason,
                  });
                }}
              >
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`reason-${listing.id}`}>{t("reason")}</Label>
                  <Textarea
                    id={`reason-${listing.id}`}
                    required
                    minLength={3}
                    maxLength={1000}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder={t("reasonPlaceholder")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("reasonHint")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    variant="destructive"
                    size="sm"
                    disabled={archive.isPending || reason.trim().length < 3}
                  >
                    {archive.isPending ? t("archiving") : t("confirmArchive")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTarget(null);
                      setReason("");
                      archive.reset();
                    }}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              </form>
            ) : null}
          </li>
        ))}
      </ul>

      <AuditTrail />
    </div>
  );
}

function AuditTrail() {
  const t = useTranslations("Admin.moderation");
  const format = useFormatter();
  const history = trpc.admin.moderation.history.useQuery({ limit: 20 });

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <h3 className="border-b border-border pb-3 text-h3">{t("auditTitle")}</h3>
      {history.isLoading ? <Skeleton className="h-24 w-full" /> : null}
      {history.isError ? (
        <p className="text-sm text-danger">{t("auditError")}</p>
      ) : null}
      {history.data?.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("auditEmpty")}</p>
      ) : null}
      <ul className="flex flex-col divide-y divide-border">
        {history.data?.map((action) => (
          <li
            key={action.id}
            className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">{t(`kinds.${action.entityKind}`)}</Badge>
              <span className="text-sm font-medium">{action.adminEmail}</span>
              <span className="text-xs text-muted-foreground">
                {format.dateTime(new Date(action.createdAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{action.reason}</p>
            <p className="font-mono text-xs text-muted-foreground">
              {action.entityId}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
