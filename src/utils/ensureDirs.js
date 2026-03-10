import { mkdir } from "fs/promises";

export const ensureDirs = async () => {
  const dirs = [
    process.env.UPLOAD_DIR  || "./uploads",
    process.env.OUTPUT_DIR  || "./outputs",
  ];
  await Promise.all(dirs.map(d => mkdir(d, { recursive: true })));
};
