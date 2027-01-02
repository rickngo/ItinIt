const cell = /("(?:[^"]|"")*"|[^",\r\n]*)(,|\r\n|\n|\r|$)/y;

export function readCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  cell.lastIndex = 0;
  for (let found = cell.exec(text); found; found = cell.exec(text)) {
    const [, value = "", after] = found;
    rows.at(-1)?.push(value.startsWith('"') ? value.slice(1, -1).replaceAll('""', '"') : value);
    if (after === "") break;
    if (after !== ",") rows.push([]);
  }
  return rows.filter((row) => row.some(Boolean));
}
