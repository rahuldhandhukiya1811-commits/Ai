import { getRedisClient } from "../services/redis.js";
import { getLipsyncQueue } from "../services/queue.js";

/* ── GET /api/job/:id/status ── */
export const getJobStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ error: "Job ID required." });

    const redis = getRedisClient();
    const raw   = await redis.get(`job:${id}`);

    if (!raw) {
      return res.status(404).json({ error: "Job not found or expired." });
    }

    const data = JSON.parse(raw);

    // If done, include download URL
    const response = { ...data };
    if (data.status === "done" && data.resultUrl) {
      response.downloadUrl = data.resultUrl;
    }

    res.json(response);
  } catch (err) {
    next(err);
  }
};

/* ── GET /api/job/list ── (dev only) ── */
export const listJobs = async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === "production") {
      return res.status(403).json({ error: "Not available in production." });
    }

    const queue = getLipsyncQueue();
    const [waiting, active, completed, failed] = await Promise.all([
      queue.getWaiting(0, 10),
      queue.getActive(0, 10),
      queue.getCompleted(0, 10),
      queue.getFailed(0, 10),
    ]);

    res.json({
      counts: {
        waiting:   waiting.length,
        active:    active.length,
        completed: completed.length,
        failed:    failed.length,
      },
      active:    active.map(j => ({ id: j.id, progress: j.progress, data: j.data })),
      waiting:   waiting.map(j => ({ id: j.id, data: j.data })),
      failed:    failed.map(j => ({ id: j.id, error: j.failedReason })),
    });
  } catch (err) {
    next(err);
  }
};
