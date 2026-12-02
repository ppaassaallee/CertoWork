import { escapeReportText } from "../time/report";

export type ExportCell = string | number;
export const exportHours = (minutes: number) => Math.round(minutes / 60 * 100) / 100;

export function weeklyPrintHtml(title: string, subtitle: string, locale: string, sections: { title: string; columns: string[]; rows: ExportCell[][] }[]) {
  const row = (cells: ExportCell[], tag: "th" | "td") =>
    "<tr>" + cells.map(cell => "<" + tag + ">" + escapeReportText(String(cell)) + "</" + tag + ">").join("") + "</tr>";
  return '<!doctype html><html lang="' + escapeReportText(locale) + '"><meta charset="utf-8"><title>' + escapeReportText(title) + '</title><style>' +
    '@page{size:landscape;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#172432;font:13px system-ui,sans-serif}header{border-bottom:3px solid #2452b7;padding-bottom:12px}h1{margin:4px 0}header p{margin:0;color:#405167}h2{margin-top:24px}table{border-collapse:collapse;width:100%;table-layout:auto}td,th{padding:7px 8px;text-align:left;border-bottom:1px solid #d5dde8;overflow-wrap:anywhere;white-space:pre-wrap}thead{display:table-header-group}th{background:#eef3fb;print-color-adjust:exact}tr{break-inside:avoid}h2{break-after:avoid}</style><header><small>CERTO WORK · ' +
    (locale === "es" ? "TRABAJO EN EQUIPO" : "TEAM WORK") + '</small><h1>' +
    escapeReportText(title) + '</h1><p>' + escapeReportText(subtitle) + '</p></header>' + sections.map(section =>
      '<h2>' + escapeReportText(section.title) + '</h2><table><thead>' + row(section.columns, "th") +
      '</thead><tbody>' + section.rows.map(cells => row(cells, "td")).join("") + '</tbody></table>'
    ).join("") + '</html>';
}

export async function writeWeeklyWorkbook(filename: string, sections: { title: string; columns: string[]; rows: ExportCell[][] }[]) {
  const { utils, writeFile } = await import("xlsx");
  const workbook = utils.book_new();
  for (const section of sections) {
    // aoa_to_sheet stores user-entered strings as literal text, not formulas.
    const sheet = utils.aoa_to_sheet([section.columns, ...section.rows]);
    sheet["!cols"] = section.columns.map((name, col) => ({
      wch: Math.min(56, Math.max(12, name.length + 2, ...section.rows.map(row => String(row[col] ?? "").length + 2))),
    }));
    utils.book_append_sheet(workbook, sheet, section.title);
  }
  writeFile(workbook, filename, { compression: true });
}
