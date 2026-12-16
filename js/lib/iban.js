// IBAN checks (ISO 13616), with Pakistani IBANs (24 characters, "PK") in mind.

const LENGTHS = { PK: 24, AE: 23, SA: 24, GB: 22, DE: 22, TR: 26, QA: 29, BH: 22, KW: 30, OM: 23 };

export function compactIban(value) {
  return String(value ?? '').replace(/[\s-]+/g, '').toUpperCase();
}

/** Groups of four for display: "PK36 SCBL 0000 0011 2345 6702". */
export function formatIban(value) {
  return compactIban(value).replace(/(.{4})(?=.)/g, '$1 ');
}

/** Remainder of the IBAN rearranged as a big number, modulo 97. */
export function ibanMod97(iban) {
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const code = ch.charCodeAt(0);
    const digits = code >= 65 && code <= 90 ? String(code - 55) : ch;
    for (const d of digits) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem;
}

/**
 * Validate an IBAN. Returns { valid, iban, error } where iban is the compact
 * form and error explains the first problem found.
 */
export function validateIban(value) {
  const iban = compactIban(value);
  if (!iban) return { valid: false, iban, error: 'Enter an IBAN.' };
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban)) {
    return { valid: false, iban, error: 'An IBAN starts with a two-letter country code and two check digits, then letters and digits only.' };
  }
  const country = iban.slice(0, 2);
  const expected = LENGTHS[country];
  if (expected && iban.length !== expected) {
    return { valid: false, iban, error: `${country} IBANs have ${expected} characters; this one has ${iban.length}.` };
  }
  if (iban.length < 15 || iban.length > 34) {
    return { valid: false, iban, error: 'An IBAN has 15 to 34 characters.' };
  }
  if (country === 'PK' && !/^PK[0-9]{2}[A-Z]{4}[0-9]{16}$/.test(iban)) {
    return { valid: false, iban, error: 'Pakistani IBANs are PK, 2 check digits, a 4-letter bank code and 16 digits.' };
  }
  if (ibanMod97(iban) !== 1) {
    return { valid: false, iban, error: 'The check digits do not match. Look for a mistyped character.' };
  }
  return { valid: true, iban, error: null };
}
