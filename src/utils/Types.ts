export interface Artist {
  artist: string;
  listeners: string;
  image_url: string;
  spotifyId?: string;
}

export interface Score {
  score: number;
}

export interface Listeners {
  listeners: string | number;
}

export interface GuessArtist extends Artist {
  guessAnswer: (guess: boolean) => void;
  isGuessing?: boolean;
}

export type FetchRandomArtist = (
  includeListeners?: boolean
) => Promise<Artist | null>;

export interface GameContextType {
  hasGameStarted: boolean;
  setHasGameStarted: (value: boolean) => void;
  hasUserLost: boolean;
  setHasUserLost: (value: boolean) => void;
  score: number;
  setScore: (value: React.SetStateAction<number>) => void;
  pendingBestScore: number | null;
  setPendingBestScore: (value: number | null) => void;
  isButtonVisible: boolean;
  setIsButtonVisible: (value: boolean) => void;
  InitialRightArtist: Artist | null;
  setInitialRightArtist: (artist: Artist | null) => void;
  InitialLeftArtist: Artist | null;
  setInitialLeftArtist: (artist: Artist | null) => void;
  userId: string;
  fetchRandomArtist: FetchRandomArtist;
  initializeArtists: () => Promise<void>;
  isInitializingArtists: boolean;
  initialArtistsError: string | null;
}
