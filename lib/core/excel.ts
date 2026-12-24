import * as XLSX from "xlsx";

/**
 * Excel (.xlsx) import/export helpers built on SheetJS (`xlsx`).
 * Rows are plain objects; object keys become the column headers.
 */

function withXlsxExtension(filename: string): string {
  return filename.toLowerCase().endsWith(".xlsx") ? filename : `${filename}.xlsx`;
}

/**
 * Download `rows` as an .xlsx file. The keys of the row objects become
 * the header row, in first-seen order.
 */
export function exportRows(filename: string, rows: object[]): void {
  const sheet =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows as Record<string, unknown>[])
      : XLSX.utils.aoa_to_sheet([[]]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Sheet1");
  XLSX.writeFile(workbook, withXlsxExtension(filename));
}

/**
 * Read the first sheet of an uploaded .xlsx/.xls/.csv file and return its
 * rows as objects keyed by the header row. Empty cells come back as "".
 */
export async function importFile(file: File): Promise<object[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });
}

/**
 * Download a blank import template containing only the given header row,
 * e.g. downloadTemplate("products-template", ["name", "unit", "openingQty"]).
 * The headers-only form downloadTemplate(["name", "unit"]) is also accepted
 * and saves as "template.xlsx".
 */
export function downloadTemplate(filename: string, headers: string[]): void;
export function downloadTemplate(headers: string[]): void;
export function downloadTemplate(
  filenameOrHeaders: string | string[],
  maybeHeaders?: string[],
): void {
  const filename = Array.isArray(filenameOrHeaders) ? "template" : filenameOrHeaders;
  const headers = Array.isArray(filenameOrHeaders)
    ? filenameOrHeaders
    : (maybeHeaders ?? []);
  const sheet = XLSX.utils.aoa_to_sheet([headers]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Sheet1");
  XLSX.writeFile(workbook, withXlsxExtension(filename));
}
