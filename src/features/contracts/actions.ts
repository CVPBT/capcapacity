"use server";

import { TRPCError } from "@trpc/server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { getPrisma } from "@/server/db/client";
import {
  acceptContract,
  CURRENT_TERMS_VERSION,
} from "@/server/modules/contracts/service";

export type ContractAcceptanceState = {
  error: string | null;
};

// Só aceita caminhos internos. O formulário envia já o caminho com locale,
// pelo que a ação nunca constrói um destino a partir de input não validado.
function safeReturnTo(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return null;
  }

  if (value.startsWith("//") || value.includes("\\")) {
    return null;
  }

  if ([...value].some((character) => character.charCodeAt(0) < 32)) {
    return null;
  }

  return value;
}

export async function acceptOrganizationContractAction(
  _previousState: ContractAcceptanceState,
  formData: FormData,
): Promise<ContractAcceptanceState> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return { error: "UNAUTHORIZED" };
  }

  const organizationId = session.session.activeOrganizationId;

  if (!organizationId) {
    return { error: "FORBIDDEN" };
  }

  if (formData.get("accepted") !== "on") {
    return { error: "ACKNOWLEDGEMENT_REQUIRED" };
  }

  const termsVersion = formData.get("termsVersion");

  if (termsVersion !== CURRENT_TERMS_VERSION) {
    return { error: "VERSION_MISMATCH" };
  }

  const returnTo = safeReturnTo(formData.get("returnTo"));

  if (!returnTo) {
    return { error: "INVALID_RETURN_TO" };
  }

  const db = getPrisma();
  const membership = await db.member.findFirst({
    where: { userId: session.user.id, organizationId },
    select: { role: true },
  });

  if (!membership) {
    return { error: "FORBIDDEN" };
  }

  try {
    await acceptContract({
      db,
      organizationId,
      userId: session.user.id,
      role: membership.role,
      termsVersion,
    });
  } catch (error) {
    if (error instanceof TRPCError) {
      if (error.code === "FORBIDDEN") {
        return { error: "FORBIDDEN" };
      }

      if (error.code === "BAD_REQUEST") {
        return { error: "VERSION_MISMATCH" };
      }
    }

    return { error: "UNKNOWN" };
  }

  revalidatePath(returnTo);
  redirect(returnTo);
}
