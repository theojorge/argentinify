const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const {
  normalizeUserId,
  validateScorePayload,
  validateRecommendationPayload,
  validateExcludeIds,
  formatLeaderboard,
} = require("./lib/validation");
require("dotenv").config();

const app = express();
const port = process.env.PORT || 5000;

// Render (y otros proxies) agregan X-Forwarded-For; sin esto el rate limit
// agrupa a todos los usuarios bajo la IP del proxy.
app.set("trust proxy", 1);

// Compression para todas las respuestas
app.use(compression());

// CORS
app.use(cors());

// Body parser con límite de tamaño
app.use(express.json({ limit: "10kb" }));

// Rate limiting para proteger la API
const apiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutos
  max: 1000, // máximo 1000 requests por IP
  message:
    "Demasiadas solicitudes desde esta IP, intenta nuevamente en 5 minutos",
  standardHeaders: true,
  legacyHeaders: false,
});

// Aplicar rate limiting solo a las rutas de API
app.use("/api/", apiLimiter);

const cache = {
  leaderboard: null, // top 10 de scores (documentos lean, incluye userId interno)
  leaderboardExpiry: 0,
};

const CACHE_TTL = 60000; // 1 minuto

const mongoUri =
  process.env.MONGODB_URI ||
  process.env.VITE_MONGODB_URI ||
  "mongodb://localhost:27017/spotify_artists";

mongoose
  .connect(mongoUri, {
    maxPoolSize: 10, // Pool de conexiones
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  })
  .then(() => console.log("MongoDB conectada"))
  .catch((err) => console.error("Error de conexión a MongoDB:", err));

// Schema para los artistas
const artistSchema = new mongoose.Schema(
  {
    spotifyId: {
      type: String,
      required: true,
      unique: true,
    },
    artist: {
      type: String,
      required: true,
    },
    listeners: {
      type: String,
      required: true,
    },
    image_url: {
      type: String,
      required: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { suppressReservedKeysWarning: true }
);

const Artist = mongoose.model("Artist", artistSchema);

// Schema para el leaderboard
const leaderboardSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  username: { type: String, required: true },
  score: { type: Number, required: true },
});

// Índice para ordenar el ranking (userId ya es unique en el schema)
leaderboardSchema.index({ score: -1 });

const Leaderboard = mongoose.model("Leaderboard", leaderboardSchema);

// Schema para recomendaciones de artistas
const artistRecommendationSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  username: { type: String, required: true },
  artistName: { type: String, required: true },
  recommendedAt: { type: Date, default: Date.now },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
  },
});

// Índices para mejor performance
artistRecommendationSchema.index({ userId: 1 }, { unique: true });
artistRecommendationSchema.index({ status: 1 });
artistRecommendationSchema.index({ recommendedAt: -1 });

const ArtistRecommendation = mongoose.model(
  "ArtistRecommendation",
  artistRecommendationSchema
);

const getTopScores = async () =>
  Leaderboard.find().sort({ score: -1 }).limit(10).lean();

const getTopScoresCached = async () => {
  const now = Date.now();
  if (cache.leaderboard && cache.leaderboardExpiry > now) {
    return cache.leaderboard;
  }

  const scores = await getTopScores();
  cache.leaderboard = scores;
  cache.leaderboardExpiry = now + CACHE_TTL;
  return scores;
};

const setLeaderboardCache = (scores) => {
  cache.leaderboard = scores;
  cache.leaderboardExpiry = Date.now() + CACHE_TTL;
};

const invalidateLeaderboardCache = () => {
  cache.leaderboard = null;
  cache.leaderboardExpiry = 0;
};

// Calcula la posición y estado del usuario sin cargar todo el leaderboard.
const getUserInfo = async (userId) => {
  const userScore = await Leaderboard.findOne({ userId }).lean();
  if (!userScore) {
    return null;
  }

  const [betterCount, totalPlayers] = await Promise.all([
    Leaderboard.countDocuments({ score: { $gt: userScore.score } }),
    Leaderboard.countDocuments(),
  ]);

  const position = betterCount + 1;
  const isInTop10 = position <= 10;

  let canRecommend = false;
  if (isInTop10) {
    const existingRecommendation = await ArtistRecommendation.exists({
      userId,
    });
    canRecommend = !existingRecommendation;
  }

  return {
    position,
    totalPlayers,
    score: userScore.score,
    username: userScore.username,
    isInTop10,
    canRecommend,
  };
};

// Ruta para obtener un artista aleatorio (OPTIMIZADA)
app.post("/api/artists/random", async (req, res) => {
  try {
    const excludeValidation = validateExcludeIds(req.body?.excludeIds);
    if (!excludeValidation.valid) {
      return res.status(400).json({ error: excludeValidation.error });
    }

    const excludeIds = excludeValidation.value;
    const includeListeners = req.body?.includeListeners !== false;

    // Definir la proyección
    const projection = {
      _id: 0,
      artist: 1,
      image_url: 1,
      spotifyId: 1,
      ...(includeListeners && { listeners: 1 }),
    };

    // Contar artistas disponibles
    const count = await Artist.countDocuments({
      spotifyId: { $nin: excludeIds },
    });

    if (count === 0) {
      // Si no hay artistas disponibles, resetear y obtener cualquier artista
      const totalCount = await Artist.countDocuments();
      if (totalCount === 0) {
        return res.status(404).json({ error: "No hay artistas disponibles" });
      }

      const randomSkip = Math.floor(Math.random() * totalCount);
      const artist = await Artist.findOne()
        .skip(randomSkip)
        .select(projection)
        .lean();

      if (!artist) {
        return res
          .status(404)
          .json({ error: "No se pudo obtener un artista aleatorio" });
      }

      console.log("[API] Reseteando lista de artistas");
      return res.json({ ...artist, reset: true });
    }

    // Obtener artista aleatorio usando skip
    const randomSkip = Math.floor(Math.random() * count);
    const artist = await Artist.findOne({
      spotifyId: { $nin: excludeIds },
    })
      .skip(randomSkip)
      .select(projection)
      .lean();

    if (!artist) {
      return res
        .status(404)
        .json({ error: "No se pudo obtener un artista aleatorio" });
    }

    console.log(`[API] Enviando artista aleatorio: ${artist.artist}`);
    res.json(artist);
  } catch (error) {
    console.error("[API] Error al obtener artista aleatorio:", error);
    res.status(500).json({ error: "Error al obtener artista aleatorio" });
  }
});

// Ruta para obtener listeners de un artista
app.post("/api/artists/listeners", async (req, res) => {
  try {
    const rawSpotifyId = req.body?.spotifyId;
    const spotifyId =
      typeof rawSpotifyId === "string" ? rawSpotifyId.trim() : "";

    // Validar que spotifyId esté presente
    if (!spotifyId || spotifyId.length > 128) {
      return res.status(400).json({ error: "Se requiere un spotifyId válido" });
    }

    // Buscar el artista por spotifyId
    const artist = await Artist.findOne(
      { spotifyId },
      { _id: 0, listeners: 1 }
    ).lean();

    if (!artist) {
      return res.status(404).json({ error: "Artista no encontrado" });
    }

    // Convertir listeners a número
    const listeners = parseInt(artist.listeners, 10);

    if (isNaN(listeners)) {
      return res
        .status(500)
        .json({ error: "Error al procesar los listeners del artista" });
    }

    console.log(
      `[API] Enviando listeners para spotifyId: ${spotifyId} - ${listeners}`
    );

    // Devolver solo los listeners
    res.json({
      listeners,
    });
  } catch (error) {
    console.error("[API] Error al obtener listeners:", error);
    res.status(500).json({ error: "Error al obtener listeners" });
  }
});

// Ruta para obtener todos los puntajes del leaderboard
app.get("/api/leaderboard", async (req, res) => {
  try {
    const { userId } = req.query;
    let currentUserId = null;

    if (userId !== undefined) {
      currentUserId = normalizeUserId(userId);
      if (!currentUserId) {
        return res.status(400).json({ error: "userId inválido" });
      }
    }

    const scores = await getTopScoresCached();
    const userInfo = currentUserId ? await getUserInfo(currentUserId) : null;

    res.json({
      leaderboard: formatLeaderboard(scores, currentUserId),
      userInfo,
    });
  } catch (error) {
    console.error("[API] Error al obtener leaderboard:", error);
    res.status(500).json({ error: "Error al obtener el leaderboard" });
  }
});

// Ruta para actualizar o crear un puntaje en el leaderboard
app.post("/api/leaderboard", async (req, res) => {
  const validation = validateScorePayload(req.body);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const { userId, username, score } = validation.value;

  try {
    // Buscar si ya existe un registro para este userId
    const existingScore = await Leaderboard.findOne({ userId });

    if (existingScore) {
      // Si el nuevo score es mayor, actualizar el registro existente
      if (score > existingScore.score) {
        await Leaderboard.updateOne({ userId }, { $set: { score, username } });
        console.log(
          `[API] Puntaje actualizado para userId: ${userId} (${existingScore.score} -> ${score})`
        );
      } else {
        console.log(
          `[API] Puntaje no supera el existente para userId: ${userId} (${score} <= ${existingScore.score})`
        );
      }
    } else {
      // Si no existe, crear un nuevo registro
      await Leaderboard.create({ userId, username, score });
      console.log(
        `[API] Nueva entrada creada para userId: ${userId} con score: ${score}`
      );
    }

    // Invalidar caché del leaderboard
    invalidateLeaderboardCache();

    // Obtener el leaderboard actualizado y refrescar caché
    const updatedScores = await getTopScores();
    setLeaderboardCache(updatedScores);

    const userInfo = await getUserInfo(userId);
    const formattedScores = formatLeaderboard(updatedScores, userId);

    console.log(
      `[API] Enviando ${formattedScores.length} puntajes actualizados con información del usuario`
    );
    res.json({
      leaderboard: formattedScores,
      userInfo,
    });
  } catch (error) {
    console.error("[API] Error al actualizar leaderboard:", error);
    res.status(500).json({ error: "Error al actualizar el leaderboard" });
  }
});

// Ruta para guardar recomendaciones de artistas
app.post("/api/recommendations", async (req, res) => {
  const validation = validateRecommendationPayload(req.body);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const { userId, artistName } = validation.value;

  try {
    // Verificar si el usuario ya ha recomendado antes
    const existingRecommendation = await ArtistRecommendation.findOne({
      userId,
    });
    if (existingRecommendation) {
      return res
        .status(403)
        .json({ error: "Ya has enviado una recomendación anteriormente" });
    }

    // Verificar si el usuario está en el top 10 y obtener su username real
    const topScores = await Leaderboard.find()
      .sort({ score: -1 })
      .limit(10)
      .lean();
    const topEntry = topScores.find(
      (entry) => entry.userId.toString() === userId
    );

    if (!topEntry) {
      return res
        .status(403)
        .json({ error: "Debes estar en el top 10 para recomendar artistas" });
    }

    // Crear la recomendación usando el username guardado en el leaderboard
    const recommendation = await ArtistRecommendation.create({
      userId,
      username: topEntry.username,
      artistName,
    });

    console.log(
      `[API] Recomendación creada: ${topEntry.username} recomendó ${artistName}`
    );

    res.status(201).json({
      message: "Recomendación guardada exitosamente",
      recommendation: {
        artistName,
        status: recommendation.status,
        recommendedAt: recommendation.recommendedAt,
      },
    });
  } catch (error) {
    // Manejar error de duplicado
    if (error.code === 11000) {
      return res
        .status(403)
        .json({ error: "Ya has enviado una recomendación anteriormente" });
    }

    console.error("[API] Error al guardar recomendación:", error);
    res.status(500).json({ error: "Error al guardar la recomendación" });
  }
});

// Rutas de API inexistentes devuelven JSON en vez de index.html
app.use("/api", (req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});

// Servir archivos estáticos de React
app.use(express.static(path.join(__dirname, "dist")));

// Ruta catch-all para React Router
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "dist", "index.html"));
});

// Manejo de JSON inválido y errores no capturados
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "JSON inválido" });
  }

  console.error("[Server] Error no manejado:", err);
  res.status(500).json({ error: "Error interno del servidor" });
});

app.listen(port, () => {
  console.log(`Servidor corriendo en el puerto ${port}`);
});
