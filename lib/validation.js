const USER_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/;

const LIMITS = {
  userIdMaxLength: 64,
  usernameMaxLength: 24,
  artistNameMaxLength: 80,
  maxScore: 100000,
  maxExcludeIds: 500,
};

const normalizeUserId = (value) => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > LIMITS.userIdMaxLength ||
    !USER_ID_PATTERN.test(trimmed)
  ) {
    return null;
  }

  return trimmed;
};

const normalizeText = (value, maxLength) => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > maxLength ||
    CONTROL_CHARS_PATTERN.test(trimmed)
  ) {
    return null;
  }

  return trimmed;
};

const validateScorePayload = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: "Datos inválidos" };
  }

  const userId = normalizeUserId(body.userId);
  if (!userId) {
    return { valid: false, error: "userId inválido" };
  }

  const username = normalizeText(body.username, LIMITS.usernameMaxLength);
  if (!username) {
    return {
      valid: false,
      error: `El nombre debe tener entre 1 y ${LIMITS.usernameMaxLength} caracteres`,
    };
  }

  const { score } = body;
  if (
    typeof score !== "number" ||
    !Number.isFinite(score) ||
    !Number.isInteger(score) ||
    score < 0 ||
    score > LIMITS.maxScore
  ) {
    return {
      valid: false,
      error: `El puntaje debe ser un entero entre 0 y ${LIMITS.maxScore}`,
    };
  }

  return { valid: true, value: { userId, username, score } };
};

const validateRecommendationPayload = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: "Datos inválidos" };
  }

  const userId = normalizeUserId(body.userId);
  if (!userId) {
    return { valid: false, error: "userId inválido" };
  }

  const artistName = normalizeText(body.artistName, LIMITS.artistNameMaxLength);
  if (!artistName) {
    return {
      valid: false,
      error: `El artista debe tener entre 1 y ${LIMITS.artistNameMaxLength} caracteres`,
    };
  }

  return { valid: true, value: { userId, artistName } };
};

const validateExcludeIds = (value) => {
  if (value === undefined) {
    return { valid: true, value: [] };
  }

  if (!Array.isArray(value) || value.length > LIMITS.maxExcludeIds) {
    return { valid: false, error: "excludeIds inválido" };
  }

  const uniqueIds = new Set();
  for (const item of value) {
    if (typeof item !== "string") {
      return { valid: false, error: "excludeIds inválido" };
    }

    const trimmed = item.trim();
    if (trimmed.length === 0) {
      return { valid: false, error: "excludeIds inválido" };
    }

    uniqueIds.add(trimmed);
  }

  return { valid: true, value: Array.from(uniqueIds) };
};

const formatLeaderboard = (scores, currentUserId) => {
  return scores.map((doc) => ({
    username: doc.username,
    score: doc.score,
    isCurrentUser: Boolean(
      currentUserId && String(doc.userId) === currentUserId
    ),
  }));
};

module.exports = {
  LIMITS,
  normalizeUserId,
  validateScorePayload,
  validateRecommendationPayload,
  validateExcludeIds,
  formatLeaderboard,
};
