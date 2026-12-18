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

/**
 * Calculates pre-tax subtotal, GST amount, and final total price for a unit
 * based on whether GST is EXCLUDED (added on top) or INCLUDED (already in base price).
 */
export function calculateUnitPricing(params: {
  basePrice?: number | null;
  floorRiseAmount?: number | null;
  plcAmount?: number | null;
  gstPercent?: number | null;
  taxMode?: string | null;
}) {
  const basePrice = Number(params.basePrice || 0);
  const floorRiseAmount = Number(params.floorRiseAmount || 0);
  const plcAmount = Number(params.plcAmount || 0);
  const gstPercent = Math.max(0, Number(params.gstPercent ?? 5));
  const taxMode = params.taxMode === 'INCLUDED' ? 'INCLUDED' : 'EXCLUDED';
  const subtotal = basePrice + floorRiseAmount + plcAmount;

  if (taxMode === 'INCLUDED') {
    const gstAmount =
      gstPercent > 0 ? Math.round(subtotal - subtotal / (1 + gstPercent / 100)) : 0;
    return {
      subtotal,
      gstPercent,
      taxMode,
      gstAmount,
      totalPrice: Math.round(subtotal),
    };
  }

  const gstAmount = Math.round(subtotal * (gstPercent / 100));
  return {
    subtotal,
    gstPercent,
    taxMode,
    gstAmount,
    totalPrice: Math.round(subtotal + gstAmount),
  };
}

/**
 * Computes weighted overall completion % (0-100) from construction milestones/stages.
 */
export function computeConstructionWeightedProgress(
  milestones: Array<{ weightPercent?: number; completionPercent?: number }>,
): number {
  if (!milestones || milestones.length === 0) return 0;
  let totalWeight = 0;
  let weightedSum = 0;
  for (const m of milestones) {
    const w = Math.max(0, Number(m.weightPercent ?? 0)) || 1;
    const c = Math.min(100, Math.max(0, Number(m.completionPercent ?? 0)));
    totalWeight += w;
    weightedSum += w * c;
  }
  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
}
