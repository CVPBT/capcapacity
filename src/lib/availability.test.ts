import { describe, expect, it } from "vitest";
import {
  AvailabilityValidationError,
  dateOnlyValue,
  normalizeAvailability,
  validateAvailability,
} from "./availability";

describe("availability", () => {
  it("normaliza disponibilidade imediata", () => {
    expect(
      normalizeAvailability({
        availabilityType: "IMMEDIATE",
        availabilityNote: "  turnos  ",
      }),
    ).toEqual({
      availabilityType: "IMMEDIATE",
      availableFrom: null,
      availableUntil: null,
      leadTimeDays: null,
      availabilityNote: "turnos",
    });
  });

  it("normaliza prazo de arranque", () => {
    expect(
      normalizeAvailability({
        availabilityType: "LEAD_TIME",
        leadTimeDays: 14,
      }),
    ).toMatchObject({
      availabilityType: "LEAD_TIME",
      leadTimeDays: 14,
    });

    expect(
      validateAvailability({
        availabilityType: "LEAD_TIME",
        leadTimeDays: 1.5,
      }),
    ).toBe("leadTimeInvalid");
  });

  it("normaliza intervalo e rejeita datas invertidas", () => {
    const result = normalizeAvailability({
      availabilityType: "FROM_DATE",
      availableFrom: "2027-03-15",
      availableUntil: "2027-06-30",
    });

    expect(result.availableFrom?.toISOString()).toBe(
      "2027-03-15T00:00:00.000Z",
    );
    expect(result.availableUntil?.toISOString()).toBe(
      "2027-06-30T00:00:00.000Z",
    );

    expect(
      validateAvailability({
        availabilityType: "FROM_DATE",
        availableFrom: "2027-06-30",
        availableUntil: "2027-03-15",
      }),
    ).toBe("untilBeforeFrom");
  });

  it("exige data de início quando o tipo é FROM_DATE", () => {
    expect(
      validateAvailability({
        availabilityType: "FROM_DATE",
      }),
    ).toBe("fromRequired");

    expect(() =>
      normalizeAvailability({ availabilityType: "FROM_DATE" }),
    ).toThrow(AvailabilityValidationError);
  });

  it("devolve vazio quando não há disponibilidade indicada", () => {
    expect(normalizeAvailability({ availabilityType: null })).toEqual({
      availabilityType: null,
      availableFrom: null,
      availableUntil: null,
      leadTimeDays: null,
      availabilityNote: null,
    });
    expect(dateOnlyValue(null)).toBe("");
    expect(dateOnlyValue(new Date("2027-03-15T00:00:00.000Z"))).toBe(
      "2027-03-15",
    );
  });
});
