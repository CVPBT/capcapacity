import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/organization/access";

// Access control das organizações (empresas). Partilhado entre servidor e
// cliente para que os tipos e as permissões coincidam.
//
// Papéis: `owner`, `admin`, `member`, `viewer`.
export const statement = {
  ...defaultStatements,
  offer: ["create", "read", "update", "delete"],
  need: ["create", "read", "update", "delete"],
} as const;

export const ac = createAccessControl(statement);

export const roles = {
  owner: ac.newRole({
    organization: ["update", "delete"],
    member: ["create", "update", "delete"],
    invitation: ["create", "cancel"],
    offer: ["create", "read", "update", "delete"],
    need: ["create", "read", "update", "delete"],
  }),
  admin: ac.newRole({
    organization: ["update"],
    member: ["create", "update", "delete"],
    invitation: ["create", "cancel"],
    offer: ["create", "read", "update", "delete"],
    need: ["create", "read", "update", "delete"],
  }),
  member: ac.newRole({
    offer: ["create", "read", "update", "delete"],
    need: ["create", "read", "update", "delete"],
  }),
  viewer: ac.newRole({
    offer: ["read"],
    need: ["read"],
  }),
};
