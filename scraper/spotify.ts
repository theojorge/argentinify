import { spotifyArtistsList } from "./artists.js";
import SpotifyWebApi from "spotify-web-api-node";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { launch, Page } from "puppeteer";

dotenv.config();

interface ArtistApiData {
  spotifyId: string;
  artist: string;
  image_url: string;
}

interface ArtistDocument extends ArtistApiData {
  listeners: number;
}

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || process.env.VITE_MONGODB_URI;
    if (!mongoUri) {
      throw new Error("MONGODB_URI no está definida");
    }
    const conn = await mongoose.connect(mongoUri);
    console.log(`MongoDB conectada: ${conn.connection.host}`);
    return conn;
  } catch (e) {
    console.error("Error Mongo:", e);
    process.exit(1);
  }
};

const artistSchema = new mongoose.Schema(
  {
    spotifyId: { type: String, unique: true, required: true },
    artist: { type: String, required: true },
    followers: { type: Number },
    listeners: { type: Number, required: true },
    image_url: { type: String, required: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { suppressReservedKeysWarning: true }
);

const ArtistModel = mongoose.model("Artist", artistSchema);

const spotifyApi = new SpotifyWebApi({
  clientId: process.env.SPOTIFY_CLIENT_ID,
  clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
});

async function getSpotifyToken() {
  const data = await spotifyApi.clientCredentialsGrant();
  spotifyApi.setAccessToken(data.body.access_token);
  console.log("Token Spotify OK");
}

async function scrapeMonthlyListeners(
  url: string,
  page: Page
): Promise<number | null> {
  try {
    await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });

    await new Promise((resolve) => setTimeout(resolve, 3000));

    const result = await page.evaluate(() => {
      const bodyText = document.body.innerText;
      const match = bodyText.match(/(\d[\d,.\s]*\d)\s*oyentes\s*mensuales/i);

      if (match && match[1]) {
        const cleaned = match[1].replace(/[^\d]/g, "");

        if (cleaned.length >= 5 && cleaned.length <= 10) {
          return cleaned;
        }
      }

      return null;
    });

    if (result) {
      const listeners = parseInt(result, 10);
      console.log(`[OYENTES] ✅ ${listeners.toLocaleString()}`);
      return listeners;
    }

    console.log("[OYENTES] ❌ No encontrado");
    return null;
  } catch (err) {
    console.error(
      "[OYENTES] ❌ Error:",
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

async function getArtistFromAPI(url: string): Promise<ArtistApiData | null> {
  try {
    const id = url.split("/artist/")[1].split("?")[0];

    const token = spotifyApi.getAccessToken();
    const res = await fetch(`https://api.spotify.com/v1/artists/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const body = await res.json();

    if (!body.name) {
      console.warn(`[SKIP] Respuesta inválida para ID: ${id}`);
      return null;
    }

    console.log(`${body.name} (${id})`);

    return {
      spotifyId: id,
      artist: body.name,
      image_url: body.images?.[0]?.url || "",
    };
  } catch (e: unknown) {
    console.error(`[ERROR] CATCH:`, e instanceof Error ? e.message : String(e));
    return null;
  }
}

async function saveToDatabase(data: ArtistDocument) {
  await ArtistModel.findOneAndUpdate(
    { spotifyId: data.spotifyId },
    { $set: data, updatedAt: new Date() },
    { upsert: true, new: true }
  );
  console.log(`Guardado: ${data.artist}`);
}

async function main() {
  let conn;
  let browser;

  try {
    conn = await connectDB();
    await getSpotifyToken();

    browser = await launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
      ],
    });
    const page = await browser.newPage();

    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );
    await page.setExtraHTTPHeaders({ "Accept-Language": "es-AR,es;q=0.9" });

    for (const url of spotifyArtistsList) {
      const api = await getArtistFromAPI(url);
      if (!api) continue;

      const listeners = await scrapeMonthlyListeners(url, page);
      if (!listeners) {
        console.log("No oyentes ->", api.artist);
        continue;
      }

      await saveToDatabase({
        ...api,
        listeners,
      });

      await new Promise((res) => setTimeout(res, 1500));
    }

    console.log("Terminado.");
  } finally {
    if (browser) await browser.close();
    if (conn) await mongoose.connection.close();
  }
}

main();
