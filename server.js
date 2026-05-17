const crypto = require("crypto");
const path = require("path");
const express = require("express");
const { createClient } = require("redis");
const {
  initDb,
  createLink,
  getLinkByCode,
  listLinks,
  incrementClick
} = require("./db");

const PORT = Number(process.env.PORT || 3000);
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");
const REDIS_URL = process.env.REDIS_URL || "";
const CACHE_TTL_SECONDS = Number(process.env.CACHE_TTL_SECONDS || 3600);
const BASE62 = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const app = express();
let redisClient = null;
let redisReady = false;

app.disable("x-powered-by");

app.use(express.json({ limit: "32kb" }));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", process.env.CORS_ORIGIN || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }

  next();
});

app.use(express.static(path.join(__dirname, "public")));

function generateShortCode(length = 6) {
  let code = "";

  for (let index = 0; index < length; index += 1) {
    code += BASE62[crypto.randomInt(BASE62.length)];
  }

  return code;
}

async function generateUniqueShortCode() {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const shortCode = generateShortCode();
    const existingLink = await getLinkByCode(shortCode);

    if (!existingLink) {
      return shortCode;
    }
  }

  throw new Error("Unable to generate a unique short code");
}

function validateOriginalUrl(originalUrl) {
  if (!originalUrl || typeof originalUrl !== "string") {
    return "originalUrl is required";
  }

  try {
    const parsedUrl = new URL(originalUrl);

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      return "originalUrl must start with http:// or https://";
    }
  } catch (error) {
    return "originalUrl must be a valid URL";
  }

  return null;
}

function optionalText(value) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmedValue = value.trim();
  return trimmedValue || null;
}

function cacheKey(shortCode) {
  return `link:${shortCode}`;
}

async function connectRedis() {
  if (!REDIS_URL) {
    console.log("Redis disabled. Set REDIS_URL to enable redirect caching.");
    return;
  }

  redisClient = createClient({ url: REDIS_URL });

  redisClient.on("error", (error) => {
    redisReady = false;
    console.error("Redis error:", error.message);
  });

  redisClient.on("ready", () => {
    redisReady = true;
    console.log("Redis cache connected.");
  });

  try {
    await redisClient.connect();
  } catch (error) {
    redisReady = false;
    console.error("Redis connection failed. Continuing with SQLite only:", error.message);
  }
}

async function getCachedLink(shortCode) {
  if (!redisReady || !redisClient) {
    return null;
  }

  try {
    const cachedValue = await redisClient.get(cacheKey(shortCode));
    return cachedValue ? JSON.parse(cachedValue) : null;
  } catch (error) {
    console.error("Redis read failed:", error.message);
    return null;
  }
}

async function cacheLink(link) {
  if (!redisReady || !redisClient || !link) {
    return;
  }

  try {
    await redisClient.setEx(cacheKey(link.shortCode), CACHE_TTL_SECONDS, JSON.stringify(link));
  } catch (error) {
    console.error("Redis write failed:", error.message);
  }
}

function renderNotFoundPage(shortCode) {
  const escapedCode = String(shortCode || "").replace(/[<>&"]/g, (character) => {
    const entities = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      "\"": "&quot;"
    };

    return entities[character];
  });

  return `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Short link not found</title>
        <link rel="stylesheet" href="/styles.css">
      </head>
      <body class="not-found-page">
        <main class="not-found">
          <p class="eyebrow">404</p>
          <h1>Short link not found</h1>
          <p>The code <strong>${escapedCode}</strong> does not match a saved vendor link.</p>
          <a class="button primary" href="/">Create a short link</a>
        </main>
      </body>
    </html>
  `;
}

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/shorten", asyncRoute(async (req, res) => {
  const originalUrl = typeof req.body.originalUrl === "string"
    ? req.body.originalUrl.trim()
    : req.body.originalUrl;
  const validationError = validateOriginalUrl(originalUrl);

  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const shortCode = await generateUniqueShortCode();
  const shortUrl = `${BASE_URL}/${shortCode}`;
  const link = await createLink({
    shortCode,
    shortUrl,
    originalUrl,
    title: optionalText(req.body.title),
    createdBy: optionalText(req.body.createdBy),
    vendorName: optionalText(req.body.vendorName)
  });

  await cacheLink(link);

  res.status(201).json(link);
}));

app.get("/api/stats/:shortCode", asyncRoute(async (req, res) => {
  const link = await getLinkByCode(req.params.shortCode);

  if (!link) {
    res.status(404).json({ error: "Short link not found" });
    return;
  }

  res.json(link);
}));

app.get("/api/links", asyncRoute(async (req, res) => {
  const links = await listLinks();
  res.json(links);
}));

app.get("/:shortCode", asyncRoute(async (req, res) => {
  const { shortCode } = req.params;
  let link = await getCachedLink(shortCode);

  if (!link) {
    link = await getLinkByCode(shortCode);
    await cacheLink(link);
  }

  if (!link) {
    res.status(404).send(renderNotFoundPage(shortCode));
    return;
  }

  await incrementClick(shortCode);
  res.redirect(302, link.originalUrl);
}));

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  res.status(404).send(renderNotFoundPage(req.path.slice(1)));
});

app.use((error, req, res, next) => {
  console.error(error);

  if (res.headersSent) {
    next(error);
    return;
  }

  if (error.type === "entity.parse.failed") {
    res.status(400).json({ error: "Request body must be valid JSON" });
    return;
  }

  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  await initDb();
  await connectRedis();

  app.listen(PORT, () => {
    console.log(`Vendor link shortener running at ${BASE_URL}`);
  });
}

start().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
