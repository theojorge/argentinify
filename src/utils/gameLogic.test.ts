import { describe, expect, it } from "vitest";
import { evaluateGuess } from "./gameLogic";

describe("evaluateGuess", () => {
  it("is correct when the right artist has more listeners and the user guessed more", () => {
    expect(evaluateGuess(1000, 2000, true)).toBe("correct");
  });

  it("is correct when the right artist has fewer listeners and the user guessed less", () => {
    expect(evaluateGuess(2000, 1000, false)).toBe("correct");
  });

  it("is incorrect when the guess does not match the listener comparison", () => {
    expect(evaluateGuess(1000, 2000, false)).toBe("incorrect");
    expect(evaluateGuess(2000, 1000, true)).toBe("incorrect");
  });

  it("counts a tie as correct for either guess", () => {
    expect(evaluateGuess(1500, 1500, true)).toBe("correct");
    expect(evaluateGuess(1500, 1500, false)).toBe("correct");
  });
});
