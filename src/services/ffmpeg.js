import ffmpeg    from "fluent-ffmpeg";
import { join }  from "path";

const OUTPUT_DIR = process.env.OUTPUT_DIR || "./outputs";

/**
 * Composite the talking-face pip (bottom-right circle) onto the original video.
 *
 * Pipeline:
 *  1. Scale the talking-face to 23% of the video width
 *  2. Apply a circular mask via vignette + alphamix
 *  3. Overlay bottom-right with padding
 *  4. Mux with original audio from YouTube source
 *
 * @param {string} videoPath       - Path to original video (muted) or background
 * @param {string} talkingFacePath - Wav2Lip output mp4
 * @param {string} audioPath       - Original extracted audio (.wav)
 * @param {string} jobId
 * @returns {Promise<string>}      - Final output path
 */
export const compositeVideo = (videoPath, talkingFacePath, audioPath, jobId) =>
  new Promise((resolve, reject) => {
    const outputPath = join(OUTPUT_DIR, `${jobId}_final.mp4`);

    ffmpeg()
      .input(videoPath)          // [0] background video
      .input(talkingFacePath)    // [1] talking face
      .input(audioPath)          // [2] original audio
      .complexFilter([
        // Get main video dimensions
        "[0:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2[bg]",

        // Scale talking face to 23% of width (≈ 440px at 1920)
        "[1:v]scale=440:440[face_scaled]",

        // Circular mask: create a circle alpha channel
        "[face_scaled]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(pow(X-W/2,2)+pow(Y-H/2,2),pow(min(W,H)/2,2)),255,0)'[face_circle]",

        // Overlay bottom-right (20px padding from edges)
        "[bg][face_circle]overlay=W-w-20:H-h-20:shortest=1[composited]",
      ])
      .outputOptions([
        "-map [composited]",   // use composited video
        "-map 2:a",            // use original audio
        "-c:v libx264",
        "-preset fast",
        "-crf 20",
        "-c:a aac",
        "-b:a 192k",
        "-movflags +faststart",
        "-pix_fmt yuv420p",
      ])
      .output(outputPath)
      .on("start",    (cmd) => console.log(`[ffmpeg] ${cmd}`))
      .on("progress", (p)   => console.log(`[ffmpeg] progress: ${Math.floor(p.percent || 0)}%`))
      .on("end",      ()    => { console.log(`[ffmpeg] Done → ${outputPath}`); resolve(outputPath); })
      .on("error",    (err) => {
        console.error("[ffmpeg] Error:", err.message);
        reject(new Error(`FFmpeg compositing failed: ${err.message}`));
      })
      .run();
  });

/**
 * Download YouTube video (no audio) as background for compositing.
 * Uses yt-dlp to get video-only stream.
 */
export const getVideoInfo = async (outputPath) => {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(outputPath, (err, meta) => {
      if (err) return reject(err);
      const vs = meta.streams.find(s => s.codec_type === "video");
      resolve({
        duration: meta.format.duration,
        width:    vs?.width,
        height:   vs?.height,
        fps:      eval(vs?.r_frame_rate) || 25, // "25/1" → 25
      });
    });
  });
};
