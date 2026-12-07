// Shared CSV/Excel export helper for student-record downloads.
//
// Every teacher-facing CSV (score templates, exports, QR lists) used to
// build its own Blob. They now share one routine so that:
// - a UTF-8 BOM is always present (Excel otherwise garbles Ñ and accents),
// - CRLF line endings keep old Excel versions from merging columns,
// - filenames carry the class section and the export date.

import * as XLSX from 'xlsx';

function csvEscape(value) {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Build a CSV string with a UTF-8 BOM and CRLF line endings.
 * headers: array of strings; rows: array of arrays.
 */
export function buildCsv(headers, rows) {
  const lines = [headers.map(csvEscape).join(","), ...rows.map((r) => r.map(csvEscape).join(","))];
  return `\uFEFF${lines.join("\r\n")}`;
}

/** Save a CSV blob and revoke the object URL. Returns the filename used. */
export function saveCsv(name, headers, rows) {
  const blob = new Blob([buildCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  return name;
}

/** Save an Excel (.xlsx) blob and revoke the object URL. Returns the filename used. */
export function saveExcel(name, sheets) {
  const wb = XLSX.utils.book_new();
  for (const { sheetName, headers, rows } of sheets) {
    const wsData = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  return name;
}

/** "grade-section-YYYY-MM-DD" fragment for filenames (safe characters). */
export function fileStamp(classroom) {
  const parts = [
    (classroom?.grade_level || "class").toString().trim().replace(/[^a-z0-9-]+/gi, "-"),
    (classroom?.section || "").toString().trim().replace(/[^a-z0-9-]+/gi, "-"),
  ].filter(Boolean);
  return `${parts.join("-")}-${new Date().toLocaleDateString("en-CA")}`;
}