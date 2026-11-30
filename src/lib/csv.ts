export interface ExportRow {
  /** 'YYYY-MM-DD' */
  date: string;
  type: string;
  title: string;
  category: string;
  /** name + fraction of the entry (0..1) allocated to that project */
  projects: { name: string; share: number }[];
  amount: number;
  currency: string;
  amount_primary: number;
  tags: string[];
  notes: string;
}

/** RFC 4180: quote when the field contains a comma, quote, or newline; double quotes. */
function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function entriesToCsv(rows: ExportRow[]): string {
  const header = "date,type,title,category,projects,amount,currency,amount_primary,tags,notes";
  const lines = rows.map((r) =>
    [
      r.date,
      r.type,
      r.title,
      r.category,
      r.projects.map((p) => `${p.name}:${Math.round(p.share * 100)}%`).join(";"),
      String(r.amount),
      r.currency,
      String(r.amount_primary),
      r.tags.join(";"),
      r.notes,
    ]
      .map(csvField)
      .join(","),
  );
  return [header, ...lines].join("\r\n") + "\r\n";
}
