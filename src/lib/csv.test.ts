import { describe, expect, it } from "vitest";
import { entriesToCsv, entriesToCsvBlob, type ExportRow } from "./csv";

describe("entriesToCsv", () => {
  it("emits the exact header", () => {
    expect(entriesToCsv([])).toBe(
      "date,type,title,category,projects,amount,currency,amount_primary,tags,notes\r\n",
    );
  });

  it("quotes titles containing commas and joins project shares", () => {
    const csv = entriesToCsv([
      {
        date: "2026-03-01",
        type: "expense",
        title: "Server, big",
        category: "VPS",
        projects: [
          { name: "A", share: 1 / 3 },
          { name: "B", share: 2 / 3 },
        ],
        amount: 30,
        currency: "USD",
        amount_primary: 234,
        tags: ["infra", "monthly"],
        notes: 'said "hi"',
      },
    ]);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[1]).toBe(
      '2026-03-01,expense,"Server, big",VPS,A:33%;B:67%,30,USD,234,infra;monthly,"said ""hi"""',
    );
  });

  it("prefixes the UTF-8 BOM so Excel keeps CJK readable", async () => {
    const rows: ExportRow[] = [
      {
        date: "2026-03-01",
        type: "expense",
        title: "伺服器費用",
        category: "訂閱服務",
        projects: [{ name: "主題店", share: 1 }],
        amount: 30,
        currency: "USD",
        amount_primary: 234,
        tags: ["基礎設施"],
        notes: "客戶要求「盡快」",
      },
    ];
    const blob = entriesToCsvBlob(rows);
    expect(blob.type).toBe("text/csv;charset=utf-8");
    // Assert on bytes: blob.text() strips a leading BOM, which is exactly what must not
    // happen to the file Excel opens.
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
    // the payload stays exactly the pure-CSV output
    expect(text).toBe(`\uFEFF${entriesToCsv(rows)}`);
    expect(text).toContain("伺服器費用");
    expect(text).toContain("客戶要求「盡快」");
  });
});
