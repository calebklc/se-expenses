import { describe, expect, it } from "vitest";
import { entriesToCsv } from "./csv";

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
});
