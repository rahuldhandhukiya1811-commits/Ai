import "dotenv/config";
import { Worker } from "bullmq";
import { redisConnection } from "./services/redis.js";
import { processLipsyncJob } from "./jobs/lipsyncProcessor.js";
import { ensureDirs } from "./utils/ensureDirs.js";

await ensureDirs();

const CONCURRENCY = Number(process.env.JOB_CONCURRENCY) || 2;

const worker = new Worker("lipsync", processLipsyncJob, {
  connection:  redisConnection,
  concurrency: CONCURRENCY,
  removeOnComplete: { count: 100 },
  removeOnFail:     { count: 200 },
});

worker.on("active",    (job) => console.log(`[worker] ▶ Job ${job.id} started`));
worker.on("completed", (job) => console.log(`[worker] ✓ Job ${job.id} completed`));
worker.on("failed",    (job, err) => console.error(`[worker] ✗ Job ${job?.id} failed:`, err.message));
worker.on("error",     (err) => console.error("[worker] error:", err));

console.log(`\n⚙  LipSync Worker`);
console.log(`   Node        : ${process.version}`);
console.log(`   Concurrency : ${CONCURRENCY}`);
console.log(`   Queue       : lipsync`);
console.log(`   Ready ✓\n`);

const shutdown = (signal) => {
  console.log(`\n${signal} — closing worker…`);
  worker.close().then(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000);
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));
