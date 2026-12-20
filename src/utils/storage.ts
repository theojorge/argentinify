export const MAX_USED_ARTIST_IDS = 200;

export const parseUsedArtistIds = (raw: string | null): string[] => {
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every((item): item is string => typeof item === "string")
    ) {
      return parsed;
    }
  } catch {
    // Ignore malformed localStorage values and start fresh.
  }

  return [];
};

export const addUsedArtistId = (ids: string[], id: string): string[] => {
  if (!id) {
    return ids;
  }

  const next = ids.length >= MAX_USED_ARTIST_IDS ? [] : ids;

  if (next.includes(id)) {
    return next;
  }

  return [...next, id];
};
