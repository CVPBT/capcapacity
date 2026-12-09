const KNOWN_MESSAGES = new Set([
  "ADMIN_FORBIDDEN",
  "CATEGORY_SLUG_EXISTS",
  "CATEGORY_NOT_FOUND",
  "CATEGORY_HAS_LISTINGS",
  "ATTRIBUTE_KEY_EXISTS",
  "ATTRIBUTE_NOT_FOUND",
  "ATTRIBUTE_KEY_IN_USE",
  "ATTRIBUTE_HAS_DATA",
  "ATTRIBUTE_REFERENCED_BY_VISIBILITY",
  "ATTRIBUTE_SHOWWHEN_KEY_NOT_FOUND",
  "MODERATION_REASON_REQUIRED",
  "MODERATION_ENTITY_NOT_FOUND",
]);

type AdminErrorLike = {
  message?: string | null;
  data?: { code?: string | null } | null;
} | null;

// As mensagens do servidor são códigos estáveis (não texto visível), para que
// a UI as traduza em pt/en.
export function getAdminErrorMessage(
  t: (key: string) => string,
  error: AdminErrorLike,
): string {
  const message = error?.message ?? "";

  if (KNOWN_MESSAGES.has(message)) {
    return t(`errors.${message}`);
  }

  switch (error?.data?.code) {
    case "FORBIDDEN":
      return t("errors.FORBIDDEN");
    case "UNAUTHORIZED":
      return t("errors.UNAUTHORIZED");
    case "BAD_REQUEST":
      return t("errors.invalidInput");
    case "CONFLICT":
      return t("errors.conflict");
    case "PRECONDITION_FAILED":
      return t("errors.precondition");
    default:
      return t("errors.generic");
  }
}
