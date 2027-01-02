export const LIMIT = 8;

export function ranked(count: number, rankOf: (index: number) => number | undefined) {
  const found: [rank: number, index: number][] = [];
  for (let i = 0; i < count; i++) {
    const rank = rankOf(i);
    if (rank !== undefined) found.push([rank, i]);
  }
  return found
    .sort(([a], [b]) => a - b)
    .slice(0, LIMIT)
    .map(([, index]) => index);
}
