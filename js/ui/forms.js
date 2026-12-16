// Field definitions for each preset and a small renderer for them.
// Values are built with DOM APIs, never with innerHTML.

/**
 * @typedef {{ name: string, label: string, type?: string, wide?: boolean, value?: string | boolean,
 *   placeholder?: string, hint?: string, options?: [string, string][], autocomplete?: string,
 *   inputmode?: string }} FieldDef
 */

/** @type {Record<string, FieldDef[]>} */
export const FORMS = {
  text: [
    { name: 'text', label: 'Text', type: 'textarea', wide: true, value: 'Assalam o Alaikum! Scan me with your phone camera.' },
  ],
  url: [
    { name: 'url', label: 'Web address', type: 'url', wide: true, value: 'https://www.asimsaleem.dev', placeholder: 'https://example.com', hint: 'https:// is added if you leave it out.' },
  ],
  wifi: [
    { name: 'ssid', label: 'Network name (SSID)', placeholder: 'Home WiFi' },
    { name: 'password', label: 'Password', type: 'password' },
    { name: 'security', label: 'Security', type: 'select', value: 'WPA', options: [['WPA', 'WPA, WPA2 or WPA3'], ['WEP', 'WEP (old)'], ['nopass', 'None (open network)']] },
    { name: 'hidden', label: 'Hidden network', type: 'checkbox', value: false },
  ],
  whatsapp: [
    { name: 'phone', label: 'WhatsApp number', type: 'tel', placeholder: '0300 0000000', hint: 'Local Pakistani numbers are turned into 92...; include the country code for other countries.' },
    { name: 'message', label: 'Message (optional)', type: 'textarea', wide: true, placeholder: 'Salam! I would like to order...' },
  ],
  vcard: [
    { name: 'firstName', label: 'First name', autocomplete: 'given-name' },
    { name: 'lastName', label: 'Last name', autocomplete: 'family-name' },
    { name: 'org', label: 'Company', autocomplete: 'organization' },
    { name: 'title', label: 'Job title', autocomplete: 'organization-title' },
    { name: 'mobile', label: 'Mobile', type: 'tel', placeholder: '0300 0000000' },
    { name: 'phone', label: 'Work phone', type: 'tel', placeholder: '021 0000 0000' },
    { name: 'email', label: 'Email', type: 'email', placeholder: 'name@example.com' },
    { name: 'website', label: 'Website', type: 'url', placeholder: 'example.com' },
    { name: 'street', label: 'Street address', wide: true },
    { name: 'city', label: 'City', placeholder: 'Karachi' },
    { name: 'region', label: 'Province or state', placeholder: 'Sindh' },
    { name: 'postcode', label: 'Postal code' },
    { name: 'country', label: 'Country', placeholder: 'Pakistan' },
    { name: 'note', label: 'Note', type: 'textarea', wide: true },
  ],
  phone: [
    { name: 'phone', label: 'Phone number', type: 'tel', placeholder: '0300 0000000', wide: true },
  ],
  sms: [
    { name: 'phone', label: 'Phone number', type: 'tel', placeholder: '0300 0000000' },
    { name: 'message', label: 'Message', type: 'textarea', wide: true },
  ],
  email: [
    { name: 'to', label: 'Email address', type: 'email', placeholder: 'name@example.com', wide: true },
    { name: 'subject', label: 'Subject', wide: true },
    { name: 'body', label: 'Message', type: 'textarea', wide: true },
  ],
  upi: [
    { name: 'address', label: 'Payment address (VPA)', placeholder: 'shop@bank', inputmode: 'email' },
    { name: 'name', label: 'Payee name' },
    { name: 'amount', label: 'Amount (optional)', inputmode: 'decimal', placeholder: '150.00' },
    { name: 'currency', label: 'Currency', value: 'INR' },
    { name: 'note', label: 'Note', wide: true },
  ],
  bank: [
    { name: 'title', label: 'Account title' },
    { name: 'bank', label: 'Bank', placeholder: 'Bank name' },
    { name: 'iban', label: 'IBAN', placeholder: 'PK36 SCBL 0000 0011 2345 6702', hint: 'Checked with the standard mod-97 test.', wide: true },
    { name: 'account', label: 'Account number (optional)' },
    { name: 'amount', label: 'Amount (optional)', inputmode: 'decimal', placeholder: '5000' },
    { name: 'currency', label: 'Currency', value: 'PKR' },
    { name: 'reference', label: 'Reference', placeholder: 'Invoice 1023' },
  ],
  geo: [
    { name: 'latitude', label: 'Latitude', inputmode: 'decimal', value: '24.8607' },
    { name: 'longitude', label: 'Longitude', inputmode: 'decimal', value: '67.0011' },
  ],
};

/** Starting values for a preset. */
export function defaultValues(preset) {
  const values = {};
  for (const f of FORMS[preset] ?? []) values[f.name] = f.value ?? (f.type === 'checkbox' ? false : '');
  return values;
}

let uid = 0;

/**
 * Render the fields of a preset into a form.
 * @param {HTMLFormElement} form
 * @param {string} preset
 * @param {Record<string, any>} values
 */
export function renderFields(form, preset, values) {
  form.replaceChildren();
  for (const def of FORMS[preset] ?? []) {
    const id = `f-${preset}-${def.name}-${++uid}`;
    const wrap = document.createElement('div');
    wrap.className = def.wide ? 'field wide' : 'field';

    if (def.type === 'checkbox') {
      const label = document.createElement('label');
      label.className = 'check';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.name = def.name;
      input.id = id;
      input.checked = Boolean(values[def.name]);
      label.append(input, ` ${def.label}`);
      wrap.append(label);
      form.append(wrap);
      continue;
    }

    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = def.label;
    wrap.append(label);

    let control;
    if (def.type === 'textarea') {
      control = document.createElement('textarea');
      control.rows = 3;
    } else if (def.type === 'select') {
      control = document.createElement('select');
      for (const [value, text] of def.options ?? []) {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = text;
        control.append(opt);
      }
    } else {
      control = document.createElement('input');
      control.type = def.type === 'password' ? 'password' : def.type ?? 'text';
      if (def.inputmode) control.inputMode = def.inputmode;
      control.autocomplete = def.autocomplete ?? 'off';
      control.spellcheck = false;
    }
    control.id = id;
    control.name = def.name;
    if (def.placeholder) control.placeholder = def.placeholder;
    control.value = String(values[def.name] ?? '');

    if (def.type === 'password') {
      const row = document.createElement('div');
      row.className = 'password-wrap';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn btn-ghost btn-sm';
      toggle.textContent = 'Show';
      toggle.setAttribute('aria-pressed', 'false');
      toggle.setAttribute('aria-label', `Show ${def.label.toLowerCase()}`);
      toggle.addEventListener('click', () => {
        const show = control.type === 'password';
        control.type = show ? 'text' : 'password';
        toggle.textContent = show ? 'Hide' : 'Show';
        toggle.setAttribute('aria-pressed', String(show));
      });
      row.append(control, toggle);
      wrap.append(row);
    } else {
      wrap.append(control);
    }

    if (def.hint) {
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.id = `${id}-hint`;
      hint.textContent = def.hint;
      control.setAttribute('aria-describedby', hint.id);
      wrap.append(hint);
    }
    form.append(wrap);
  }
}

/**
 * Read the current values of a rendered form.
 * @param {HTMLFormElement} form
 */
export function readFields(form) {
  const values = {};
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) continue;
    if (!el.name) continue;
    values[el.name] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value;
  }
  return values;
}
