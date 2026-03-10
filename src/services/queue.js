import { Queue } from "bullmq";
import { redisConnection } from "./redis.js";

let _queue = null;

export const getLipsyncQueue = () => {
  if (!_queue) {
    _queue = new Queue("lipsync", {
      connection: redisConnection,
      defaultJobOptions: {
        attempts:    3,
        backoff:     { type: "exponential", delay: 5000 },
        timeout:     Number(process.env.JOB_TIMEOUT_MS) || 300_000,
        removeOnComplete: { count: 100 },
        removeOnFail:     { count: 200 },
      },
    });
  }
  return _queue;
};
