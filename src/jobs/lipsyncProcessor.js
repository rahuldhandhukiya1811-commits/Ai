import { getRedisClient } from "../services/redis.js";
import { getVideoInfo, extractAudio } from "../services/ytdlp.js";
import { runWav2Lip }   from "../services/wav2lip.js";
import { compositeVideo } from "../services/ffmpeg.js";
import { cleanupFiles }  from "../utils/cleanup.js";
import { join }          from "path";
import { existsSync }    from "fs";

const OUTPUT_DIR = process.env.OUTPUT_DIR || "./outputs";

/**
 * Update job status in Redis (polled by /api/job/:id/status)
 */
const setStatus = async (jobId, data) => {
  const redis = getRedisClient();
  await redis.set(
    `job:${jobId}`,
    JSON.stringify({ jobId, updatedAt: new Date().toISOString(), ...data }),
    "EX",
    (Number(process.env.FILE_TTL_HOURS) || 48) * 3600
  );
};

/**
 * BullMQ job processor — runs in worker process.
 *
 * Job data shape:
 * {
 *   jobId:      string,
 *   youtubeUrl: string,
 *   photoPath:  string,   // sanitised photo on disk
 * }
 */
export const processLipsyncJob = async (job) => {
  const { jobId, youtubeUrl, photoPath } = job.data;
  const tempFiles = [];

  const progress = async (step, pct, message) => {
    await job.updateProgress(pct);
    await setStatus(jobId, { status: "processing", step, progress: pct, message });
    console.log(`[job:${jobId}] [${pct}%] ${step} — ${message}`);
  };

  try {
    /* ── Step 1: Validate YouTube URL ── */
    await progress("validating", 5, "Checking video availability…");
    const videoInfo = await getVideoInfo(youtubeUrl);
    await progress("validating", 10, `Found: "${videoInfo.title}" (${Math.floor(videoInfo.duration)}s)`);

    /* ── Step 2: Extract audio ── */
    await progress("extracting_audio", 15, "Extracting audio from YouTube…");
    const audioPath = await extractAudio(youtubeUrl, jobId);
    tempFiles.push(audioPath);
    await progress("extracting_audio", 35, "Audio extracted successfully.");

    /* ── Step 3: Face detection (done implicitly by Wav2Lip — it errors if no face) ── */
    await progress("detecting_face", 38, "Preparing face for lip-sync model…");

    /* ── Step 4: Wav2Lip inference ── */
    await progress("wav2lip", 40, "Running Wav2Lip AI model…");
    const talkingFacePath = await runWav2Lip(
      audioPath,
      photoPath,
      jobId,
      (msg) => job.log(msg)
    );
    tempFiles.push(talkingFacePath);
    await progress("wav2lip", 75, "Lip-sync inference complete.");

    /* ── Step 5: Composite final video ── */
    await progress("compositing", 78, "Compositing presenter overlay…");

    // For compositing we re-download the video (video-only stream)
    // or use a background placeholder. Here we composite the talking face
    // as a standalone video with a black background if no raw video is present.
    const bgPath = join(OUTPUT_DIR, `${jobId}_bg.mp4`);
    const hasBg  = existsSync(bgPath);

    // If no background video available, use the talking face as the main video
    const videoToComposite = hasBg ? bgPath : talkingFacePath;

    const finalPath = await compositeVideo(
      videoToComposite,
      talkingFacePath,
      audioPath,
      jobId
    );
    await progress("compositing", 95, "Video compositing done.");

    /* ── Done ── */
    const resultUrl = `/outputs/${jobId}_final.mp4`;
    await setStatus(jobId, {
      status:     "done",
      step:       "complete",
      progress:   100,
      message:    "Your presenter video is ready.",
      resultUrl,
      videoInfo,
      completedAt: new Date().toISOString(),
    });

    console.log(`[job:${jobId}] ✓ Complete → ${resultUrl}`);

    // Schedule cleanup
    scheduleCleanup(jobId, [audioPath, talkingFacePath, photoPath, hasBg ? bgPath : null].filter(Boolean));

    return { resultUrl };

  } catch (err) {
    console.error(`[job:${jobId}] ✗ Failed:`, err.message);
    await setStatus(jobId, {
      status:  "failed",
      step:    "error",
      progress: 0,
      message: err.message,
      failedAt: new Date().toISOString(),
    });
    throw err; // BullMQ will mark job as failed
  }
};

/**
 * Schedule file cleanup after TTL.
 */
const scheduleCleanup = (jobId, files) => {
  const ttl = (Number(process.env.FILE_TTL_HOURS) || 48) * 3_600_000;
  setTimeout(async () => {
    console.log(`[cleanup] Removing files for job ${jobId}`);
    await cleanupFiles([
      ...files,
      join(OUTPUT_DIR, `${jobId}_final.mp4`),
    ]);
  }, ttl);
};
