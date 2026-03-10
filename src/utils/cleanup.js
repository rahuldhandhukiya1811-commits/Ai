import { unlink } from "fs/promises";

export const cleanupFiles = async (paths = []) => {
  await Promise.allSettled(
    paths.filter(Boolean).map(p =>
      unlink(p).catch(err => console.warn(`[cleanup] Could not delete ${p}: ${err.message}`))
    )
  );
};
