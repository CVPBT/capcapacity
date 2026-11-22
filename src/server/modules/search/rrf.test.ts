import { describe, expect, it } from "vitest";
import { reciprocalRankFusion } from "@/server/modules/search/rrf";

describe("reciprocalRankFusion", () => {
  it("soma 1/(k+rank) e ordena por score", () => {
    const result = reciprocalRankFusion(
      [
        [{ id: "a" }, { id: "b" }, { id: "c" }],
        [{ id: "b" }, { id: "d" }],
      ],
      { k: 60 },
    );

    expect(result.map((item) => item.id)).toEqual(["b", "a", "d", "c"]);
    expect(result[0]?.score).toBeCloseTo(1 / 62 + 1 / 61);
    expect(result[1]?.score).toBeCloseTo(1 / 61);
    expect(result[0]?.ranks).toEqual([2, 1]);
    expect(result[1]?.ranks).toEqual([1, null]);
  });

  it("não conta duplicados dentro da mesma lista", () => {
    const result = reciprocalRankFusion(
      [[{ id: "a" }, { id: "a" }, { id: "b" }]],
      {
        k: 60,
      },
    );

    expect(result).toHaveLength(2);
    expect(result[0]?.id).toBe("a");
    expect(result[0]?.score).toBeCloseTo(1 / 61);
    expect(result[1]?.score).toBeCloseTo(1 / 63);
  });

  it("respeita o limite e desempata por id", () => {
    const result = reciprocalRankFusion(
      [
        [{ id: "z" }, { id: "a" }],
        [{ id: "a" }, { id: "z" }],
      ],
      { limit: 1, k: 60 },
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe("a");
  });
});
