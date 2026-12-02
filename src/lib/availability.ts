export const AVAILABILITY_TYPES = [
  "IMMEDIATE",
  "LEAD_TIME",
  "FROM_DATE",
  "ON_REQUEST",
] as const;

export type AvailabilityType = (typeof AVAILABILITY_TYPES)[number];

export type AvailabilityInput = {
  availabilityType?: AvailabilityType | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  leadTimeDays?: number | null;
  availabilityNote?: string | null;
};

export type AvailabilityFieldError =
  | "leadTimeRequired"
  | "leadTimeInvalid"
  | "fromRequired"
  | "fromInvalid"
  | "untilInvalid"
  | "untilBeforeFrom"
  | "noteTooLong";

export type AvailabilityData = {
  availabilityType: AvailabilityType | null;
  availableFrom: Date | null;
  availableUntil: Date | null;
  leadTimeDays: number | null;
  availabilityNote: string | null;
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NOTE_LENGTH = 500;
const MAX_LEAD_TIME_DAYS = 3650;

export function parseDateOnly(value: string): Date | null {
  if (!DATE_ONLY.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatAvailabilityDate(
  value: Date | string | null,
  locale: string,
): string {
  if (!value) {
    return "";
  }

  const date =
    typeof value === "string"
      ? new Date(`${value.slice(0, 10)}T00:00:00.000Z`)
      : value;

  return new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export function dateOnlyValue(value: Date | string | null): string {
  if (!value) {
    return "";
  }

  if (typeof value === "string") {
    return value.slice(0, 10);
  }

  return value.toISOString().slice(0, 10);
}

export function validateAvailability(
  input: AvailabilityInput,
): AvailabilityFieldError | null {
  const type = input.availabilityType ?? null;
  const note = input.availabilityNote?.trim() ?? "";

  if (note.length > MAX_NOTE_LENGTH) {
    return "noteTooLong";
  }

  if (!type) {
    return null;
  }

  if (type === "LEAD_TIME") {
    const days = input.leadTimeDays;

    if (days === undefined || days === null) {
      return "leadTimeRequired";
    }

    if (!Number.isInteger(days) || days < 0 || days > MAX_LEAD_TIME_DAYS) {
      return "leadTimeInvalid";
    }

    return null;
  }

  if (type === "FROM_DATE") {
    if (!input.availableFrom?.trim()) {
      return "fromRequired";
    }

    const from = parseDateOnly(input.availableFrom);

    if (!from) {
      return "fromInvalid";
    }

    if (input.availableUntil?.trim()) {
      const until = parseDateOnly(input.availableUntil);

      if (!until) {
        return "untilInvalid";
      }

      if (until < from) {
        return "untilBeforeFrom";
      }
    }
  }

  return null;
}

export function normalizeAvailability(
  input: AvailabilityInput,
): AvailabilityData {
  const error = validateAvailability(input);

  if (error) {
    throw new AvailabilityValidationError(error);
  }

  const type = input.availabilityType ?? null;
  const note = input.availabilityNote?.trim() || null;

  if (!type) {
    return {
      availabilityType: null,
      availableFrom: null,
      availableUntil: null,
      leadTimeDays: null,
      availabilityNote: null,
    };
  }

  if (type === "LEAD_TIME") {
    return {
      availabilityType: type,
      availableFrom: null,
      availableUntil: null,
      leadTimeDays: input.leadTimeDays ?? null,
      availabilityNote: note,
    };
  }

  if (type === "FROM_DATE") {
    return {
      availabilityType: type,
      availableFrom: input.availableFrom
        ? parseDateOnly(input.availableFrom)
        : null,
      availableUntil: input.availableUntil
        ? parseDateOnly(input.availableUntil)
        : null,
      leadTimeDays: null,
      availabilityNote: note,
    };
  }

  return {
    availabilityType: type,
    availableFrom: null,
    availableUntil: null,
    leadTimeDays: null,
    availabilityNote: note,
  };
}

export class AvailabilityValidationError extends Error {
  constructor(public readonly code: AvailabilityFieldError) {
    super(code);
    this.name = "AvailabilityValidationError";
  }
}
