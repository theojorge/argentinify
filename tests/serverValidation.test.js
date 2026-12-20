import { describe, expect, it } from "vitest";
import validation from "../lib/validation.js";

const {
  normalizeUserId,
  validateScorePayload,
  validateRecommendationPayload,
  validateExcludeIds,
  formatLeaderboard,
} = validation;

describe("normalizeUserId", () => {
  it("accepts generated ids and trims surrounding whitespace", () => {
    expect(normalizeUserId("  m1abc2-def_3 ")).toBe("m1abc2-def_3");
  });

  it("rejects non-strings, empty values, overly long values and unsafe chars", () => {
    expect(normalizeUserId(undefined)).toBeNull();
    expect(normalizeUserId(123)).toBeNull();
    expect(normalizeUserId("   ")).toBeNull();
    expect(normalizeUserId("a".repeat(65))).toBeNull();
    expect(normalizeUserId("bad id with spaces")).toBeNull();
    expect(normalizeUserId("<script>")).toBeNull();
  });
});

describe("validateScorePayload", () => {
  const valid = { userId: "user-1", username: "Theo", score: 12 };

  it("accepts and normalizes a valid payload", () => {
    expect(
      validateScorePayload({
        userId: " user-1 ",
        username: "  Theo  ",
        score: 12,
      })
    ).toEqual({
      valid: true,
      value: { userId: "user-1", username: "Theo", score: 12 },
    });
  });

  it("rejects missing or invalid fields", () => {
    expect(validateScorePayload(null).valid).toBe(false);
    expect(validateScorePayload({ ...valid, userId: "" }).valid).toBe(false);
    expect(validateScorePayload({ ...valid, username: "   " }).valid).toBe(
      false
    );
    expect(
      validateScorePayload({ ...valid, username: "a".repeat(25) }).valid
    ).toBe(false);
    expect(
      validateScorePayload({ ...valid, username: "bad\u0000name" }).valid
    ).toBe(false);
  });

  it("rejects non-numeric, negative, fractional and out-of-range scores", () => {
    expect(validateScorePayload({ ...valid, score: "12" }).valid).toBe(false);
    expect(validateScorePayload({ ...valid, score: -1 }).valid).toBe(false);
    expect(validateScorePayload({ ...valid, score: 1.5 }).valid).toBe(false);
    expect(validateScorePayload({ ...valid, score: NaN }).valid).toBe(false);
    expect(validateScorePayload({ ...valid, score: Infinity }).valid).toBe(
      false
    );
    expect(validateScorePayload({ ...valid, score: 1000000 }).valid).toBe(
      false
    );
    expect(validateScorePayload({ ...valid, score: undefined }).valid).toBe(
      false
    );
  });
});

describe("validateRecommendationPayload", () => {
  it("accepts a valid recommendation and trims the artist name", () => {
    expect(
      validateRecommendationPayload({
        userId: "user-1",
        username: "Theo",
        artistName: "  Duki  ",
      })
    ).toEqual({
      valid: true,
      value: { userId: "user-1", artistName: "Duki" },
    });
  });

  it("rejects invalid userId, empty artist names and overly long names", () => {
    expect(
      validateRecommendationPayload({
        userId: "bad id",
        artistName: "Duki",
      }).valid
    ).toBe(false);
    expect(
      validateRecommendationPayload({ userId: "user-1", artistName: "  " })
        .valid
    ).toBe(false);
    expect(
      validateRecommendationPayload({
        userId: "user-1",
        artistName: "a".repeat(81),
      }).valid
    ).toBe(false);
    expect(
      validateRecommendationPayload({
        userId: "user-1",
        artistName: "bad\u0007name",
      }).valid
    ).toBe(false);
  });
});

describe("validateExcludeIds", () => {
  it("defaults to an empty array when omitted", () => {
    expect(validateExcludeIds(undefined)).toEqual({ valid: true, value: [] });
  });

  it("accepts an array of non-empty strings and deduplicates it", () => {
    expect(validateExcludeIds(["a", "b", "a"])).toEqual({
      valid: true,
      value: ["a", "b"],
    });
  });

  it("rejects non-arrays, non-string items and oversized lists", () => {
    expect(validateExcludeIds("a").valid).toBe(false);
    expect(validateExcludeIds(["a", 1]).valid).toBe(false);
    expect(validateExcludeIds([""]).valid).toBe(false);
    expect(
      validateExcludeIds(Array.from({ length: 501 }, (_, i) => `id-${i}`)).valid
    ).toBe(false);
  });
});

describe("formatLeaderboard", () => {
  const scores = [
    { userId: "user-1", username: "Theo", score: 30 },
    { userId: "user-2", username: "Ana", score: 20 },
  ];

  it("omits userIds and flags only the requesting user", () => {
    const formatted = formatLeaderboard(scores, "user-2");

    expect(formatted).toEqual([
      { username: "Theo", score: 30, isCurrentUser: false },
      { username: "Ana", score: 20, isCurrentUser: true },
    ]);
    expect(formatted[0]).not.toHaveProperty("userId");
    expect(formatted[1]).not.toHaveProperty("userId");
  });

  it("marks nobody as current user when no userId is provided", () => {
    expect(formatLeaderboard(scores).every((e) => !e.isCurrentUser)).toBe(true);
  });
});
