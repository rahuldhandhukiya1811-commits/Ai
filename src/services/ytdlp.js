import { spawn }  from "child_process";
import { join }   from "path";
import { v4 as uuid } from "uuid";

const OUTPUT_DIR = process.env.OUTPUT_DIR || "./outputs";

/**
 * Extract audio from a YouTube URL using yt-dlp.
 * Returns the path to the extracted .wav file.
 */
export const extractAudio = (youtubeUrl, jobId) => new Promise((resolve, reject) => {
  const outFile = join(OUTPUT_DIR, `${jobId}_audio.wav`);

  const args = [
    "--no-playlist",
    "--extract-audio",
    "--audio-format", "wav",
    "--audio-quality", "0",
    "--output", outFile.replace(".wav", ".%(ext)s"), // yt-dlp adds extension
    "--no-progress",
    "--quiet",
    youtubeUrl,
  ];

  console.log(`[yt-dlp] Extracting audio for job ${jobId}`);
  const proc = spawn("yt-dlp", args, { timeout: 120_000 });

  let stderr = "";
  proc.stderr.on("data", (d) => { stderr += d.toString(); });

  proc.on("close", (code) => {
    if (code !== 0) {
      return reject(new Error(`yt-dlp failed (code ${code}): ${stderr.slice(0, 300)}`));
    }
    resolve(outFile);
  });

  proc.on("error", (err) => {
    if (err.code === "ENOENT") {
      reject(new Error("yt-dlp not found. Install it: https://github.com/yt-dlp/yt-dlp"));
    } else {
      reject(err);
    }
  });
});

/**
 * Validate a YouTube URL and check if the video is accessible.
 * Returns video metadata (title, duration, id).
 */
export const getVideoInfo = (youtubeUrl) => new Promise((resolve, reject) => {
  const args = [
    "--dump-json",
    "--no-playlist",
    "--skip-download",
    "--quiet",
    youtubeUrl,
  ];

  const proc = spawn("yt-dlp", args, { timeout: 30_000 });
  let stdout = "";
  let stderr = "";

  proc.stdout.on("data", (d) => { stdout += d.toString(); });
  proc.stderr.on("data", (d) => { stderr += d.toString(); });

  proc.on("close", (code) => {
    if (code !== 0) {
      return reject(new Error(`Video unavailable or private. ${stderr.slice(0, 200)}`));
    }
    try {
      const info = JSON.parse(stdout);
      resolve({
        id:       info.id,
        title:    info.title,
        duration: info.duration,
        uploader: info.uploader,
        thumbnail:info.thumbnail,
      });
    } catch {
      reject(new Error("Failed to parse video metadata"));
    }
  });

  proc.on("error", (err) => {
    if (err.code === "ENOENT") {
      reject(new Error("yt-dlp not found. Install it: pip install yt-dlp"));
    } else {
      reject(err);
    }
  });
});
