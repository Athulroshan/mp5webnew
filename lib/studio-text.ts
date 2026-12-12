export interface SvgTextLineLayout {
  index: number;
  rawLine: string;
  displayText: string;
  y: number;
}

export interface SvgTextRenderOptions {
  x: number;
  y: number;
  size?: number;
  font?: string;
  color?: string;
  bold?: boolean;
  rotate?: number;
  text?: string;
}

const DEFAULT_FONT_SIZE = 20;
const MULTILINE_LINE_HEIGHT_RATIO = 1.2;

export function normalizeMultilineText(value?: string): string {
  return (value ?? '').replace(/\r\n?/g, '\n');
}

export function formatSingleLineLabel(value?: string, fallback = 'Text'): string {
  const normalized = normalizeMultilineText(value).trim();
  if (!normalized) return fallback;
  return normalized.replace(/\n+/g, ' / ');
}

export function getSvgTextLineLayout(
  value: string | undefined,
  centerY: number,
  fontSize = DEFAULT_FONT_SIZE,
  lineHeightRatio = MULTILINE_LINE_HEIGHT_RATIO
): SvgTextLineLayout[] {
  const normalized = normalizeMultilineText(value);
  const lines = normalized.split('\n');
  const safeSize = Number.isFinite(fontSize) && fontSize > 0 ? fontSize : DEFAULT_FONT_SIZE;
  const lineHeight = safeSize * lineHeightRatio;
  const mid = (lines.length - 1) / 2;

  return lines.map((line, index) => ({
    index,
    rawLine: line,
    displayText: line.length > 0 ? line : '\u00A0',
    y: centerY + (index - mid) * lineHeight,
  }));
}

export function escapeSvgXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getRotationTransform(
  rotate: number | undefined,
  cx: number,
  cy: number
): string | undefined {
  if (!rotate || !Number.isFinite(rotate) || rotate === 0) return undefined;
  return `rotate(${rotate} ${cx} ${cy})`;
}

/**
 * Serializes a single or multiline text item into an SVG <text> element with <tspan> lines.
 */
export function buildSvgTextMarkup(opts: SvgTextRenderOptions): string {
  const safeSize = opts.size && opts.size > 0 ? opts.size : DEFAULT_FONT_SIZE;
  const fw = opts.bold ? '700' : '400';
  const font = escapeSvgXml(opts.font || 'Arial');
  const color = escapeSvgXml(opts.color || '#111111');
  const transform = getRotationTransform(opts.rotate, opts.x, opts.y);
  const transformAttr = transform ? ` transform="${transform}"` : '';

  const tspans = getSvgTextLineLayout(opts.text, opts.y, safeSize)
    .map(
      (line) =>
        `<tspan x="${opts.x}" y="${line.y}" dominant-baseline="central">${escapeSvgXml(
          line.displayText
        )}</tspan>`
    )
    .join('');

  return `<text x="${opts.x}" y="${opts.y}" font-size="${safeSize}" font-family="${font}" font-weight="${fw}" fill="${color}" text-anchor="middle" dominant-baseline="central"${transformAttr}>${tspans}</text>`;
}
