import { useCallback, useRef, useState } from "react";
import { getRandomArtist } from "@/utils/Artist";
import { Artist } from "@/utils/Types";
import { addUsedArtistId, parseUsedArtistIds } from "@/utils/storage";

const USED_ARTIST_IDS_KEY = "usedArtistIds";

interface UseInitialArtistsOptions {
  setInitialLeftArtist: (artist: Artist | null) => void;
  setInitialRightArtist: (artist: Artist | null) => void;
}

const persistUsedArtistIds = (ids: string[]) => {
  try {
    if (ids.length === 0) {
      window.localStorage.removeItem(USED_ARTIST_IDS_KEY);
    } else {
      window.localStorage.setItem(USED_ARTIST_IDS_KEY, JSON.stringify(ids));
    }
  } catch {
    // Ignore storage errors (quota, private mode, etc.)
  }
};

export const useInitialArtists = ({
  setInitialLeftArtist,
  setInitialRightArtist,
}: UseInitialArtistsOptions) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const usedArtistIdsRef = useRef<string[]>(
    parseUsedArtistIds(window.localStorage.getItem(USED_ARTIST_IDS_KEY))
  );
  const initInFlightRef = useRef<Promise<void> | null>(null);

  const fetchRandomArtist = useCallback(async (includeListeners = false) => {
    const artist = await getRandomArtist(
      usedArtistIdsRef.current,
      includeListeners
    );

    if (artist?.spotifyId) {
      const nextIds = addUsedArtistId(
        usedArtistIdsRef.current,
        artist.spotifyId
      );
      usedArtistIdsRef.current = nextIds;
      persistUsedArtistIds(nextIds);
    }

    return artist;
  }, []);

  const initializeArtists = useCallback(() => {
    if (initInFlightRef.current) {
      return initInFlightRef.current;
    }

    const task = (async () => {
      try {
        setIsLoading(true);
        setError(null);
        // Limpiar la pareja anterior para que Game muestre la pantalla de
        // carga en vez de arrancar con artistas viejos.
        setInitialLeftArtist(null);
        setInitialRightArtist(null);

        const left = await fetchRandomArtist(true);
        const right = left ? await fetchRandomArtist(false) : null;

        if (left && right) {
          setInitialLeftArtist(left);
          setInitialRightArtist(right);
        } else {
          setError("No se pudieron cargar los artistas iniciales");
        }
      } catch (err) {
        console.error("Error initializing artists:", err);
        setError("Error al cargar los artistas iniciales");
      } finally {
        setIsLoading(false);
        initInFlightRef.current = null;
      }
    })();

    initInFlightRef.current = task;
    return task;
  }, [fetchRandomArtist, setInitialLeftArtist, setInitialRightArtist]);

  return { isLoading, error, initializeArtists, fetchRandomArtist };
};
