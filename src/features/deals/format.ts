const INTL_LOCALES: Record<string, string> = {
  pt: "pt-PT",
  en: "en-GB",
};

/** Business dates are shown in the operating time zone, not the host's. */
const DEAL_TIME_ZONE = "Europe/Lisbon";

function intlLocale(locale: string): string {
  return INTL_LOCALES[locale] ?? INTL_LOCALES.en;
}

export function formatMoney(
  amount: number,
  currency: string,
  locale: string,
): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    useGrouping: true,
  }).format(amount);
}

export function formatPercent(rate: number, locale: string): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(rate);
}

export function formatDate(iso: string, locale: string): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: DEAL_TIME_ZONE,
  }).format(date);
}

/** Relative time for triage surfaces ("há 3 dias", "em 6 dias"). */
export function formatRelativeDays(iso: string, locale: string): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  const diffMs = date.getTime() - Date.now();
  const diffDays = Math.round(diffMs / 86_400_000);

  if (Math.abs(diffDays) >= 1) {
    return new Intl.RelativeTimeFormat(intlLocale(locale), {
      numeric: "auto",
    }).format(diffDays, "day");
  }

  const diffHours = Math.round(diffMs / 3_600_000);

  if (Math.abs(diffHours) >= 1) {
    return new Intl.RelativeTimeFormat(intlLocale(locale), {
      numeric: "auto",
    }).format(diffHours, "hour");
  }

  return new Intl.RelativeTimeFormat(intlLocale(locale), {
    numeric: "auto",
  }).format(0, "minute");
}

export function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: DEAL_TIME_ZONE,
  }).format(date);
}

/** Two-letter monogram used by the organization avatar. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}
