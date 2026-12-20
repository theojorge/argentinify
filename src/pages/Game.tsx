import { Artist } from "@/utils/Types";
import CurrentScore from "@/components/CurrentScore";
import HighScore from "@/components/HighScore";
import LeftArtist from "@/components/LeftArtist";
import RightArtist from "@/components/RightArtist";
import { useState, useEffect, useContext, useRef } from "react";
import { GameContext } from "@/App";
import React from "react";
import { evaluateGuess } from "@/utils/gameLogic";

const Game = () => {
  const {
    setHasUserLost,
    score,
    setScore,
    setPendingBestScore,
    setIsButtonVisible,
    InitialRightArtist,
    InitialLeftArtist,
    fetchRandomArtist,
    initializeArtists,
    initialArtistsError,
  } = useContext(GameContext);
  const [loading, setLoading] = useState(true);
  const [leftArtist, setLeftArtist] = useState<Artist>({
    artist: "Loading...",
    listeners: "0",
    image_url: "",
  });
  const [rightArtist, setRightArtist] = useState<Artist>({
    artist: "Loading...",
    listeners: "0",
    image_url: "",
  });
  const [isGuessing, setIsGuessing] = useState(false);
  const [gameError, setGameError] = useState<string | null>(null);
  const [needsNextArtist, setNeedsNextArtist] = useState(false);

  const guessingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const [highScore, setHighScore] = useState<number>(
    Number(window.localStorage.getItem("spotify-high-score")) || 0
  );

  useEffect(() => {
    if (InitialLeftArtist && InitialRightArtist) {
      setLeftArtist(InitialLeftArtist);
      setRightArtist(InitialRightArtist);
      setLoading(false);
    } else {
      setLoading(true);
    }
  }, [InitialLeftArtist, InitialRightArtist]);

  // Limpiar el timeout pendiente si el componente se desmonta
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  // Inicializar high score
  useEffect(() => {
    if (!window.localStorage.getItem("spotify-high-score")) {
      window.localStorage.setItem("spotify-high-score", "0");
    }
  }, []);

  // Actualizar high score
  useEffect(() => {
    const storedHighScore =
      Number(window.localStorage.getItem("spotify-high-score")) || 0;

    if (score > storedHighScore) {
      window.localStorage.setItem("spotify-high-score", score.toString());
      setPendingBestScore(score);
      setHighScore(score);
    }
  }, [score, setPendingBestScore]);

  const schedule = (callback: () => void, delay: number) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      callback();
    }, delay);
  };

  const guessAnswer = async (guess: boolean) => {
    // Lock síncrono para ignorar dobles clicks mientras se resuelve el fetch
    if (guessingRef.current) {
      return;
    }
    guessingRef.current = true;
    setIsGuessing(true);
    setGameError(null);

    try {
      // Obtener los listeners del artista de la derecha
      const response = await fetch("/api/artists/listeners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spotifyId: rightArtist.spotifyId,
        }),
      });

      if (!response.ok) {
        throw new Error("Error al obtener los listeners");
      }

      const { listeners } = await response.json();

      if (typeof listeners !== "number" || !Number.isFinite(listeners)) {
        throw new Error("Listeners inválidos");
      }

      // Actualizar rightArtist con los listeners reales
      const updatedRightArtist = {
        ...rightArtist,
        listeners: listeners.toString(),
      };

      setRightArtist(updatedRightArtist);
      setIsButtonVisible(false);

      const leftListeners = parseInt(leftArtist.listeners, 10);
      const outcome = evaluateGuess(leftListeners, listeners, guess);

      if (outcome === "correct") {
        setScore((prevScore) => prevScore + 1);

        // Obtener el siguiente artista
        const newArtist = await fetchRandomArtist();

        if (!newArtist) {
          // No dejar los mismos artistas con los botones habilitados:
          // se podría farmear score. Se ofrece reintentar la carga.
          setNeedsNextArtist(true);
          setGameError(
            "No se pudo cargar el siguiente artista. Intentá de nuevo."
          );
          guessingRef.current = false;
          setIsGuessing(false);
          return;
        }

        schedule(() => {
          setLeftArtist(updatedRightArtist); // Mover rightArtist actualizado a la izquierda
          setRightArtist(newArtist); // Nuevo artista a la derecha
          setIsButtonVisible(true);
          setIsGuessing(false);
          guessingRef.current = false;
        }, 2000);
      } else {
        schedule(() => {
          setHasUserLost(true);
          setIsButtonVisible(true);
          setIsGuessing(false);
          guessingRef.current = false;
        }, 2000);
      }
    } catch (error) {
      // Un error de red no debe hacer perder al jugador
      console.error("Error al procesar la respuesta:", error);
      setGameError("No se pudieron obtener los oyentes. Intentá de nuevo.");
      setIsButtonVisible(true);
      setIsGuessing(false);
      guessingRef.current = false;
    }
  };

  const retryNextArtist = async () => {
    if (guessingRef.current || !needsNextArtist) {
      return;
    }

    guessingRef.current = true;
    setIsGuessing(true);
    setGameError(null);

    try {
      const newArtist = await fetchRandomArtist();

      if (!newArtist) {
        setGameError(
          "No se pudo cargar el siguiente artista. Intentá de nuevo."
        );
        setIsGuessing(false);
        guessingRef.current = false;
        return;
      }

      setNeedsNextArtist(false);
      setLeftArtist(rightArtist);
      setRightArtist(newArtist);
      setIsButtonVisible(true);
      setIsGuessing(false);
      guessingRef.current = false;
    } catch (error) {
      console.error("Error al reintentar cargar artista:", error);
      setGameError("No se pudo cargar el siguiente artista. Intentá de nuevo.");
      setIsGuessing(false);
      guessingRef.current = false;
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-gray-800 px-6 text-white">
        {initialArtistsError ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="text-2xl">{initialArtistsError}</p>
            <button
              type="button"
              className="rounded-full bg-blue-600 px-6 py-2 text-lg font-bold text-white transition duration-200 hover:bg-blue-700"
              onClick={() => initializeArtists()}
            >
              Reintentar
            </button>
          </div>
        ) : (
          <div className="text-center text-2xl">
            Artistas llegando, no hubo presupuesto para un telonero...
          </div>
        )}
      </div>
    );
  }

  return (
    <React.Fragment>
      <div className="absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 transform select-none rounded-full bg-white p-8 text-lg font-bold shadow-sm transition duration-200 hover:scale-105">
        VS
      </div>
      {gameError && (
        <div className="fixed top-4 left-1/2 z-50 w-[90%] max-w-md -translate-x-1/2 rounded-lg bg-red-600/95 px-4 py-3 text-center text-white shadow-lg">
          <p>{gameError}</p>
          {needsNextArtist && (
            <button
              type="button"
              disabled={isGuessing}
              className="mt-2 rounded-full bg-white px-5 py-1 font-bold text-red-700 transition hover:bg-gray-100 disabled:opacity-60"
              onClick={() => retryNextArtist()}
            >
              {isGuessing ? "Cargando..." : "Reintentar"}
            </button>
          )}
        </div>
      )}
      <div className="grid h-screen w-screen grid-rows-2 bg-gray-800 md:grid-cols-2">
        <div className="h-full w-full md:h-screen">
          <LeftArtist
            artist={leftArtist.artist}
            listeners={leftArtist.listeners}
            image_url={leftArtist.image_url}
          />
        </div>
        <div className="h-full w-full md:h-screen">
          <RightArtist
            artist={rightArtist.artist}
            listeners={rightArtist.listeners}
            image_url={rightArtist.image_url}
            guessAnswer={guessAnswer}
            isGuessing={isGuessing}
          />
        </div>

        <HighScore score={highScore} />
        <CurrentScore score={score} />
      </div>
    </React.Fragment>
  );
};

export default Game;
