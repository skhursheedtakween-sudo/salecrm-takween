/**
 * Reading and writing spreadsheets in the browser.
 * - .xlsx: exceljs  ·  .csv: papaparse  (both loaded only when needed)
 * - Old binary .xls files are not accepted: save them as .xlsx first.
 * Security: file size and row limits on import; formula-injection protection on export.
 */
export const MAX_FILE_MB = 10;
export const MAX_ROWS = 5000;

export type SheetRows = Record<string, string>[];

export class SpreadsheetError extends Error {}

export async function readSpreadsheet(file: File): Promise<{ rows: SheetRows; sheets: number }> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new SpreadsheetError(`This file is larger than ${MAX_FILE_MB} MB.`);
  const ext = file.name.toLowerCase().split(".").pop();
  let rows: SheetRows = [];
  let sheets = 1;
  if (ext === "csv") {
    const Papa = (await import("papaparse")).default;
    const text = await file.text();
    const r = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: "greedy" });
    rows = r.data.map(clean);
  } else if (ext === "xlsx") {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(await file.arrayBuffer());
    } catch {
      throw new SpreadsheetError("Could not read this file. Use .xlsx or .csv");
    }
    sheets = wb.worksheets.length;
    wb.worksheets.forEach((ws) => {
      const head: string[] = [];
      ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => (head[i] = String(c.text || "").trim()));
      ws.eachRow((row, n) => {
        if (n === 1) return;
        const o: Record<string, string> = {};
        head.forEach((h, i) => h && (o[h] = String(row.getCell(i).text ?? "").trim()));
        if (Object.values(o).some(Boolean)) rows.push(o);
      });
    });
  } else {
    throw new SpreadsheetError(ext === "xls" ? "Old .xls files aren't supported. Open it in Excel and save as .xlsx, then upload again." : "Use an .xlsx or .csv file.");
  }
  if (!rows.length) throw new SpreadsheetError("The file has no data rows.");
  if (rows.length > MAX_ROWS) throw new SpreadsheetError(`This file has ${rows.length} rows. Split it into files of up to ${MAX_ROWS} rows.`);
  return { rows, sheets };
}

/** Drop prototype-polluting keys and stray whitespace from parsed rows. */
function clean(r: Record<string, string>) {
  const o: Record<string, string> = {};
  Object.entries(r).forEach(([k, v]) => {
    const key = String(k).trim();
    if (!key || key === "__proto__" || key === "constructor" || key === "prototype") return;
    o[key] = String(v ?? "").trim();
  });
  return o;
}

/**
 * Text that starts with = + - @ (or a tab / carriage return) could run as a formula when the file is
 * opened in Excel ("CSV/formula injection"). Such text is saved with a leading apostrophe.
 */
export const safeCell = (v: unknown) => {
  if (typeof v === "number" || typeof v === "boolean") return v;
  const s = v == null ? "" : String(v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
};

export async function writeWorkbook(sheets: Record<string, Record<string, unknown>[]>, fileName: string) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  Object.entries(sheets).forEach(([name, rows]) => {
    const ws = wb.addWorksheet(name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
    const list = rows.length ? rows : [{ Note: "No data" }];
    const cols = [...new Set(list.flatMap((r) => Object.keys(r)))];
    ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(10, c.length + 2)) }));
    list.forEach((r) => ws.addRow(Object.fromEntries(cols.map((c) => [c, safeCell(r[c])]))));
    ws.getRow(1).font = { bold: true };
  });
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.replace(/[^\w.\- ]+/g, "-");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
