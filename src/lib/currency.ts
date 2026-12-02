const audFormatter = new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: 'AUD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const audCompactFormatter = new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: 'AUD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatAUD(amount: number): string {
  return audFormatter.format(Number.isFinite(amount) ? amount : 0);
}

export function formatAUDCompact(amount: number): string {
  return audCompactFormatter.format(Number.isFinite(amount) ? amount : 0);
}
