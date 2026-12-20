export type GuessOutcome = "correct" | "incorrect";

export const evaluateGuess = (
  leftListeners: number,
  rightListeners: number,
  guessMore: boolean
): GuessOutcome => {
  if (rightListeners === leftListeners) {
    return "correct";
  }

  const isMore = rightListeners > leftListeners;
  return isMore === guessMore ? "correct" : "incorrect";
};
