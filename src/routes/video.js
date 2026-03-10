import { Router } from "express";
import { checkVideo, processVideo } from "../controllers/videoController.js";
import { videoLimiter } from "../middleware/rateLimiter.js";

export const videoRoutes = Router();

// POST /api/video/check   — validate YouTube URL, return video info
videoRoutes.post("/check",   videoLimiter, checkVideo);

// POST /api/video/process — enqueue full lipsync job
videoRoutes.post("/process", videoLimiter, processVideo);
