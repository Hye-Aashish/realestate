import { normalizeEmail, normalizePhone } from '@realestate/shared';

describe('CRM Deduplication & Normalization', () => {
  it('normalizes 10-digit, 0-prefixed, and +91 Indian phone formats identically', () => {
    expect(normalizePhone('9825011223')).toBe('+919825011223');
    expect(normalizePhone('09825011223')).toBe('+919825011223');
    expect(normalizePhone('+91 98250-11223')).toBe('+919825011223');
    expect(normalizePhone('919825011223')).toBe('+919825011223');
  });

  it('normalizes email addresses to trimmed lowercase', () => {
    expect(normalizeEmail('  Rajesh.Patel@Example.COM ')).toBe('rajesh.patel@example.com');
    expect(normalizeEmail(null)).toBe('');
  });
});
