"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const [hasError, setHasError] = useState(false);

  const load = useCallback(async () => {
    const [membersResult, invitationsResult] = await Promise.all([
      authClient.organization.listMembers(),
      authClient.organization.listInvitations(),
    ]);

    setMembers(toList<Member>(membersResult.data, "members"));
    setInvitations(toList<Invitation>(invitationsResult.data, "invitations"));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setHasError(false);

    const { error } = await authClient.organization.inviteMember({
      email,
      role,
    });

    setPending(false);

    if (error) {
      setHasError(true);
      return;
    }

    setEmail("");
    void load();
  }

  async function onRemove(memberId: string) {
    await authClient.organization.removeMember({ memberIdOrEmail: memberId });
    void load();
  }

  async function onRoleChange(memberId: string, newRole: string) {
    await authClient.organization.updateMemberRole({ memberId, role: newRole });
    void load();
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-neutral-500">{t("members")}</h2>
        {members.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("noMembers")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {members.map((member) => (
              <li
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
              >
                <span>{member.user?.email ?? member.userId}</span>
                <span className="flex items-center gap-2">
                  <select
                    className="rounded border border-neutral-300 bg-white px-2 py-1"
                    defaultValue={member.role}
                    onChange={(event) =>
                      onRoleChange(member.id, event.target.value)
                    }
                  >
                    {(["owner", "admin", "member", "viewer"] as const).map(
                      (item) => (
                        <option key={item} value={item}>
                          {t(`roles.${item}`)}
                        </option>
                      ),
                    )}
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onRemove(member.id)}
                  >
                    {t("remove")}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-neutral-500">
          {t("invitations")}
        </h2>
        {invitations.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("noInvitations")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {invitations.map((invitation) => (
              <li key={invitation.id}>
                {invitation.email}{" "}
                <span className="text-neutral-400">
                  ({invitation.role ?? "member"})
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-neutral-500">{t("invite")}</h2>
        <form onSubmit={onInvite} className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="inviteEmail">{t("email")}</Label>
            <Input
              id="inviteEmail"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="inviteRole">{t("role")}</Label>
            <select
              id="inviteRole"
              className="h-9 rounded border border-neutral-300 bg-white px-2"
              value={role}
              onChange={(event) =>
                setRole(event.target.value as (typeof ASSIGNABLE_ROLES)[number])
              }
            >
              {ASSIGNABLE_ROLES.map((item) => (
                <option key={item} value={item}>
                  {t(`roles.${item}`)}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={pending}>
            {t("send")}
          </Button>
        </form>
        {hasError ? (
          <p className="text-sm text-destructive">{t("error")}</p>
        ) : null}
      </section>
    </div>
  );
}
