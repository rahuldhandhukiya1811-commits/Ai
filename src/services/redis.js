import Redis from "ioredis";

export const redisConnection = {
  host:     process.env.REDIS_HOST     || "127.0.0.1",
  port:     Number(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null, // required by BullMQ
};

/* Shared Redis client for status reads */
let _client = null;
export const getRedisClient = () => {
  if (!_client) {
    _client = new Redis(redisConnection);
    _client.on("error", (err) => console.error("[redis]", err.message));
  }
  return _client;
};
