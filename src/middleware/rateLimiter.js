import rateLimit from "express-rate-limit";

const make = (opts) => rateLimit({
  standardHeaders: true,
  legacyHeaders:   false,
  handler: (_req, res) =>
    res.status(429).json({ error: "Too many requests. Please try again later." }),
  ...opts,
});

// Global: 200 req / 15 min
export const globalLimiter = make({
  windowMs: 15 * 60 * 1000,
  max:      200,
  message:  "Global rate limit exceeded.",
});

// Video check/process: 20 req / hour
export const videoLimiter = make({
  windowMs: 60 * 60 * 1000,
  max:      20,
});

// Photo upload: 30 req / hour
export const uploadLimiter = make({
  windowMs: 60 * 60 * 1000,
  max:      30,
});
