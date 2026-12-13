/**
 * Convert rupees (number) to integer paise safely.
 */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Convert integer paise to rupees.
 */
export function fromPaise(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

/**
 * Format integer paise as INR currency string.
 */
export function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100);
}
