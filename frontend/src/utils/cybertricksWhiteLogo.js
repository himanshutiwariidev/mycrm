import cybertrickLogo from "../assets/cybertrick.png";

let cachedPromise = null;

export function getWhiteCybertricksLogoUrl() {
  if (cachedPromise) return cachedPromise;
  cachedPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const splitX = Math.floor(canvas.width * 0.305);
        const imgData = ctx.getImageData(splitX, 0, canvas.width - splitX, canvas.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 0) {
            d[i] = 255;
            d[i + 1] = 255;
            d[i + 2] = 255;
          }
        }
        ctx.putImageData(imgData, splitX, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(cybertrickLogo);
      }
    };
    img.onerror = () => resolve(cybertrickLogo);
    img.src = cybertrickLogo;
  });
  return cachedPromise;
}
