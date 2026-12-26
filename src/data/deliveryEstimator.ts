export const ORIGIN_PINCODE = '811101';
export const DELIVERY_PIN_STORAGE_KEY = 'gc_delivery_pin';

export interface DeliveryEstimate {
  pincode: string;
  locationLabel: string;
  city?: string;
  state?: string;
  zoneLabel: string;
  minDays: number;
  maxDays: number;
  minDateText: string;
  maxDateText: string;
  dispatchWindowText: string;
}

const METRO_PREFIXES_3 = new Set([
  '400', // Mumbai
  '401', // Thane / Mumbai Suburban
  '410', // Navi Mumbai / Raigad
  '411', // Pune
  '560', // Bengaluru
  '500', // Hyderabad
  '600', // Chennai
  '380', // Ahmedabad
  '302', // Jaipur
  '160', // Chandigarh
  '395', // Surat
  '452', // Indore
  '462', // Bhopal
  '440', // Nagpur
  '226', // Lucknow
  '208', // Kanpur
  '301', // Alwar NCR
  '122', // Gurugram
  '201', // Noida / Ghaziabad
]);

/** Adds calendar days while skipping Sundays for dispatch/courier transit realism */
function addCourierDays(baseDate: Date, daysToAdd: number): Date {
  const d = new Date(baseDate.getTime());
  let remaining = daysToAdd;
  while (remaining > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) {
      remaining -= 1;
    }
  }
  return d;
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function getZoneAndDays(pin: string): {
  minDays: number;
  maxDays: number;
  zoneLabel: string;
  fallbackRegion: string;
} {
  const p2 = pin.slice(0, 2);
  const p3 = pin.slice(0, 3);

  // Origin district / local Bihar (811xxx)
  if (p3 === '811') {
    return {
      minDays: 2,
      maxDays: 4,
      zoneLabel: 'Local Bihar Express',
      fallbackRegion: 'Bihar',
    };
  }

  // Bihar & Jharkhand (80–85)
  if (p2 >= '80' && p2 <= '85') {
    return {
      minDays: 3,
      maxDays: 5,
      zoneLabel: 'Regional Delivery (Bihar / Jharkhand)',
      fallbackRegion: p2 === '83' || p2 === '82' ? 'Jharkhand' : 'Bihar',
    };
  }

  // West Bengal & Kolkata (70–74, excluding Andaman 744)
  if (p3 === '744') {
    return {
      minDays: 8,
      maxDays: 11,
      zoneLabel: 'Island / Extended Zone',
      fallbackRegion: 'Andaman and Nicobar Islands',
    };
  }
  if (p2 >= '70' && p2 <= '74') {
    return {
      minDays: 3,
      maxDays: 5,
      zoneLabel: 'East Zone Delivery',
      fallbackRegion: 'West Bengal',
    };
  }

  // North-East states & Sikkim (737, 78, 79)
  if (p3 === '737' || p2 === '78' || p2 === '79') {
    return {
      minDays: 7,
      maxDays: 10,
      zoneLabel: 'North-East Express',
      fallbackRegion: 'North-East India',
    };
  }

  // J&K / Ladakh / Himachal / Hills (17–19)
  if (p2 === '17' || p2 === '18' || p2 === '19') {
    return {
      minDays: 7,
      maxDays: 10,
      zoneLabel: 'Hill / Extended Zone',
      fallbackRegion: 'North India Hills',
    };
  }

  // Delhi NCR (11, 122, 201) & UP (20–28)
  if (p2 === '11' || p3 === '122' || p3 === '201') {
    return {
      minDays: 4,
      maxDays: 6,
      zoneLabel: 'Delhi NCR Express',
      fallbackRegion: 'Delhi NCR',
    };
  }
  if (p2 >= '20' && p2 <= '28') {
    return {
      minDays: 4,
      maxDays: 6,
      zoneLabel: 'North Zone Delivery',
      fallbackRegion: 'Uttar Pradesh / Uttarakhand',
    };
  }

  // Odisha (75–77)
  if (p2 >= '75' && p2 <= '77') {
    return {
      minDays: 4,
      maxDays: 6,
      zoneLabel: 'East Zone Delivery',
      fallbackRegion: 'Odisha',
    };
  }

  // Major Indian Metro Hubs (Mumbai, Pune, Bengaluru, Hyderabad, Chennai, etc.)
  if (METRO_PREFIXES_3.has(p3)) {
    return {
      minDays: 5,
      maxDays: 7,
      zoneLabel: 'Metro Air / Surface Express',
      fallbackRegion: 'India',
    };
  }

  // Lakshadweep (68255x)
  if (pin.startsWith('6825')) {
    return {
      minDays: 8,
      maxDays: 11,
      zoneLabel: 'Island / Extended Zone',
      fallbackRegion: 'Lakshadweep',
    };
  }

  // Rest of India
  return {
    minDays: 6,
    maxDays: 8,
    zoneLabel: 'Pan-India Delhivery Shipping',
    fallbackRegion: 'India',
  };
}

export function buildDeliveryEstimate(
  pin: string,
  city?: string,
  state?: string,
): DeliveryEstimate {
  const zone = getZoneAndDays(pin);
  const now = new Date();
  const minDate = addCourierDays(now, zone.minDays);
  const maxDate = addCourierDays(now, zone.maxDays);
  const locationLabel =
    city && state ? `${city}, ${state}` : state || city || zone.fallbackRegion;

  return {
    pincode: pin,
    locationLabel,
    city,
    state,
    zoneLabel: zone.zoneLabel,
    minDays: zone.minDays,
    maxDays: zone.maxDays,
    minDateText: formatShortDate(minDate),
    maxDateText: formatShortDate(maxDate),
    dispatchWindowText: `Dispatched from ${ORIGIN_PINCODE} in 1–2 days via Delhivery`,
  };
}

export interface SavedDeliveryLocation {
  pincode: string;
  city?: string;
  state?: string;
}

export function readSavedDeliveryLocation(): SavedDeliveryLocation | null {
  try {
    const raw = localStorage.getItem(DELIVERY_PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedDeliveryLocation;
    if (parsed && typeof parsed.pincode === 'string' && /^[1-9]\d{5}$/.test(parsed.pincode)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDeliveryLocation(loc: SavedDeliveryLocation) {
  try {
    localStorage.setItem(DELIVERY_PIN_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Looks up official Indian city/state using India Post public API (3s timeout)
 * and always returns a valid Delhivery One transit estimate even if offline.
 */
export async function checkPincodeDelivery(pin: string): Promise<DeliveryEstimate> {
  let city: string | undefined;
  let state: string | undefined;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3200);
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as Array<{
        Status?: string;
        PostOffice?: Array<{ District?: string; Block?: string; State?: string }>;
      }>;
      const first = data?.[0];
      if (first?.Status === 'Success' && first.PostOffice?.length) {
        const po = first.PostOffice[0];
        city = po.District || po.Block || undefined;
        state = po.State || undefined;
      }
    }
  } catch {
    // Graceful zone-based fallback if API is unreachable
  } finally {
    window.clearTimeout(timer);
  }

  saveDeliveryLocation({ pincode: pin, city, state });
  return buildDeliveryEstimate(pin, city, state);
}
