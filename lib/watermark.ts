/**
 * Client-side watermark utility for downloaded/exported custom T-shirt designs.
 * 
 * Draws the image onto a canvas scaled to a max width of 1000px on a solid white background,
 * then overlays a rotated (-30°), repeating "MPS GARMENTS" watermark pattern at ~22% opacity,
 * and returns the result as canvas.toDataURL("image/jpeg", 0.85).
 */
export async function watermark(dataUrl: string, maxW: number = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('watermark function must be executed in a browser environment'));
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width || maxW;
        const origH = img.naturalHeight || img.height || maxW;

        // Scale to max width (maxW = 1000 by default), preserving aspect ratio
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

        // 1. Solid White Background
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);

        // 2. Draw scaled garment image
        ctx.drawImage(img, 0, 0, width, height);

        // 3. Overlay rotated (-30°) repeating "MPS GARMENTS" watermark at ~22% opacity
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.rotate(-30 * (Math.PI / 180));

        // Watermark font and color (~22% opacity)
        const fontSize = Math.max(16, Math.round(width * 0.024));
        ctx.font = `bold ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const stepX = 220;
        const stepY = 85;
        // Diagonal distance to ensure complete canvas coverage across rotation
        const diag = Math.sqrt(width * width + height * height) * 1.2;

        for (let y = -diag; y <= diag; y += stepY) {
          // Stagger alternate rows for a clean repeating pattern
          const rowIdx = Math.round(y / stepY);
          const offsetX = rowIdx % 2 === 0 ? 0 : stepX / 2;
          for (let x = -diag; x <= diag; x += stepX) {
            ctx.fillText('MPS GARMENTS', x + offsetX, y);
          }
        }

        ctx.restore();

        // 4. Return as JPEG with 0.85 quality
        const watermarkedJpg = canvas.toDataURL('image/jpeg', 0.85);
        resolve(watermarkedJpg);
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = (err) => {
      reject(new Error(`Failed to load image for watermarking: ${err}`));
    };

    img.src = dataUrl;
  });
}

