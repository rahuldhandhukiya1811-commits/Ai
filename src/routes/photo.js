import { Router }  from "express";
import multer      from "multer";
import { join }    from "path";
import { v4 as uuid } from "uuid";
import { uploadPhoto } from "../controllers/photoController.js";
import { uploadLimiter } from "../middleware/rateLimiter.js";

const UPLOAD_DIR   = process.env.UPLOAD_DIR || "./uploads";
const MAX_BYTES    = (Number(process.env.MAX_FILE_SIZE_MB) || 8) * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename:    (_req, _file, cb) => cb(null, `${uuid()}_raw`), // no extension — validated later
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    // Loose pre-filter on MIME (proper check done in service via file-type)
    if (!file.mimetype.startsWith("image/")) {
      return cb(Object.assign(new Error("Only image files are allowed."), { status: 422 }));
    }
    cb(null, true);
  },
});

export const photoRoutes = Router();

// POST /api/photo/upload — upload & validate presenter photo
photoRoutes.post(
  "/upload",
  uploadLimiter,
  upload.single("photo"),
  uploadPhoto
);
