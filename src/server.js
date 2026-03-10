import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { createServer } from "http";

import { videoRoutes }   from "./routes/video.js";
import { photoRoutes }   from "./routes/photo.js";
import { jobRoutes }     from "./routes/job.js";
import { errorHandler }  from "./middleware/errorHandler.js";
import { notFound }      from "./middleware/notFound.js";
import { globalLimiter } from "./middleware/rateLimiter.js";
import { ensureDirs }    from "./utils/ensureDirs.js";

const app  = express();
const PORT = process.env.PORT || 3000;

/* ── Dirs ── */
await ensureDirs();

/* ── Security & logging ── */
app.use(helmet());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

/* ── CORS ── */
const origins = (process.env.ALLOWED_ORIGINS || "").split(",").filter(Boolean);
app.use(cors({
  origin: origins.length ? origins : "*",
  methods: ["GET", "POST", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

/* ── Body parsing ── */
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

/* ── Rate limiting ── */
app.use(globalLimiter);

/* ── Health check ── */
app.get("/health", (_req, res) => res.json({
  status: "ok",
  node:   process.version,
  uptime: Math.floor(process.uptime()),
  time:   new Date().toISOString(),
}));

/* ── API Routes ── */
app.use("/api/video",  videoRoutes);
app.use("/api/photo",  photoRoutes);
app.use("/api/job",    jobRoutes);

/* ── Static outputs (download links) ── */
app.use("/outputs", express.static(process.env.OUTPUT_DIR || "./outputs"));

/* ── Error handling ── */
app.use(notFound);
app.use(errorHandler);

/* ── Start ── */
const server = createServer(app);
server.listen(PORT, () => {
  console.log(`\n🎙  LipSync Studio API`);
  console.log(`   Node  : ${process.version}`);
  console.log(`   Port  : ${PORT}`);
  console.log(`   Env   : ${process.env.NODE_ENV || "development"}`);
  console.log(`   Ready ✓\n`);
});

/* ── Graceful shutdown ── */
const shutdown = (signal) => {
  console.log(`\n${signal} received — shutting down…`);
  server.close(() => {
    console.log("HTTP server closed.");
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));
process.on("uncaughtException",  (err) => { console.error("Uncaught:", err);  process.exit(1); });
process.on("unhandledRejection", (err) => { console.error("Unhandled:", err); process.exit(1); });
