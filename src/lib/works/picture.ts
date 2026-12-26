/** A site photo made small enough for a phone connection. Drawing it again also
 *  removes the place and phone data hidden in camera files. */
export async function sitePhoto(file: File, longest = 2000): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error(`${file.name} is not a picture this browser can open. Use JPG, PNG or WebP.`);
  });
  try {
    const f = Math.min(1, longest / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * f);
    c.height = Math.round(img.height * f);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error(`${file.name} could not be read.`))), "image/jpeg", 0.85));
  } finally {
    img.close();
  }
}
