/** The best quality that is short enough for the database, or nothing. */
export function jpegWithin(canvas: HTMLCanvasElement, maxLength: number) {
  for (const quality of [0.88, 0.75, 0.5, 0.3]) {
    const picture = canvas.toDataURL("image/jpeg", quality);
    if (picture.length <= maxLength) return picture;
  }
  return undefined;
}
