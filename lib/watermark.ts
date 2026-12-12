/**
 * Client-side pixel-level watermark & export utilities for MPSS Custom Studio.
 *
 * - `watermark(dataUrl, maxW)`: Draws the design onto a canvas on a white background,
 *   embeds a repeating rotated (-30°) uppercase "MPSS" diagonal watermark directly into
 *   the image pixels across both the garment and surrounding preview area, and exports JPEG.
 *   Because the watermark is baked into pixels, hiding CSS elements cannot remove it.
 * - `cleanExport(dataUrl, maxW)`: Exports a clean, unwatermarked high-resolution JPEG
 *   used for authorised enquiry submissions and clean downloads.
 */

export const WATERMARK_TEXT = 'MPSS';

async function processCanvasImage(
  dataUrl: string,
  options: { maxW: number; applyWatermark: boolean; quality: number }
): Promise<string> {
  const { maxW, applyWatermark, quality } = options;

  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('Image export must run in a browser environment'));
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width || maxW;
        const origH = img.naturalHeight || img.height || maxW;

        const width = origW > maxW ? maxW : origW;
        const scale = width / origW;
        const height = Math.round(origH * scale);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Failed to acquire 2D canvas context'));
        }

        // Solid background so transparency or edge margins always match cleanly
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);

        // Preserve original custom T-shirt, logo, artwork, and garment colours
        ctx.drawImage(img, 0, 0, width, height);

        if (applyWatermark) {
          // Bake repeated diagonal "MPSS" pattern across the full canvas (shirt + surrounding area)
          ctx.save();
          ctx.translate(width / 2, height / 2);
          ctx.rotate(-30 * (Math.PI / 180));

          const fontSize = Math.max(20, Math.round(width * 0.028));
          ctx.font = `900 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const stepX = Math.max(150, Math.round(width * 0.16));
          const stepY = Math.max(85, Math.round(height * 0.09));
          const diag = Math.sqrt(width * width + height * height) * 1.25;

          for (let y = -diag; y <= diag; y += stepY) {
            const rowIdx = Math.round(y / stepY);
            const offsetX = rowIdx % 2 === 0 ? 0 : stepX / 2;
            for (let x = -diag; x <= diag; x += stepX) {
              const px = x + offsetX;
              // Light bevel shadow + semi-transparent dark text keeps "MPSS" visible on both dark shirts & cream/white borders
              ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
              ctx.fillText(WATERMARK_TEXT, px + 1.5, y + 1.5);
              ctx.fillStyle = 'rgba(31, 31, 31, 0.23)';
              ctx.fillText(WATERMARK_TEXT, px, y);
            }
          }

          ctx.restore();
        }

        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = (err) => {
      reject(new Error(`Failed to process image export: ${err}`));
    };

    img.src = dataUrl;
  });
}

export async function watermark(dataUrl: string, maxW: number = 1000): Promise<string> {
  return processCanvasImage(dataUrl, { maxW, applyWatermark: true, quality: 0.85 });
}

export async function cleanExport(dataUrl: string, maxW: number = 1200): Promise<string> {
  return processCanvasImage(dataUrl, { maxW, applyWatermark: false, quality: 0.92 });
}
