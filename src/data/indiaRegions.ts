export interface IndiaRegion {
  name: string;
  type: 'State' | 'Union Territory';
  code: string;
}

// Official list of all 28 Indian States and 8 Union Territories (36 total)
export const INDIA_REGIONS: readonly IndiaRegion[] = [
  // 28 States
  { name: 'Andhra Pradesh', type: 'State', code: 'AP' },
  { name: 'Arunachal Pradesh', type: 'State', code: 'AR' },
  { name: 'Assam', type: 'State', code: 'AS' },
  { name: 'Bihar', type: 'State', code: 'BR' },
  { name: 'Chhattisgarh', type: 'State', code: 'CG' },
  { name: 'Goa', type: 'State', code: 'GA' },
  { name: 'Gujarat', type: 'State', code: 'GJ' },
  { name: 'Haryana', type: 'State', code: 'HR' },
  { name: 'Himachal Pradesh', type: 'State', code: 'HP' },
  { name: 'Jharkhand', type: 'State', code: 'JH' },
  { name: 'Karnataka', type: 'State', code: 'KA' },
  { name: 'Kerala', type: 'State', code: 'KL' },
  { name: 'Madhya Pradesh', type: 'State', code: 'MP' },
  { name: 'Maharashtra', type: 'State', code: 'MH' },
  { name: 'Manipur', type: 'State', code: 'MN' },
  { name: 'Meghalaya', type: 'State', code: 'ML' },
  { name: 'Mizoram', type: 'State', code: 'MZ' },
  { name: 'Nagaland', type: 'State', code: 'NL' },
  { name: 'Odisha', type: 'State', code: 'OD' },
  { name: 'Punjab', type: 'State', code: 'PB' },
  { name: 'Rajasthan', type: 'State', code: 'RJ' },
  { name: 'Sikkim', type: 'State', code: 'SK' },
  { name: 'Tamil Nadu', type: 'State', code: 'TN' },
  { name: 'Telangana', type: 'State', code: 'TS' },
  { name: 'Tripura', type: 'State', code: 'TR' },
  { name: 'Uttar Pradesh', type: 'State', code: 'UP' },
  { name: 'Uttarakhand', type: 'State', code: 'UK' },
  { name: 'West Bengal', type: 'State', code: 'WB' },

  // 8 Union Territories
  { name: 'Andaman and Nicobar Islands', type: 'Union Territory', code: 'AN' },
  { name: 'Chandigarh', type: 'Union Territory', code: 'CH' },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', type: 'Union Territory', code: 'DN' },
  { name: 'Delhi', type: 'Union Territory', code: 'DL' },
  { name: 'Jammu and Kashmir', type: 'Union Territory', code: 'JK' },
  { name: 'Ladakh', type: 'Union Territory', code: 'LA' },
  { name: 'Lakshadweep', type: 'Union Territory', code: 'LD' },
  { name: 'Puducherry', type: 'Union Territory', code: 'PY' },
] as const;

export const VALID_INDIA_REGION_NAMES = new Set<string>(INDIA_REGIONS.map((r) => r.name));

/** Normalizes pasted Indian mobile input (+91 / leading 0) and keeps max 10 digits */
export function normalizeIndianPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length > 10 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

/** Valid Indian mobile number: exact 10 digits starting with 6, 7, 8, or 9 */
export function isValidIndianPhone(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

/** Keeps digits only, max 6 characters */
export function normalizeIndianPincode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

/** Valid Indian postal code (PIN): exact 6 digits, first digit 1–9 */
export function isValidIndianPincode(digits: string): boolean {
  return /^[1-9]\d{5}$/.test(digits);
}
