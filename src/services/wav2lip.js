import { spawn } from "child_process";
import { join }  from "path";

const WAV2LIP_DIR  = process.env.WAV2LIP_DIR        || "/opt/Wav2Lip";
const CHECKPOINT   = process.env.WAV2LIP_CHECKPOINT  || "/opt/Wav2Lip/checkpoints/wav2lip_gan.pth";
const PYTHON       = process.env.PYTHON_BIN          || "python3";
const OUTPUT_DIR   = process.env.OUTPUT_DIR          || "./outputs";

/**
 * Run Wav2Lip inference.
 * @param {string} audioPath  - Path to the extracted .wav file
 * @param {string} photoPath  - Path to the uploaded face image
 * @param {string} jobId      - Unique job ID
 * @param {Function} onProgress - Called with progress string updates
 * @returns {Promise<string>} - Path to the generated talking-face video
 */
export const runWav2Lip = (audioPath, photoPath, jobId, onProgress = () => {}) =>
  new Promise((resolve, reject) => {
    const outputPath = join(OUTPUT_DIR, `${jobId}_talking_face.mp4`);

    const args = [
      join(WAV2LIP_DIR, "inference.py"),
      "--checkpoint_path", CHECKPOINT,
      "--face",            photoPath,
      "--audio",           audioPath,
      "--outfile",         outputPath,
      "--resize_factor",   "1",
      "--nosmooth",
    ];

    console.log(`[wav2lip] Starting inference for job ${jobId}`);
    console.log(`[wav2lip] Command: ${PYTHON} ${args.join(" ")}`);

    const proc = spawn(PYTHON, args, {
      cwd:     WAV2LIP_DIR,
      timeout: Number(process.env.JOB_TIMEOUT_MS) || 300_000,
      env:     { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    let stderr = "";

    proc.stdout.on("data", (d) => {
      const line = d.toString().trim();
      if (line) {
        onProgress(line);
        console.log(`[wav2lip] ${line}`);
      }
    });

    proc.stderr.on("data", (d) => {
      const line = d.toString().trim();
      stderr += line + "\n";
      if (line) {
        onProgress(line);
        console.log(`[wav2lip] ${line}`);
      }
    });

    proc.on("close", (code) => {
      if (code !== 0) {
        return reject(new Error(
          `Wav2Lip inference failed (exit ${code}). ` +
          `Check: GPU available? Checkpoint exists? Face detected?\n` +
          `stderr: ${stderr.slice(-400)}`
        ));
      }
      resolve(outputPath);
    });

    proc.on("error", (err) => {
      if (err.code === "ENOENT") {
        reject(new Error(`Python not found at '${PYTHON}'. Set PYTHON_BIN in .env`));
      } else {
        reject(err);
      }
    });
  });
