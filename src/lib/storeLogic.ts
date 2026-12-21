export const GIFT_WRAP_FEE_INR = 100;

export function calculateOrderTotals(params: {
  subtotal: number;
  discountAmount: number;
  freeDeliveryThreshold: number;
  standardDeliveryCharge: number;
  giftWrapEnabled?: boolean;
}) {
  const safeSubtotal = Math.max(0, Math.round(params.subtotal));
  const safeDiscount = Math.max(0, Math.min(Math.round(params.discountAmount), safeSubtotal));
  const afterDiscount = safeSubtotal - safeDiscount;
  const deliveryCharge =
    params.freeDeliveryThreshold > 0 && afterDiscount >= params.freeDeliveryThreshold
      ? 0
      : Math.max(0, Math.round(params.standardDeliveryCharge));
  const giftWrapCharge = params.giftWrapEnabled ? GIFT_WRAP_FEE_INR : 0;
  return {
    subtotal: safeSubtotal,
    discountAmount: safeDiscount,
    afterDiscount,
    deliveryCharge,
    giftWrapCharge,
    totalAmount: afterDiscount + deliveryCharge + giftWrapCharge,
  };
}

export interface PincodeEstimate {
  serviceable: boolean;
  region: string;
  estimatedDays: string;
  estimatedDateRange: string;
}

export interface DeliveryEstimateSettings {
  storeState?: string;
  sameStateDeliveryDays?: string;
  otherStateDeliveryDays?: string;
}

const PIN_PREFIX_STATES: Record<string, string[]> = {
  gujarat: ['36', '37', '38', '39'],
  maharashtra: ['40', '41', '42', '43', '44'],
  delhi: ['11'],
  rajasthan: ['30', '31', '32', '33', '34'],
  karnataka: ['56', '57', '58', '59'],
  telangana: ['50'],
  tamilnadu: ['60', '61', '62', '63', '64'],
  westbengal: ['70', '71', '72', '73', '74'],
  uttarpradesh: ['20', '21', '22', '23', '24', '25', '26', '27', '28'],
};

function parseDayRange(rangeStr: string | undefined, fallbackMin: number, fallbackMax: number): [number, number] {
  if (!rangeStr) return [fallbackMin, fallbackMax];
  const nums = rangeStr.match(/\d+/g)?.map(Number).filter((n) => n >= 1 && n <= 30) ?? [];
  if (nums.length >= 2) {
    return [Math.min(nums[0], nums[1]), Math.max(nums[0], nums[1])];
  }
  if (nums.length === 1) return [nums[0], nums[0] + 2];
  return [fallbackMin, fallbackMax];
}

export function estimateDeliveryByPincode(
  rawPincode: string,
  now: Date = new Date(),
  settings?: DeliveryEstimateSettings,
): PincodeEstimate | null {
  const pin = rawPincode.replace(/\D/g, '');
  if (!/^\d{6}$/.test(pin) || pin.startsWith('0')) {
    return null;
  }

  const prefix2 = pin.slice(0, 2);
  const storeStateKey = (settings?.storeState || 'Gujarat').toLowerCase().replace(/[^a-z]/g, '');
  const matchedPrefixes = PIN_PREFIX_STATES[storeStateKey];
  const isSameState = matchedPrefixes ? matchedPrefixes.includes(prefix2) : false;

  const [sameMin, sameMax] = parseDayRange(settings?.sameStateDeliveryDays, 2, 4);
  const [otherMin, otherMax] = parseDayRange(settings?.otherStateDeliveryDays, 4, 7);

  const minDays = isSameState ? sameMin : otherMin;
  const maxDays = isSameState ? sameMax : otherMax;

  const formatDate = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  return {
    serviceable: true,
    region: isSameState
      ? `${settings?.storeState || 'Home state'} (local dispatch)`
      : 'Rest of India (standard courier)',
    estimatedDays: `${minDays}–${maxDays} business days`,
    estimatedDateRange: `${formatDate(minDays)} – ${formatDate(maxDays)}`,
  };
}

export function calculateInclusiveGst(totalAmount: number, gstRatePercent: number) {
  const rate = Math.max(0, gstRatePercent) / 100;
  const taxableValue = totalAmount / (1 + rate);
  const gstAmount = totalAmount - taxableValue;
  return {
    taxableValue: Number(taxableValue.toFixed(2)),
    gstAmount: Number(gstAmount.toFixed(2)),
    cgst: Number((gstAmount / 2).toFixed(2)),
    sgst: Number((gstAmount / 2).toFixed(2)),
  };
}

export function parseVariantMl(sizeLabel: string): number | null {
  const clean = String(sizeLabel || '').trim().toLowerCase();
  if (!clean) return null;
  const mlMatch = clean.match(/(\d+(?:\.\d+)?)\s*ml\b/);
  if (mlMatch) {
    const val = Number(mlMatch[1]);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  const tolaMatch = clean.match(/(\d+(?:\.\d+)?)\s*tola\b/);
  if (tolaMatch) {
    const val = Number(tolaMatch[1]);
    return Number.isFinite(val) && val > 0 ? val * 12 : null;
  }
  return null;
}

export interface VariantPriceLike {
  id: number;
  sizeLabel: string;
  price: number;
  stockQuantity: number;
}

export function getVariantPerMlInfo(variants: VariantPriceLike[]): {
  perMlById: Record<number, number | null>;
  bestValueVariantId: number | null;
} {
  const perMlById: Record<number, number | null> = {};
  const inStockWithMl: Array<{ id: number; perMl: number }> = [];

  for (const v of variants) {
    const ml = parseVariantMl(v.sizeLabel);
    if (ml && v.price > 0) {
      const exactPerMl = v.price / ml;
      perMlById[v.id] = Math.round(exactPerMl);
      if (v.stockQuantity > 0) {
        inStockWithMl.push({ id: v.id, perMl: exactPerMl });
      }
    } else {
      perMlById[v.id] = null;
    }
  }

  let bestValueVariantId: number | null = null;
  if (inStockWithMl.length >= 2) {
    let best = inStockWithMl[0];
    for (const candidate of inStockWithMl.slice(1)) {
      if (candidate.perMl < best.perMl) {
        best = candidate;
      }
    }
    const hasDifference = inStockWithMl.some((c) => Math.abs(c.perMl - best.perMl) > 0.01);
    if (hasDifference) {
      bestValueVariantId = best.id;
    }
  }

  return { perMlById, bestValueVariantId };
}

const PIN_PREFIX3_LOCATIONS: Record<string, { city: string; state: string }> = {
  '110': { city: 'New Delhi', state: 'Delhi' },
  '122': { city: 'Gurugram', state: 'Haryana' },
  '141': { city: 'Ludhiana', state: 'Punjab' },
  '143': { city: 'Amritsar', state: 'Punjab' },
  '160': { city: 'Chandigarh', state: 'Chandigarh' },
  '201': { city: 'Noida / Ghaziabad', state: 'Uttar Pradesh' },
  '208': { city: 'Kanpur', state: 'Uttar Pradesh' },
  '209': { city: 'Kannauj', state: 'Uttar Pradesh' },
  '211': { city: 'Prayagraj', state: 'Uttar Pradesh' },
  '221': { city: 'Varanasi', state: 'Uttar Pradesh' },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh' },
  '244': { city: 'Moradabad', state: 'Uttar Pradesh' },
  '248': { city: 'Dehradun', state: 'Uttarakhand' },
  '250': { city: 'Meerut', state: 'Uttar Pradesh' },
  '282': { city: 'Agra', state: 'Uttar Pradesh' },
  '302': { city: 'Jaipur', state: 'Rajasthan' },
  '305': { city: 'Ajmer', state: 'Rajasthan' },
  '313': { city: 'Udaipur', state: 'Rajasthan' },
  '324': { city: 'Kota', state: 'Rajasthan' },
  '342': { city: 'Jodhpur', state: 'Rajasthan' },
  '360': { city: 'Rajkot', state: 'Gujarat' },
  '361': { city: 'Jamnagar', state: 'Gujarat' },
  '362': { city: 'Junagadh', state: 'Gujarat' },
  '364': { city: 'Bhavnagar', state: 'Gujarat' },
  '370': { city: 'Bhuj / Kutch', state: 'Gujarat' },
  '380': { city: 'Ahmedabad', state: 'Gujarat' },
  '382': { city: 'Gandhinagar', state: 'Gujarat' },
  '384': { city: 'Mehsana', state: 'Gujarat' },
  '387': { city: 'Nadiad', state: 'Gujarat' },
  '388': { city: 'Anand', state: 'Gujarat' },
  '390': { city: 'Vadodara', state: 'Gujarat' },
  '392': { city: 'Bharuch', state: 'Gujarat' },
  '394': { city: 'Surat', state: 'Gujarat' },
  '395': { city: 'Surat', state: 'Gujarat' },
  '396': { city: 'Navsari / Valsad', state: 'Gujarat' },
  '400': { city: 'Mumbai', state: 'Maharashtra' },
  '401': { city: 'Palghar / Vasai', state: 'Maharashtra' },
  '403': { city: 'Panaji', state: 'Goa' },
  '410': { city: 'Navi Mumbai', state: 'Maharashtra' },
  '411': { city: 'Pune', state: 'Maharashtra' },
  '421': { city: 'Thane / Kalyan', state: 'Maharashtra' },
  '422': { city: 'Nashik', state: 'Maharashtra' },
  '431': { city: 'Chhatrapati Sambhajinagar', state: 'Maharashtra' },
  '440': { city: 'Nagpur', state: 'Maharashtra' },
  '452': { city: 'Indore', state: 'Madhya Pradesh' },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh' },
  '492': { city: 'Raipur', state: 'Chhattisgarh' },
  '500': { city: 'Hyderabad', state: 'Telangana' },
  '520': { city: 'Vijayawada', state: 'Andhra Pradesh' },
  '530': { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  '560': { city: 'Bengaluru', state: 'Karnataka' },
  '570': { city: 'Mysuru', state: 'Karnataka' },
  '575': { city: 'Mangaluru', state: 'Karnataka' },
  '600': { city: 'Chennai', state: 'Tamil Nadu' },
  '625': { city: 'Madurai', state: 'Tamil Nadu' },
  '641': { city: 'Coimbatore', state: 'Tamil Nadu' },
  '682': { city: 'Kochi', state: 'Kerala' },
  '695': { city: 'Thiruvananthapuram', state: 'Kerala' },
  '700': { city: 'Kolkata', state: 'West Bengal' },
  '751': { city: 'Bhubaneswar', state: 'Odisha' },
  '781': { city: 'Guwahati', state: 'Assam' },
  '800': { city: 'Patna', state: 'Bihar' },
  '834': { city: 'Ranchi', state: 'Jharkhand' },
};

const PIN_PREFIX2_STATES: Record<string, string> = {
  '11': 'Delhi',
  '12': 'Haryana',
  '13': 'Haryana',
  '14': 'Punjab',
  '15': 'Punjab',
  '16': 'Chandigarh',
  '17': 'Himachal Pradesh',
  '18': 'Jammu & Kashmir',
  '19': 'Jammu & Kashmir',
  '20': 'Uttar Pradesh',
  '21': 'Uttar Pradesh',
  '22': 'Uttar Pradesh',
  '23': 'Uttar Pradesh',
  '24': 'Uttar Pradesh',
  '25': 'Uttar Pradesh',
  '26': 'Uttar Pradesh',
  '27': 'Uttar Pradesh',
  '28': 'Uttar Pradesh',
  '30': 'Rajasthan',
  '31': 'Rajasthan',
  '32': 'Rajasthan',
  '33': 'Rajasthan',
  '34': 'Rajasthan',
  '36': 'Gujarat',
  '37': 'Gujarat',
  '38': 'Gujarat',
  '39': 'Gujarat',
  '40': 'Maharashtra',
  '41': 'Maharashtra',
  '42': 'Maharashtra',
  '43': 'Maharashtra',
  '44': 'Maharashtra',
  '45': 'Madhya Pradesh',
  '46': 'Madhya Pradesh',
  '47': 'Madhya Pradesh',
  '48': 'Madhya Pradesh',
  '49': 'Chhattisgarh',
  '50': 'Telangana',
  '51': 'Andhra Pradesh',
  '52': 'Andhra Pradesh',
  '53': 'Andhra Pradesh',
  '56': 'Karnataka',
  '57': 'Karnataka',
  '58': 'Karnataka',
  '59': 'Karnataka',
  '60': 'Tamil Nadu',
  '61': 'Tamil Nadu',
  '62': 'Tamil Nadu',
  '63': 'Tamil Nadu',
  '64': 'Tamil Nadu',
  '67': 'Kerala',
  '68': 'Kerala',
  '69': 'Kerala',
  '70': 'West Bengal',
  '71': 'West Bengal',
  '72': 'West Bengal',
  '73': 'West Bengal',
  '74': 'West Bengal',
  '75': 'Odisha',
  '76': 'Odisha',
  '77': 'Odisha',
  '78': 'Assam',
  '79': 'North East India',
  '80': 'Bihar',
  '81': 'Bihar',
  '82': 'Bihar',
  '83': 'Jharkhand',
  '84': 'Bihar',
  '85': 'Bihar',
};

export function lookupIndianPincodeLocation(
  rawPincode: string,
): { city: string; state: string } | null {
  const pin = String(rawPincode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(pin) || pin.startsWith('0')) {
    return null;
  }
  const exactCity = PIN_PREFIX3_LOCATIONS[pin.slice(0, 3)];
  if (exactCity) {
    return exactCity;
  }
  const state = PIN_PREFIX2_STATES[pin.slice(0, 2)];
  if (state) {
    return { city: '', state };
  }
  return null;
}

