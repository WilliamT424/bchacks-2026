// Parts order CSV (PLAN.md §18): exact column order, RFC 4180 quoting, CRLF, UTF-8 BOM for Excel. Pure.
import type { Order } from "./order";

export const CSV_COLUMNS = [
  "line",
  "finding_code",
  "part_type",
  "position",
  "part_number",
  "brand",
  "kind",
  "qty",
  "unit_price",
  "ext_price",
  "currency",
  "supplier",
  "url",
  "fitment",
  "verified",
  "retrieved_at",
  "notes",
] as const;

const BOM = "﻿";

// RFC 4180: quote fields with commas, quotes or line breaks, doubling inner quotes. Text that a
// spreadsheet would run as a formula (=, +, -, @) gets a leading apostrophe.
export function csvField(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const money = (n: number | null) => (n === null ? "" : n.toFixed(2));

export function orderToCsv(order: Order): string {
  const rows: string[] = [CSV_COLUMNS.join(",")];
  for (const group of order.groups) {
    for (const l of group.lines) {
      rows.push(
        [
          l.line,
          l.findingCode,
          l.partType,
          l.position,
          l.partNumber,
          l.brand,
          l.kind,
          l.qty,
          money(l.unitPrice),
          money(l.extPrice),
          l.currency,
          l.supplier,
          l.url,
          l.fitment,
          l.verified,
          l.retrievedAt,
          l.notes.join("; "),
        ]
          .map(csvField)
          .join(","),
      );
    }
  }
  return BOM + rows.join("\r\n") + "\r\n";
}
