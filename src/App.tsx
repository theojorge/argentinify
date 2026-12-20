/* eslint-disable @typescript-eslint/no-empty-function */

import { useState, createContext, useMemo } from "react";
import Home from "./pages/Home";
import Game from "./pages/Game";
import Lost from "./pages/Lost";
import { GameContextType, Artist } from "./utils/Types";
import { useUserId } from "./hooks/useUserId";
import { useInitialArtists } from "./hooks/useInitialArtists";

export const GameContext = createContext<GameContextType>({
  hasGameStarted: false,
  setHasGameStarted: () => {},
  hasUserLost: false,
  setHasUserLost: () => {},
  score: 0,
  setScore: () => {},
  pendingBestScore: null,
  setPendingBestScore: () => {},
  isButtonVisible: true,
  setIsButtonVisible: () => {},
  InitialRightArtist: null,
  setInitialRightArtist: () => {},
  InitialLeftArtist: null,
  setInitialLeftArtist: () => {},
  userId: "",
  fetchRandomArtist: async () => null,
  initializeArtists: async () => {},
  isInitializingArtists: false,
  initialArtistsError: null,
});

const App = () => {
  const [hasGameStarted, setHasGameStarted] = useState<boolean>(false);
  const [hasUserLost, setHasUserLost] = useState<boolean>(false);
  const [score, setScore] = useState<number>(0);
  const [pendingBestScore, setPendingBestScore] = useState<number | null>(null);
  const [isButtonVisible, setIsButtonVisible] = useState<boolean>(true);
  const [InitialRightArtist, setInitialRightArtist] = useState<Artist | null>(
    null
  );
  const [InitialLeftArtist, setInitialLeftArtist] = useState<Artist | null>(
    null
  );
  const userId = useUserId();
  const {
    initializeArtists,
    fetchRandomArtist,
    isLoading: isInitializingArtists,
    error: initialArtistsError,
  } = useInitialArtists({ setInitialLeftArtist, setInitialRightArtist });

  const contextValue = useMemo(() => {
    return {
      hasGameStarted,
      setHasGameStarted,
      hasUserLost,
      setHasUserLost,
      score,
      setScore,
      pendingBestScore,
      setPendingBestScore,
      isButtonVisible,
      setIsButtonVisible,
      InitialRightArtist,
      setInitialRightArtist,
      InitialLeftArtist,
      setInitialLeftArtist,
      userId,
      fetchRandomArtist,
      initializeArtists,
      isInitializingArtists,
      initialArtistsError,
    };
  }, [
    hasGameStarted,
    hasUserLost,
    score,
    isButtonVisible,
    pendingBestScore,
    InitialRightArtist,
    InitialLeftArtist,
    userId,
    fetchRandomArtist,
    initializeArtists,
    isInitializingArtists,
    initialArtistsError,
  ]);

  return (
    <GameContext.Provider value={contextValue}>
      {!hasGameStarted ? <Home /> : hasUserLost ? <Lost /> : <Game />}
    </GameContext.Provider>
  );
};

export default App;
