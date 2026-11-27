import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";

describe("parseCsv", () => {
  it("splits simple rows and cells", () => {
    expect(parseCsv("a,b,c\n1,2,3")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
  });

  it("handles CRLF, lone CR and a trailing newline", () => {
    expect(parseCsv("a,b\r\n1,2\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(parseCsv("a,b\r1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("keeps commas, newlines and escaped quotes inside quoted fields", () => {
    const text = 'title,description\n"Bleak House","A ""fog"", a court,\nand a case"';
    expect(parseCsv(text)).toEqual([
      ["title", "description"],
      ["Bleak House", 'A "fog", a court,\nand a case'],
    ]);
  });

  it("strips a UTF-8 byte order mark", () => {
    expect(parseCsv("﻿isbn,title\n1,x")[0]).toEqual(["isbn", "title"]);
  });

  it("drops blank and whitespace-only rows", () => {
    expect(parseCsv("a,b\n\n   \n1,2\n,\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("keeps empty cells in the middle and at the end of a row", () => {
    expect(parseCsv("a,,c,\n")).toEqual([["a", "", "c", ""]]);
  });

  it("returns no rows for empty input", () => {
    expect(parseCsv("")).toEqual([]);
    expect(parseCsv("\n\r\n")).toEqual([]);
  });

  it("treats an unterminated quote as running to the end of the input", () => {
    expect(parseCsv('a,"b\nc')).toEqual([["a", "b\nc"]]);
  });
});

describe("toCsv", () => {
  it("quotes only cells that need it and joins rows with CRLF", () => {
    expect(
      toCsv([
        ["isbn", "title"],
        ["123", 'Say "hi", world'],
        ["456", "two\nlines"],
      ]),
    ).toBe('isbn,title\r\n123,"Say ""hi"", world"\r\n456,"two\nlines"');
  });

  it("round-trips through parseCsv", () => {
    const rows = [
      ["isbn", "title", "description"],
      ["9780141439518", "Pride, and Prejudice", 'She said "no".\r\nThen yes.'],
      ["9780142437247", "Moby-Dick", ""],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
});
