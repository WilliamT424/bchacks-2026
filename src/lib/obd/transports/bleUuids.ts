export function parseServiceUuids(csv: string | undefined): Array<number | string> {
  if (!csv || csv.trim() === "") {
    return [];
  }

  const result = new Set<number | string>();
  const entries = csv.split(",");

  for (const entry of entries) {
    const trimmed = entry.trim().toLowerCase();
    
    // Skip empty entries
    if (!trimmed) continue;

    // Check for 128-bit UUID format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    if (uuidRegex.test(trimmed)) {
      // Already lowercase, add to result
      result.add(trimmed);
      continue;
    }

    // Check for 16-bit UUID: remove leading 0x/0X and check for exactly 4 hex digits,
    // or an 8-digit zero-padded form (high 16 bits zero) whose low 16 bits are the id.
    const uuid = trimmed.replace(/^0[xX]/i, "");

    if (/^[0-9a-f]{4}$/i.test(uuid)) {
      const num = parseInt(uuid, 16);
      result.add(num);
    } else if (/^0000[0-9a-f]{4}$/i.test(uuid)) {
      const num = parseInt(uuid.slice(-4), 16);
      result.add(num);
    } else if (/^[1-3][0-9a-f]{7}$/i.test(uuid)) {
      // 32-bit Bluetooth SIG UUID (0x10000000 – 0x3FFFFFFF)
      const num = parseInt(uuid, 16);
      result.add(num);
    }
    // Invalid entries are ignored
  }

  return Array.from(result);
}