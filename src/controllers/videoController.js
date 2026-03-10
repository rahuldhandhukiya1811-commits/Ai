import { getVideoInfo } from "../services/ytdlp.js";
import { getLipsyncQueue } from "../services/queue.js";
import { getRedisClient }  from "../services/redis.js";
import { v4 as uuid }      from "uuid";

const YT_REGEX = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}/;

/* ── POST /api/video/check ── */
export const checkVideo = async (req, res, next) => {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      return res.status(400).json({ error: "url is required." });
    }
    if (!YT_REGEX.test(url)) {
      return res.status(422).json({ error: "Invalid YouTube URL." });
    }

    const info = await getVideoInfo(url.trim());
    res.json({ ok: true, video: info });
  } catch (err) {
    next(err);
  }
};

/* ── POST /api/video/process ── */
export const processVideo = async (req, res, next) => {
  try {
    const { url, photoId } = req.body;

    if (!url || typeof url !== "string") {
      return res.status(400).json({ error: "url is required." });
    }
    if (!photoId || typeof photoId !== "string") {
      return res.status(400).json({ error: "photoId is required (from /api/photo/upload)." });
    }
    if (!YT_REGEX.test(url)) {
      return res.status(422).json({ error: "Invalid YouTube URL." });
    }

    // Resolve photo path from Redis
    const redis = getRedisClient();
    const photoMeta = await redis.get(`photo:${photoId}`).then(v => v ? JSON.parse(v) : null);
    if (!photoMeta) {
      return res.status(404).json({ error: "Photo not found or expired. Please upload again." });
    }

    const jobId = uuid();
    const queue = getLipsyncQueue();

    await queue.add("lipsync", {
      jobId,
      youtubeUrl: url.trim(),
      photoPath:  photoMeta.sanitisedPath,
    }, { jobId });

    // Set initial status
    await redis.set(
      `job:${jobId}`,
      JSON.stringify({
        jobId,
        status:   "queued",
        step:     "queued",
        progress: 0,
        message:  "Job queued, waiting for worker…",
        createdAt: new Date().toISOString(),
      }),
      "EX",
      (Number(process.env.FILE_TTL_HOURS) || 48) * 3600
    );

    res.status(202).json({
      jobId,
      statusUrl: `/api/job/${jobId}/status`,
      message:   "Job accepted. Poll statusUrl for progress.",
    });
  } catch (err) {
    next(err);
  }
};
