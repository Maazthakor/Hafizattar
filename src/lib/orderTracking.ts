// Helpers for the public order-tracking lookup. They are pure, so they can be tested without a database.

/** The order fields the tracking lookup reads. */
export interface TrackableOrder {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  city: string;
  state: string;
  pincode: string;
  subtotal: number;
  deliveryCharge: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  courierName: string;
  trackingNumber: string;
  createdAt: Date;
  updatedAt: Date;
}

/** The order item fields the tracking lookup reads. */
export interface TrackableItem {
  id: number;
  productName: string;
  sizeLabel: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/** The last 10 digits of a phone number, or '' when it has fewer than 10 digits. */
export function trackingPhoneKey(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}

/** True only when both numbers have at least 10 digits and their last 10 digits are the same. */
export function phoneMatchesOrder(storedPhone: string, givenPhone: string): boolean {
  const stored = trackingPhoneKey(storedPhone);
  return stored !== '' && stored === trackingPhoneKey(givenPhone);
}

/** Shows only the last four digits of a phone number. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 4 ? `••••••${digits.slice(-4)}` : '••••';
}

/**
 * A courier name or tracking number typed by the shopkeeper: plain text on one line, length-capped.
 * Control characters become spaces, so the value cannot break the layout.
 */
export function cleanShippingField(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
    .trim();
}

/**
 * The only order fields the tracking page receives. Internal notes (written by the shopkeeper
 * or the expiry job), the street address, the UPI reference and the coupon code are left out.
 */
export function toPublicTrackedOrder(order: TrackableOrder, items: TrackableItem[]) {
  return {
    orderCode: order.orderCode,
    customerName: order.customerName,
    customerPhone: maskPhone(order.customerPhone),
    // City, state and pincode only. The street address is not shown on the tracking page.
    deliveryAddress: `${order.city}, ${order.state} - ${order.pincode}`,
    subtotal: order.subtotal,
    deliveryCharge: order.deliveryCharge,
    discountAmount: order.discountAmount,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    courierName: order.courierName,
    trackingNumber: order.trackingNumber,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: items.map((item) => ({
      id: item.id,
      productName: item.productName,
      sizeLabel: item.sizeLabel,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
  };
}
