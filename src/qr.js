/**
 * Generates a crisp, single-path monochrome QR code SVG using the vendored
 * MIT-licensed qrcode-generator library (zero external network calls).
 */
export function renderQrSvg(text, { margin = 4, dark = '#000000', light = '#ffffff', qrcodeFn } = {}) {
  const factory = qrcodeFn || globalThis.qrcode;
  if (typeof factory !== 'function') {
    throw new Error('QR generator library is not loaded');
  }

  // Ensure UTF-8 byte mode for arbitrary URLs and Unicode names.
  if (factory.stringToBytesFuncs && factory.stringToBytesFuncs['UTF-8']) {
    factory.stringToBytes = factory.stringToBytesFuncs['UTF-8'];
  }

  const qr = factory(0, 'M');
  qr.addData(String(text), 'Byte');
  qr.make();

  const count = qr.getModuleCount();
  const size = count + margin * 2;
  const parts = [];

  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        parts.push(`M${col + margin},${row + margin}h1v1h-1z`);
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="Gift QR Code">`,
    `<rect width="${size}" height="${size}" fill="${light}"/>`,
    `<path d="${parts.join('')}" fill="${dark}"/>`,
    `</svg>`,
  ].join('');
}
