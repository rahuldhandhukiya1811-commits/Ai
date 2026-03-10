import { Router } from "express";
import { getJobStatus, listJobs } from "../controllers/jobController.js";

export const jobRoutes = Router();

// GET /api/job/:id/status — poll job progress
jobRoutes.get("/:id/status", getJobStatus);

// GET /api/job/list        — list recent jobs (dev only)
jobRoutes.get("/list", listJobs);
