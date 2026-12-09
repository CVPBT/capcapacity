"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { monogram } from "@/features/listings/format";
import { authClient } from "@/lib/auth-client";

type Member = {
  id: string;
  role: string;
  userId: string;
  user?: { email?: string | null; name?: string | null } | null;
};

type Invitation = {
  id: string;
  email: string;
  role?: string | null;
};

const ASSIGNABLE_ROLES = ["admin", "member", "viewer"] as const;
const MEMBER_ROLES = ["owner", "admin", "member", "viewer"] as const;
type MemberRole = (typeof MEMBER_ROLES)[number];
type TeamError = "invite" | "role" | "remove";

function isMemberRole(value: string): value is MemberRole {
  return (MEMBER_ROLES as readonly string[]).includes(value);
}

// O Better Auth devolve `{ members, total }` para membros e um array para
// convites; normalizamos para evitar depender do formato exato.
function toList<T>(data: unknown, key: "members" | "invitations"): T[] {
  if (Array.isArray(data)) {
    return data as T[];
  }

  if (data && typeof data === "object") {
    const value = (data as Record<string, unknown>)[key];

    if (Array.isArray(value)) {
      return value as T[];
    }
  }

  return [];
}

export default function TeamManager() {
  const t = useTranslations("Team");
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof ASSIGNABLE_ROLES)[number]>("member");
  const [pending, setPending] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [rolePendingId, setRolePendingId] = useState<string | null>(null);
  const [activeRole, setActiveRole] = useState<string | null>(null);
  const [error, setError] = useState<TeamError | null>(null);

  const load = useCallback(async () => {
    try {
      const [membersResult, invitationsResult, activeMemberResult] =
        await Promise.all([
          authClient.organization.listMembers(),
          authClient.organization.listInvitations(),
          authClient.organization.getActiveMember(),
        ]);

      const activeMember = activeMemberResult.data as { role?: string } | null;

      setMembers(toList<Member>(membersResult.data, "members"));
      setInvitations(toList<Invitation>(invitationsResult.data, "invitations"));
      setActiveRole(activeMember?.role ?? null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const { error: inviteError } = await authClient.organization.inviteMember(
        {
          email,
          role,
        },
      );

      if (inviteError) {
        setError("invite");
        return;
      }

      setEmail("");
      await load();
    } finally {
      setPending(false);
    }
  }

  async function onRemove(memberId: string) {
    if (removingId || rolePendingId) return;

    setError(null);
    setRemovingId(memberId);

    try {
      const { error: removeError } = await authClient.organization.removeMember(
        {
          memberIdOrEmail: memberId,
        },
      );

      if (removeError) {
        setError("remove");
        return;
      }

      await load();
    } finally {
      setRemovingId(null);
    }
  }

  async function onRoleChange(memberId: string, newRole: string) {
    if (removingId || rolePendingId) return;

    setError(null);
    setRolePendingId(memberId);

    try {
      const { error: roleError } =
        await authClient.organization.updateMemberRole({
          memberId,
          role: newRole,
        });

      if (roleError) {
        setError("role");
        return;
      }

      await load();
    } finally {
      setRolePendingId(null);
    }
  }

  const canManageTeam = activeRole === "owner" || activeRole === "admin";
  const canManageOwners = activeRole === "owner";
  const ownerCount = members.filter((member) => member.role === "owner").length;
  const selectableRoles = canManageOwners ? MEMBER_ROLES : ASSIGNABLE_ROLES;

  const roleLabel = (value: string | null | undefined) => {
    if (value && isMemberRole(value)) {
      return t(`roles.${value}`);
    }

    return value && value.length > 0 ? value : t("roles.member");
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-8" aria-hidden="true">
        {[0, 1].map((section) => (
          <section key={section} className="flex flex-col gap-4">
            <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-3 w-6" />
            </div>
            <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-4 p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Skeleton className="size-9 shrink-0 rounded-sm" />
                    <div className="flex flex-col gap-2">
                      <Skeleton className="h-4 w-40 max-w-full" />
                      <Skeleton className="h-3 w-56 max-w-full" />
                    </div>
                  </div>
                  <Skeleton className="h-8 w-24" />
                </div>
              ))}
            </div>
          </section>
        ))}
        <Skeleton className="h-32 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      {error ? <Alert variant="danger" title={t(`${error}Error`)} /> : null}

      <section className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
          <h3 className="text-h3">{t("members")}</h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {members.length}
          </p>
        </div>
        {members.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong bg-surface px-4 py-6 text-sm text-muted-foreground">
            {t("noMembers")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {members.map((member) => {
              const memberName =
                member.user?.name ?? member.user?.email ?? member.userId;
              const memberEmail = member.user?.email ?? member.userId;
              const isOwner = member.role === "owner";
              const canEditMember =
                canManageTeam && (!isOwner || canManageOwners);
              const canRemoveMember =
                canEditMember && (!isOwner || ownerCount > 1);
              const busy =
                removingId === member.id || rolePendingId === member.id;

              return (
                <li
                  key={member.id}
                  aria-busy={busy || undefined}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary font-heading text-xs font-semibold text-primary-foreground"
                    >
                      {monogram(memberName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {memberName}
                      </p>
                      {memberEmail !== memberName ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {memberEmail}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canEditMember ? (
                      <div className="flex items-center gap-2">
                        <Select
                          selectSize="sm"
                          containerClassName="w-auto min-w-32"
                          aria-label={`${t("role")}: ${memberEmail}`}
                          value={member.role}
                          disabled={busy}
                          onChange={(event) =>
                            onRoleChange(member.id, event.target.value)
                          }
                        >
                          {selectableRoles.map((item) => (
                            <option key={item} value={item}>
                              {t(`roles.${item}`)}
                            </option>
                          ))}
                        </Select>
                        {rolePendingId === member.id ? (
                          <span className="text-xs text-muted-foreground">
                            {t("updatingRole")}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <Badge variant="neutral">{roleLabel(member.role)}</Badge>
                    )}
                    {canRemoveMember ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={
                          removingId !== null ||
                          rolePendingId !== null ||
                          pending
                        }
                        onClick={() => onRemove(member.id)}
                      >
                        {removingId === member.id ? t("removing") : t("remove")}
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3 border-b border-border pb-3">
          <h3 className="text-h3">{t("invitations")}</h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {invitations.length}
          </p>
        </div>
        {invitations.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong bg-surface px-4 py-6 text-sm text-muted-foreground">
            {t("noInvitations")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {invitations.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
              >
                <span className="min-w-0 truncate text-foreground">
                  {invitation.email}
                </span>
                <Badge variant="neutral">{roleLabel(invitation.role)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManageTeam ? (
        <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <div className="flex flex-col gap-1">
            <h3 className="text-h3">{t("invite")}</h3>
          </div>
          <form
            onSubmit={onInvite}
            className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-end lg:grid-cols-[minmax(0,1fr)_11rem_auto]"
            aria-busy={pending}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="inviteEmail">{t("email")}</Label>
              <Input
                id="inviteEmail"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="inviteRole">{t("role")}</Label>
              <Select
                id="inviteRole"
                value={role}
                onChange={(event) =>
                  setRole(
                    event.target.value as (typeof ASSIGNABLE_ROLES)[number],
                  )
                }
              >
                {ASSIGNABLE_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {t(`roles.${item}`)}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="submit"
              disabled={pending}
              className="sm:col-span-2 lg:col-span-1"
            >
              {pending ? t("sending") : t("send")}
            </Button>
          </form>
        </section>
      ) : activeRole ? (
        <p className="rounded-lg border border-dashed border-border-strong bg-surface px-4 py-6 text-sm text-muted-foreground">
          {t("readOnlyNote")}
        </p>
      ) : null}
    </div>
  );
}
