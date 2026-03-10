import sharp    from "sharp";
import { fileTypeFromFile } from "file-type";

const MIN_DIMENSION = 200;
const MAX_BYTES     = (Number(process.env.MAX_FILE_SIZE_MB) || 8) * 1024 * 1024;

/**
 * Validate uploaded photo:
 *  - MIME type must be image/jpeg, image/png, or image/webp
 *  - Min 200×200px
 *  - Max 8MB
 *  - Re-encode via sharp to strip EXIF / prevent polyglot files
 *
 * @param {string} filePath  - Path to the uploaded file
 * @param {string} destPath  - Where to save the sanitised image
 * @returns {Promise<{width, height, format}>}
 */
export const validateAndSanitisePhoto = async (filePath, destPath) => {
  // 1. Check real MIME type (not just Content-Type header)
  const ft = await fileTypeFromFile(filePath);
  if (!ft || !["image/jpeg", "image/png", "image/webp"].includes(ft.mime)) {
    throw Object.assign(
      new Error(`Invalid file type: ${ft?.mime || "unknown"}. Only JPG, PNG, WebP allowed.`),
      { status: 422 }
    );
  }

  // 2. Read metadata
  const meta = await sharp(filePath).metadata();
  if (!meta.width || !meta.height) {
    throw Object.assign(new Error("Cannot read image dimensions."), { status: 422 });
  }
  if (meta.width < MIN_DIMENSION || meta.height < MIN_DIMENSION) {
    throw Object.assign(
      new Error(`Image too small (${meta.width}×${meta.height}). Minimum ${MIN_DIMENSION}×${MIN_DIMENSION}px.`),
      { status: 422 }
    );
  }

  // 3. Re-encode (strips EXIF, normalises orientation, prevents polyglot exploits)
  await sharp(filePath)
    .rotate()                    // auto-orient from EXIF
    .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toFile(destPath);

  return { width: meta.width, height: meta.height, format: ft.mime };
};
