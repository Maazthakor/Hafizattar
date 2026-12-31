// UPI handle (VPA) format: a name, then @, then a bank or payment app, for example shop@okicici
// or 9876543210@ybl. The owner's UPI ID is shown to customers at checkout, so a typo would send
// payments to the wrong place. Settings are refused when the ID does not have this shape.
const UPI_ID_PATTERN = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_ID_PATTERN.test(value.trim());
}
