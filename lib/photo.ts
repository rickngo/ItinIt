/** Sharp at the largest size a photo is shown, on a screen with twice the pixels. */
const size = 192;
/** The database refuses a longer one. */
const limit = 60_000;

/** The middle square of a picture, small enough to keep with the account. */
export async function squarePhoto(file: Blob): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That picture couldn’t be opened. Try a JPEG or PNG.");
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  // A JPEG has no transparency, and would show it as black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, size, size);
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
    size,
    size,
  );
  picture.close();
  for (const quality of [0.88, 0.75, 0.5]) {
    const photo = canvas.toDataURL("image/jpeg", quality);
    if (photo.length <= limit) return photo;
  }
  throw new Error("That picture couldn’t be used. Try another one.");
}
