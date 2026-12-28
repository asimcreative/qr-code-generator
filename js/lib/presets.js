// Builders for common QR payloads. Each returns { payload, errors, warnings }
// and never throws, so the page can show problems next to the fields.

import { validateIban, formatIban } from './iban.js';

const clean = (v) => String(v ?? '').trim();

function result(payload, errors = [], warnings = []) {
  return { payload: errors.length ? '' : payload, errors, warnings };
}

/** Plain text, unchanged. */
export function textPayload({ text = '' } = {}) {
  const value = String(text ?? '');
  return result(value, value ? [] : ['Enter some text.']);
}

// "example.com:8080/path" and "localhost:3000" are a host and a port, not a scheme.
const HOST_PORT_RE = /^(?:localhost|[a-z0-9-]+(?:\.[a-z0-9-]+)+):\d{1,5}(?:[/?#]|$)/i;

/** Website address; adds https:// when the scheme is missing. */
export function urlPayload({ url = '' } = {}) {
  let value = clean(url);
  if (!value) return result('', ['Enter a web address.']);
  const warnings = [];
  if (HOST_PORT_RE.test(value) || !/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    value = `https://${value}`;
  } else if (/^http:/i.test(value)) {
    warnings.push('This link uses http://. Many phones warn before opening it; use https:// if the site supports it.');
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return result('', ['That does not look like a valid web address.']);
  }
  if (/^https?:$/.test(parsed.protocol) && !parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
    warnings.push('The address has no domain ending such as .com or .pk.');
  }
  return result(value, [], warnings);
}

/** Escape the characters that have meaning in the WIFI: format. */
export function escapeWifi(value) {
  return String(value).replace(/([\\;,:"])/g, '\\$1');
}

/**
 * WiFi network: WIFI:T:WPA;S:name;P:password;H:true;;
 * A value made only of hex digits is quoted so readers do not decode it as hex.
 */
export function wifiPayload({ ssid = '', password = '', security = 'WPA', hidden = false } = {}) {
  const name = String(ssid ?? '');
  const pass = String(password ?? '');
  const errors = [];
  const warnings = [];
  const type = String(security).toUpperCase();
  if (!name) errors.push('Enter the network name (SSID).');
  if (!['WPA', 'WEP', 'NOPASS'].includes(type)) errors.push('Security must be WPA, WEP or none.');
  if (type !== 'NOPASS' && !pass) errors.push('Enter the WiFi password, or choose "None" for an open network.');
  if (type === 'WPA' && pass && (pass.length < 8 || pass.length > 63)) {
    warnings.push('WPA passwords are usually 8 to 63 characters. Check it matches the router.');
  }
  if (type === 'WEP' && pass && ![5, 13, 10, 26].includes(pass.length)) {
    warnings.push('WEP keys are 5 or 13 characters, or 10 or 26 hex digits.');
  }
  if (type === 'WEP') warnings.push('WEP is easy to break. Switch the router to WPA2 or WPA3 if you can.');
  const quoteIfHex = (v) => (/^[0-9A-Fa-f]+$/.test(v) && v.length % 2 === 0 ? `"${v}"` : escapeWifi(v));
  let payload = `WIFI:T:${type === 'NOPASS' ? 'nopass' : type};S:${quoteIfHex(name)};`;
  if (type !== 'NOPASS') payload += `P:${quoteIfHex(pass)};`;
  if (hidden) payload += 'H:true;';
  payload += ';';
  return result(payload, errors, warnings);
}

/**
 * Turn a phone number into international digits. Pakistani numbers written
 * locally (0300 0000000) become 92300... when the default country is 92.
 */
export function normalisePhone(value, defaultCountry = '92') {
  const raw = clean(value);
  if (!raw) return { digits: '', error: 'Enter a phone number.' };
  if (/[^0-9+\s().-]/.test(raw)) return { digits: '', error: 'Use digits only, with an optional + at the start.' };
  // "+44 (0)20 ..." marks the trunk 0 that is dropped when dialling from abroad.
  let digits = raw.replace(/\(0\)/g, '').replace(/[\s().-]/g, '');
  if (digits.indexOf('+') > 0) return { digits: '', error: 'The + sign can only be at the start.' };
  if (digits.startsWith('+')) digits = digits.slice(1);
  else if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0') && defaultCountry) digits = defaultCountry + digits.slice(1);
  let warning;
  // "+92 0300 ..." is a common mistake; no Pakistani number starts with 0 after 92.
  if (digits.startsWith('920')) {
    digits = `92${digits.slice(3)}`;
    warning = 'Removed the 0 after +92: numbers written with the country code leave out the leading 0.';
  }
  if (!/^[0-9]{8,15}$/.test(digits)) {
    return { digits: '', error: 'International numbers have 8 to 15 digits including the country code.' };
  }
  if (digits.startsWith('92') && digits.length !== 12 && digits[2] === '3') {
    return { digits, error: null, warning: 'Pakistani mobile numbers have 10 digits after 92 (for example 92 300 0000000).' };
  }
  return warning ? { digits, error: null, warning } : { digits, error: null };
}

/** WhatsApp click-to-chat link: https://wa.me/923000000000?text=... */
export function whatsappPayload({ phone = '', message = '', defaultCountry = '92' } = {}) {
  const p = normalisePhone(phone, defaultCountry);
  if (p.error) return result('', [p.error]);
  const text = String(message ?? '');
  const payload = `https://wa.me/${p.digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  return result(payload, [], p.warning ? [p.warning] : []);
}

/** Phone call: tel:+923000000000 */
export function phonePayload({ phone = '', defaultCountry = '92' } = {}) {
  const p = normalisePhone(phone, defaultCountry);
  if (p.error) return result('', [p.error]);
  return result(`tel:+${p.digits}`, [], p.warning ? [p.warning] : []);
}

/** Text message: SMSTO:+923000000000:message */
export function smsPayload({ phone = '', message = '', defaultCountry = '92' } = {}) {
  const p = normalisePhone(phone, defaultCountry);
  if (p.error) return result('', [p.error]);
  return result(`SMSTO:+${p.digits}:${String(message ?? '')}`, [], p.warning ? [p.warning] : []);
}

const EMAIL_RE = /^[^\s@]+@[^\s@?&#%/]+\.[^\s@?&#%/]+$/;

/**
 * Address for a mailto: link. Characters such as ? & % # are allowed before
 * the @ but have a meaning in a link, so they are percent-encoded (RFC 6068).
 */
function mailtoAddress(address) {
  const at = address.lastIndexOf('@');
  const local = encodeURIComponent(address.slice(0, at)).replace(/%2B/g, '+');
  return `${local}@${address.slice(at + 1)}`;
}

/** Email: mailto:name@example.com?subject=...&body=... */
export function emailPayload({ to = '', subject = '', body = '' } = {}) {
  const address = clean(to);
  if (!EMAIL_RE.test(address)) return result('', ['Enter a valid email address.']);
  const params = [];
  if (clean(subject)) params.push(`subject=${encodeURIComponent(subject)}`);
  if (String(body ?? '')) params.push(`body=${encodeURIComponent(body)}`);
  return result(`mailto:${mailtoAddress(address)}${params.length ? `?${params.join('&')}` : ''}`);
}

/** Escape text for a vCard 3.0 value. */
export function escapeVcard(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

/** Contact card in vCard 3.0, the version phones read most reliably. */
export function vcardPayload(fields = {}) {
  const f = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, clean(v)]));
  const errors = [];
  const warnings = [];
  if (!f.firstName && !f.lastName && !f.org) errors.push('Enter a name or a company.');
  if (f.email && !EMAIL_RE.test(f.email)) errors.push('The email address does not look right.');
  const fullName = [f.firstName, f.lastName].filter(Boolean).join(' ') || f.org;
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  lines.push(`N:${escapeVcard(f.lastName)};${escapeVcard(f.firstName)};;;`);
  lines.push(`FN:${escapeVcard(fullName)}`);
  if (f.org) lines.push(`ORG:${escapeVcard(f.org)}`);
  if (f.title) lines.push(`TITLE:${escapeVcard(f.title)}`);
  for (const [key, type] of [['mobile', 'CELL'], ['phone', 'WORK,VOICE']]) {
    if (!f[key]) continue;
    const p = normalisePhone(f[key], f.defaultCountry ?? '92');
    if (p.error) {
      errors.push(`${key === 'mobile' ? 'Mobile' : 'Work phone'}: ${p.error}`);
      continue;
    }
    lines.push(`TEL;TYPE=${type}:+${p.digits}`);
  }
  if (f.email) lines.push(`EMAIL;TYPE=INTERNET:${escapeVcard(f.email)}`);
  if (f.website) lines.push(`URL:${escapeVcard(urlPayload({ url: f.website }).payload || f.website)}`);
  if (f.street || f.city || f.region || f.postcode || f.country) {
    const adr = [f.street, f.city, f.region, f.postcode, f.country].map(escapeVcard).join(';');
    lines.push(`ADR;TYPE=WORK:;;${adr}`);
  }
  if (f.note) lines.push(`NOTE:${escapeVcard(f.note)}`);
  lines.push('END:VCARD');
  if (lines.join('').length > 600) warnings.push('Long contact cards make dense codes. Leave out fields you do not need.');
  return result(lines.join('\r\n'), errors, warnings);
}

/** Percent-encode a query value but keep @ readable (UPI apps expect name@bank). */
function encodeQueryValue(value) {
  return encodeURIComponent(value).replace(/%40/g, '@');
}

/** Two decimal places, or an error message. */
export function parseAmount(value) {
  const raw = clean(value).replace(/,/g, '');
  if (!raw) return { amount: '', error: null };
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return { amount: '', error: 'Amounts use digits with up to two decimals, for example 1250 or 99.50.' };
  const n = Number(raw);
  if (n <= 0) return { amount: '', error: 'The amount must be more than zero.' };
  return { amount: n.toFixed(2), error: null };
}

/**
 * UPI-style payment link: upi://pay?pa=name@bank&pn=Name&am=100.00&cu=INR&tn=Note
 * Only apps that read UPI links will act on it.
 */
export function upiPayload({ address = '', name = '', amount = '', currency = 'INR', note = '' } = {}) {
  const pa = clean(address);
  const errors = [];
  if (!/^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/.test(pa)) {
    errors.push('Enter a payment address in the form name@bank.');
  }
  const a = parseAmount(amount);
  if (a.error) errors.push(a.error);
  const cur = clean(currency).toUpperCase() || 'INR';
  if (!/^[A-Z]{3}$/.test(cur)) errors.push('Currency is a three-letter code such as INR.');
  const parts = [`pa=${encodeQueryValue(pa)}`];
  if (clean(name)) parts.push(`pn=${encodeQueryValue(clean(name))}`);
  if (a.amount) parts.push(`am=${a.amount}`);
  parts.push(`cu=${cur}`);
  if (clean(note)) parts.push(`tn=${encodeQueryValue(clean(note))}`);
  return result(`upi://pay?${parts.join('&')}`, errors);
}

/** "1,250,000.00" style grouping. */
export function formatMoney(amount) {
  const [whole, frac] = amount.split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac}`;
}

/**
 * Bank transfer details as readable text, for sharing an account in
 * Pakistan (IBAN, account title, bank, optional PKR amount and reference).
 */
export function bankPayload({ title = '', bank = '', iban = '', account = '', amount = '', currency = 'PKR', reference = '' } = {}) {
  const errors = [];
  const warnings = [];
  if (!clean(title)) errors.push('Enter the account title.');
  const lines = [];
  lines.push(`Account title: ${clean(title)}`);
  if (clean(bank)) lines.push(`Bank: ${clean(bank)}`);
  if (clean(iban)) {
    const check = validateIban(iban);
    if (!check.valid) errors.push(check.error);
    lines.push(`IBAN: ${formatIban(check.iban)}`);
  }
  if (clean(account)) lines.push(`Account number: ${clean(account)}`);
  if (!clean(iban) && !clean(account)) errors.push('Enter an IBAN or an account number.');
  const a = parseAmount(amount);
  if (a.error) errors.push(a.error);
  if (a.amount) lines.push(`Amount: ${clean(currency).toUpperCase() || 'PKR'} ${formatMoney(a.amount)}`);
  if (clean(reference)) lines.push(`Reference: ${clean(reference)}`);
  warnings.push('This code holds plain text. Banking apps show it but will not start a payment from it.');
  return result(lines.join('\n'), errors, warnings);
}

/** Map location: geo:24.8607,67.0011 */
export function geoPayload({ latitude = '', longitude = '' } = {}) {
  const lat = Number(clean(latitude));
  const lng = Number(clean(longitude));
  const errors = [];
  if (clean(latitude) === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) errors.push('Latitude is a number from -90 to 90.');
  if (clean(longitude) === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) errors.push('Longitude is a number from -180 to 180.');
  return result(`geo:${plainNumber(lat)},${plainNumber(lng)}`, errors);
}

/** A number without exponent notation: 1e-7 would read as text in a geo: link. */
function plainNumber(n) {
  if (!/e/i.test(String(n))) return String(n);
  return n.toFixed(10).replace(/\.?0+$/, '') || '0';
}

export const PRESETS = {
  text: { label: 'Text', build: textPayload },
  url: { label: 'Website', build: urlPayload },
  wifi: { label: 'WiFi', build: wifiPayload },
  whatsapp: { label: 'WhatsApp', build: whatsappPayload },
  vcard: { label: 'Contact', build: vcardPayload },
  phone: { label: 'Call', build: phonePayload },
  sms: { label: 'SMS', build: smsPayload },
  email: { label: 'Email', build: emailPayload },
  upi: { label: 'UPI pay', build: upiPayload },
  bank: { label: 'Bank details', build: bankPayload },
  geo: { label: 'Location', build: geoPayload },
};

export function buildPayload(type, fields) {
  const preset = PRESETS[type];
  if (!preset) return result('', [`Unknown preset "${type}".`]);
  return preset.build(fields);
}
