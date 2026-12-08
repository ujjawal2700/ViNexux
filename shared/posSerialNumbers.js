export const parsePosSerialNumbers = text => String(text || '').split(/[,\r\n]+/).map(value => value.trim()).filter(Boolean);
export function appendScannedSerial(text, code, quantity) {
  const serials = parsePosSerialNumbers(text);
  if (serials.includes(code)) return { error: 'This serial number is already entered for this product.' };
  if (serials.length >= quantity) return { error: 'Increase the product quantity before scanning another unit serial.' };
  const previous = String(text || '').trimEnd().replace(/,+$/, '');
  return { text: `${previous}${previous ? '\n' : ''}${code}\n` };
}
