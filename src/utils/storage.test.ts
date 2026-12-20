import { describe, expect, it } from "vitest";
import {
  addUsedArtistId,
  MAX_USED_ARTIST_IDS,
  parseUsedArtistIds,
} from "./storage";

describe("parseUsedArtistIds", () => {
  it("returns an empty list for missing, malformed or non-string-array data", () => {
    expect(parseUsedArtistIds(null)).toEqual([]);
    expect(parseUsedArtistIds("not-json")).toEqual([]);
    expect(parseUsedArtistIds('{"a":1}')).toEqual([]);
    expect(parseUsedArtistIds('["ok", 42]')).toEqual([]);
  });

  it("returns the stored ids when the payload is valid", () => {
    expect(parseUsedArtistIds('["id-1","id-2"]')).toEqual(["id-1", "id-2"]);
  });
});

describe("addUsedArtistId", () => {
  it("appends a new id without mutating the original array", () => {
    const original = ["id-1"];
    const next = addUsedArtistId(original, "id-2");
    expect(next).toEqual(["id-1", "id-2"]);
    expect(original).toEqual(["id-1"]);
  });

  it("does not duplicate an existing id", () => {
    expect(addUsedArtistId(["id-1"], "id-1")).toEqual(["id-1"]);
  });

  it("ignores empty ids", () => {
    expect(addUsedArtistId(["id-1"], "")).toEqual(["id-1"]);
  });

  it("resets the list before exceeding the maximum size", () => {
    const full = Array.from(
      { length: MAX_USED_ARTIST_IDS },
      (_, index) => `id-${index}`
    );
    expect(addUsedArtistId(full, "new-id")).toEqual(["new-id"]);
  });
});
