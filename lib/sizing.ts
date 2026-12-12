export type SizeSystem = 'standard' | 'inch';

export const MIN_SIZE_QTY = 0;
export const MAX_SIZE_QTY = 100;

export const SIZE_SYSTEM_CONFIG: Record<
  SizeSystem,
  {
    key: SizeSystem;
    label: string;
    shortLabel: string;
    sizes: readonly string[];
  }
> = {
  standard: {
    key: 'standard',
    label: 'Standard Sizes (XS–XXXL)',
    shortLabel: 'Standard (XS–XXXL)',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
  },
  inch: {
    key: 'inch',
    label: 'Inch Sizes (32–40)',
    shortLabel: 'Inch (32–40)',
    sizes: ['32', '34', '36', '38', '40'],
  },
};

export interface StructuredSizeData {
  sizeSystem: SizeSystem;
  sizeSystemLabel: string;
  quantities: Record<string, number>;
  totalQuantity: number;
}

export function createEmptySizeMap(system: SizeSystem): Record<string, number> {
  const map: Record<string, number> = {};
  for (const s of SIZE_SYSTEM_CONFIG[system].sizes) {
    map[s] = 0;
  }
  return map;
}

export function clampSizeQuantity(value: unknown): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    return Math.max(MIN_SIZE_QTY, Math.min(MAX_SIZE_QTY, Math.floor(value)));
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return 0;
    return Math.max(MIN_SIZE_QTY, Math.min(MAX_SIZE_QTY, Math.floor(parsed)));
  }
  return 0;
}

export function calculateSizeTotal(
  system: SizeSystem,
  quantities: Record<string, number>
): number {
  return SIZE_SYSTEM_CONFIG[system].sizes.reduce(
    (sum, size) => sum + clampSizeQuantity(quantities[size]),
    0
  );
}

/**
 * Validates server-side size system & quantities (no negatives, max 100 per size).
 */
export function validateStructuredSizePayload(
  rawSystem: unknown,
  rawQuantities: unknown
): StructuredSizeData {
  if (rawSystem !== 'standard' && rawSystem !== 'inch') {
    throw new Error('Please choose either Standard Sizes (XS–XXXL) or Inch Sizes (32–40).');
  }

  const config = SIZE_SYSTEM_CONFIG[rawSystem];
  const inputMap =
    rawQuantities && typeof rawQuantities === 'object'
      ? (rawQuantities as Record<string, unknown>)
      : {};

  const quantities: Record<string, number> = {};
  let totalQuantity = 0;

  for (const size of config.sizes) {
    const rawVal = inputMap[size];
    if (rawVal === undefined || rawVal === null || rawVal === '') {
      quantities[size] = 0;
      continue;
    }

    const num = typeof rawVal === 'number' ? rawVal : Number(rawVal);
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      throw new Error(`Invalid quantity for size ${size}: must be a whole number.`);
    }
    if (num < MIN_SIZE_QTY) {
      throw new Error(`Quantity for size ${size} cannot be negative.`);
    }
    if (num > MAX_SIZE_QTY) {
      throw new Error(`Quantity for size ${size} cannot exceed ${MAX_SIZE_QTY}.`);
    }

    quantities[size] = num;
    totalQuantity += num;
  }

  return {
    sizeSystem: rawSystem,
    sizeSystemLabel: config.label,
    quantities,
    totalQuantity,
  };
}

export function formatStructuredSizesSummary(
  system: SizeSystem | string,
  quantities: Record<string, number> | null | undefined
): string {
  if ((system !== 'standard' && system !== 'inch') || !quantities) {
    return '';
  }
  const config = SIZE_SYSTEM_CONFIG[system];
  const parts = config.sizes
    .map((sz) => ({ sz, qty: Number(quantities[sz] || 0) }))
    .filter((entry) => entry.qty > 0)
    .map((entry) => `${entry.sz}: ${entry.qty}`);

  return parts.join(', ');
}
