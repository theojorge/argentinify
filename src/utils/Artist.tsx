import { Artist } from "./Types";

export const getRandomArtist = async (
  excludeIds: string[] = [],
  includeListeners = false
): Promise<Artist | null> => {
  try {
    const response = await fetch("/api/artists/random", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ excludeIds, includeListeners }),
    });

    if (!response.ok) {
      throw new Error("Network response was not ok");
    }
    const artist = await response.json();
    return artist;
  } catch (error) {
    console.error("Error fetching random artist:", error);
    return null;
  }
};
