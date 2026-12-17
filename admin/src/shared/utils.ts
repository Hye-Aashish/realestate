// AUTO-GENERATED: copied from backend/src/shared by admin/scripts/sync-shared.mjs.
// Do not edit here. Edit backend/src/shared instead.

/**
 * Normalizes Indian & international phone numbers to a canonical E.164-style form
 * so duplicate and cross-site customer checks catch "+91 98765 43210", "09876543210",
 * and "9876543210" as the exact same customer.
 */
export function normalizePhone(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  return `+${digits}`;
}

export function normalizeEmail(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase();
}

export function formatCurrencyINR(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
