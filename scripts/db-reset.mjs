// npm run db:reset: deletes the local database ./data/app.db (and SQLite's -wal/-shm side files, which belong
// to it) so the next start creates empty tables. Nothing else in ./data is touched: the report signing key
// (./data/report-signing-key.pem) stays, so reports signed before the reset still verify.
import fs from "node:fs";

const DB = "data/app.db";

let removed = 0;
for (const file of [DB, `${DB}-wal`, `${DB}-shm`]) {
  try {
    fs.rmSync(file);
    removed++;
  } catch (err) {
    if (err.code === "ENOENT") continue;
    if (err.code === "EBUSY" || err.code === "EPERM") {
      console.error(`Can't delete ${file}: it is in use. Stop "npm run dev" first, then run this again.`);
      process.exit(1);
    }
    throw err;
  }
}
console.log(removed ? `Deleted ${DB}. It will be recreated, empty, on the next start.` : `Nothing to delete: ${DB} doesn't exist.`);
