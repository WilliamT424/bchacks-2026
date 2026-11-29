const Database = require("better-sqlite3");
const db = new Database("./data/app.db", { readonly: true });

const rows = db.prepare(`
  SELECT id, created_at, scenario_id, user_odometer_km, scan_json, redflags_json
  FROM appraisals
  ORDER BY created_at DESC
  LIMIT 10
`).all();

for (const row of rows) {
  const scan = row.scan_json ? JSON.parse(row.scan_json) : null;
  console.log({
    id: row.id,
    created: row.created_at,
    scenario: row.scenario_id,
    appraisalKm: row.user_odometer_km,
    scanUserKm: scan?.odometer?.userKm,
    pidKm: scan?.odometer?.pidKm,
    flags: row.redflags_json
  });
}

db.close();
