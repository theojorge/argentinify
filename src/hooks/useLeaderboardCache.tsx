import { useState, useEffect, useCallback } from "react";

interface LeaderboardEntry {
  username: string;
  score: number;
  isCurrentUser: boolean;
}

interface UserInfo {
  position: number;
  totalPlayers: number;
  score: number;
  username: string;
  isInTop10: boolean;
  canRecommend: boolean;
}

interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  userInfo: UserInfo | null;
}

// Claves versionadas para no leer entradas viejas con otro formato
const LEADERBOARD_CACHE_KEY = "cached-leaderboard-v2";
const USER_INFO_CACHE_KEY = "cached-userinfo-v2";
const TIMESTAMP_CACHE_KEY = "leaderboard-timestamp-v2";
const CACHE_TTL = 5 * 60 * 1000;

const parseJsonSafely = (raw: string | null): unknown => {
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

// Leer caché de localStorage de forma segura (para estado inicial síncrono)
const readCachedLeaderboard = (): LeaderboardEntry[] => {
  const parsed = parseJsonSafely(localStorage.getItem(LEADERBOARD_CACHE_KEY));
  return Array.isArray(parsed) ? (parsed as LeaderboardEntry[]) : [];
};

const readCachedUserInfo = (): UserInfo | null => {
  const parsed = parseJsonSafely(localStorage.getItem(USER_INFO_CACHE_KEY));
  return parsed && typeof parsed === "object" ? (parsed as UserInfo) : null;
};

export const useLeaderboardCache = (userId?: string) => {
  // Estado inicial desde localStorage: la tabla renderiza al instante
  // sin parpadear vacía al montar (ej: entrar a la pantalla de Lost)
  const [cachedLeaderboard, setCachedLeaderboard] = useState<
    LeaderboardEntry[]
  >(readCachedLeaderboard);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(readCachedUserInfo);
  const [isLoaded, setIsLoaded] = useState(false);

  // Cargar leaderboard desde la API y guardar en localStorage
  const loadLeaderboard = useCallback(async (userId?: string) => {
    try {
      console.log("[LeaderboardCache] Cargando leaderboard desde API...");
      const url = userId
        ? `/api/leaderboard?userId=${encodeURIComponent(userId)}`
        : "/api/leaderboard";
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: LeaderboardResponse = await response.json();
      console.log(
        `[LeaderboardCache] Leaderboard cargado: ${data.leaderboard.length} entradas`
      );

      // Guardar en localStorage
      localStorage.setItem(
        LEADERBOARD_CACHE_KEY,
        JSON.stringify(data.leaderboard)
      );
      localStorage.setItem(TIMESTAMP_CACHE_KEY, Date.now().toString());
      if (data.userInfo) {
        localStorage.setItem(
          USER_INFO_CACHE_KEY,
          JSON.stringify(data.userInfo)
        );
      } else {
        localStorage.removeItem(USER_INFO_CACHE_KEY);
      }

      setCachedLeaderboard(data.leaderboard);
      setUserInfo(data.userInfo);
      setIsLoaded(true);

      return data;
    } catch (error) {
      console.error("[LeaderboardCache] Error cargando leaderboard:", error);
      setIsLoaded(true);
      // Nunca vaciar la tabla: mantener los datos en caché que ya se están mostrando
      return {
        leaderboard: readCachedLeaderboard(),
        userInfo: readCachedUserInfo(),
      };
    }
  }, []);

  // Obtener leaderboard desde caché o cargar si es necesario
  const getLeaderboard = useCallback(
    async (forceRefresh = false, userId?: string) => {
      const cached = localStorage.getItem(LEADERBOARD_CACHE_KEY);
      const timestamp = localStorage.getItem(TIMESTAMP_CACHE_KEY);
      const cachedUserInfo = readCachedUserInfo();

      // Si hay caché fresco (y tenemos la info del usuario si se pidió), usarlo
      if (!forceRefresh && cached && timestamp && (!userId || cachedUserInfo)) {
        const age = Date.now() - parseInt(timestamp, 10);
        const parsedCached = parseJsonSafely(cached);

        if (age >= 0 && age < CACHE_TTL && Array.isArray(parsedCached)) {
          console.log(
            "[LeaderboardCache] Usando leaderboard desde localStorage"
          );
          setCachedLeaderboard(parsedCached as LeaderboardEntry[]);
          setUserInfo(cachedUserInfo);
          setIsLoaded(true);
          return {
            leaderboard: parsedCached as LeaderboardEntry[],
            userInfo: cachedUserInfo,
          };
        }
      }

      // Si no hay caché o es viejo, cargar desde API
      return await loadLeaderboard(userId);
    },
    [loadLeaderboard]
  );

  // Actualizar userInfo cuando se recibe del POST
  const updateUserInfo = useCallback(
    (newUserInfo: UserInfo | null, newLeaderboard?: LeaderboardEntry[]) => {
      console.log("[LeaderboardCache] Actualizando userInfo:", newUserInfo);
      setUserInfo(newUserInfo);

      // Guardar userInfo en localStorage
      if (newUserInfo) {
        localStorage.setItem(USER_INFO_CACHE_KEY, JSON.stringify(newUserInfo));
      } else {
        localStorage.removeItem(USER_INFO_CACHE_KEY);
      }

      // Si también se proporciona el leaderboard, actualizarlo
      if (newLeaderboard) {
        setCachedLeaderboard(newLeaderboard);
        localStorage.setItem(
          LEADERBOARD_CACHE_KEY,
          JSON.stringify(newLeaderboard)
        );
        localStorage.setItem(TIMESTAMP_CACHE_KEY, Date.now().toString());
      }
    },
    []
  );

  // Revalidar cuando llega el userId (necesario para calcular posición y
  // si puede recomendar). Si el caché es viejo (>5 min) refresca en background.
  useEffect(() => {
    if (userId) {
      getLeaderboard(false, userId);
    }
  }, [getLeaderboard, userId]);

  return {
    cachedLeaderboard,
    userInfo,
    isLoaded,
    loadLeaderboard,
    getLeaderboard,
    updateUserInfo,
  };
};
