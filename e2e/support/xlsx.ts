import { inflateRawSync } from "node:zlib";

/**
 * Reads the first sheet of an .xlsx the API built, without a dependency: the
 * zip's central directory gives each entry, entries are deflated (or stored),
 * and the API writes numbers as <v> and text as inline strings (jobs/xlsx-export.ts).
 */
export function readFirstSheet(file: Buffer): Array<Array<string | number>> {
  const entries = unzip(file);
  const sheetName = Object.keys(entries).find((name) => /^xl\/worksheets\/sheet1\.xml$/.test(name));
  if (!sheetName) throw new Error(`No sheet1 in the workbook: ${Object.keys(entries).join(", ")}`);
  const shared = entries["xl/sharedStrings.xml"]
    ? [...entries["xl/sharedStrings.xml"].matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => text(m[1]))
    : [];
  return [...entries[sheetName].matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
    const cells: Array<string | number> = [];
    for (const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cell[1];
      const body = cell[2] ?? "";
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1] ?? "";
      const column = [...ref].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      const type = /t="([^"]+)"/.exec(attrs)?.[1];
      const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      cells[column] = type === "inlineStr" ? text(body) : type === "s" ? shared[Number(value)] : type === "str" ? unescape(value ?? "") : value === undefined ? "" : Number(value);
    }
    return Array.from(cells, (value) => value ?? "");
  });
}

function text(xml: string): string {
  return [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescape(m[1])).join("");
}

function unescape(value: string): string {
  return value.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function unzip(file: Buffer): Record<string, string> {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error("Not a zip file");
  const count = file.readUInt16LE(end + 10);
  let offset = file.readUInt32LE(end + 16);
  const out: Record<string, string> = {};
  for (let index = 0; index < count; index++) {
    const method = file.readUInt16LE(offset + 10);
    const compressed = file.readUInt32LE(offset + 20);
    const nameLength = file.readUInt16LE(offset + 28);
    const extraLength = file.readUInt16LE(offset + 30);
    const commentLength = file.readUInt16LE(offset + 32);
    const local = file.readUInt32LE(offset + 42);
    const name = file.toString("utf8", offset + 46, offset + 46 + nameLength);
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
    const data = file.subarray(start, start + compressed);
    out[name] = (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return out;
}
