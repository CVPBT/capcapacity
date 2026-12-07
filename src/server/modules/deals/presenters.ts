import type { Prisma } from "@/generated/prisma/client";

export type PublicOrganization = {
  id: string;
  name: string;
  slug: string;
};

export function money(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

export function rate(value: Prisma.Decimal): string {
  return value.toFixed(4);
}

export type DealEventDto = {
  id: string;
  type: string;
  actorUserId: string | null;
  actorOrganizationId: string | null;
  payload: Prisma.JsonValue | null;
  createdAt: Date;
};
