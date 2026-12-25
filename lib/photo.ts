const photoPixels = 192;
/** The database refuses a longer one. */
const maxLength = 60_000;

export async function squarePhoto(file: Blob): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That picture couldn’t be opened. Try a JPEG or PNG.");
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = photoPixels;
  const context = canvas.getContext("2d")!;
  // A JPEG has no transparency, and would show it as black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, photoPixels, photoPixels);
  context.imageSmoothingQuality = "high";
  const side = Math.min(picture.width, picture.height);
  context.drawImage(
    picture,
    (picture.width - side) / 2,
    (picture.height - side) / 2,
    side,
    side,
    0,
    0,
    photoPixels,
    photoPixels,
  );
  picture.close();
  for (const quality of [0.88, 0.75, 0.5]) {
    const photo = canvas.toDataURL("image/jpeg", quality);
    if (photo.length <= maxLength) return photo;
  }
  throw new Error("That picture couldn’t be used. Try another one.");
}
