/** Pomniejsza zdjęcie tabliczki przed wysłaniem. Odczyt i tak robi serwer. */
export function compressEquipmentPhoto(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    const fail = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Nie udało się przygotować zdjęcia."));
    };

    image.onload = () => {
      URL.revokeObjectURL(url);

      const maxEdge = 1600;
      const scale = Math.min(
        1,
        maxEdge / Math.max(image.width, image.height)
      );
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Nie udało się przygotować zdjęcia."));
        return;
      }

      context.drawImage(image, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Nie udało się przygotować zdjęcia."));
            return;
          }
          resolve(blob);
        },
        "image/jpeg",
        0.82
      );
    };

    image.onerror = fail;
    image.src = url;
  });
}
