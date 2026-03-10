import { join }     from "path";
import { v4 as uuid } from "uuid";
import { validateAndSanitisePhoto } from "../services/photoValidator.js";
import { getRedisClient } from "../services/redis.js";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";
const PHOTO_TTL  = 3600 * 2; // 2 hours to start a job

/* ── POST /api/photo/upload ── */
export const uploadPhoto = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded. Send photo as multipart/form-data field 'photo'." });
    }

    const photoId    = uuid();
    const rawPath    = req.file.path;
    const destPath   = join(UPLOAD_DIR, `${photoId}_clean.jpg`);

    // Validate & sanitise (throws with .status on failure)
    const meta = await validateAndSanitisePhoto(rawPath, destPath);

    // Store photo reference in Redis (expires in 2h)
    const redis = getRedisClient();
    await redis.set(
      `photo:${photoId}`,
      JSON.stringify({ photoId, sanitisedPath: destPath, ...meta }),
      "EX",
      PHOTO_TTL
    );

    res.status(201).json({
      photoId,
      message:    "Photo uploaded and validated.",
      dimensions: { width: meta.width, height: meta.height },
      format:     meta.format,
      expiresIn:  `${PHOTO_TTL / 60} minutes`,
    });
  } catch (err) {
    next(err);
  }
};
