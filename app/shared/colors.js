/** Whether a value is a '#rrggbb' color (the format of every color setting). */
export function isHexColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}
