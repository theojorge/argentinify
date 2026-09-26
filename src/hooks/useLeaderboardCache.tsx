import { useState, useEffect, useCallback } from "react";

interface LeaderboardEntry {
  userId: string;
  username: string;
  score: number;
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

// Leer caché de localStorage de forma segura (para estado inicial síncrono)
const readCachedLeaderboard = (): LeaderboardEntry[] => {
  try {
    const cached = localStorage.getItem("cached-leaderboard");
    return cached ? JSON.parse(cached) : [];
  } catch {
    return [];
  }
};

const readCachedUserInfo = (): UserInfo | null => {
  try {
    const cached = localStorage.getItem("cached-userinfo");
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
};

export const useLeaderboardCache = () => {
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
        ? `/api/leaderboard?userId=${userId}`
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
        "cached-leaderboard",
        JSON.stringify(data.leaderboard)
      );
      localStorage.setItem("leaderboard-timestamp", Date.now().toString());

      setCachedLeaderboard(data.leaderboard);
      setUserInfo(data.userInfo);
      setIsLoaded(true);

      return data;
    } catch (error) {
      console.error("[LeaderboardCache] Error cargando leaderboard:", error);
      setIsLoaded(true);
      // Nunca vaciar la tabla: mantener los datos en caché que ya se están mostrando
      const fallbackLeaderboard = readCachedLeaderboard();
      return {
        leaderboard: fallbackLeaderboard,
        userInfo: readCachedUserInfo(),
      };
    }
  }, []);

  // Obtener leaderboard desde caché o cargar si es necesario
  const getLeaderboard = useCallback(
    async (forceRefresh = false, userId?: string) => {
      const cached = localStorage.getItem("cached-leaderboard");
      const timestamp = localStorage.getItem("leaderboard-timestamp");
      const cachedUserInfo = localStorage.getItem("cached-userinfo");

      // Si hay caché y no es muy viejo (5 minutos), usarlo
      if (!forceRefresh && cached && timestamp) {
        const age = Date.now() - parseInt(timestamp);
        const fiveMinutes = 5 * 60 * 1000;

        if (age < fiveMinutes) {
          console.log(
            "[LeaderboardCache] Usando leaderboard desde localStorage"
          );
          setCachedLeaderboard(JSON.parse(cached));
          if (cachedUserInfo) {
            try {
              setUserInfo(JSON.parse(cachedUserInfo));
            } catch {
              // ignore
            }
          }
          setIsLoaded(true);
          return {
            leaderboard: JSON.parse(cached),
            userInfo: cachedUserInfo ? JSON.parse(cachedUserInfo) : null,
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
        localStorage.setItem("cached-userinfo", JSON.stringify(newUserInfo));
      } else {
        localStorage.removeItem("cached-userinfo");
      }

      // Si también se proporciona el leaderboard, actualizarlo
      if (newLeaderboard) {
        setCachedLeaderboard(newLeaderboard);
        localStorage.setItem(
          "cached-leaderboard",
          JSON.stringify(newLeaderboard)
        );
        localStorage.setItem("leaderboard-timestamp", Date.now().toString());
      }
    },
    []
  );

  // Revalidar al montar: si el caché es viejo (>5 min) refresca en background.
  // La tabla ya mostró los datos cacheados, así que nunca queda vacía.
  useEffect(() => {
    getLeaderboard();
  }, []);

  return {
    cachedLeaderboard,
    userInfo,
    isLoaded,
    loadLeaderboard,
    getLeaderboard,
    updateUserInfo,
  };
};
