// Checks that separate real values from lookalikes (checksums, ranges, context).

const digits = (s) => s.replace(/\D/g, '');

export function luhn(v) {
  const d = digits(v);
  if (d.length < 13 || d.length > 19 || /^(\d)\1+$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

/** A real issuer range and length, plus the checksum. */
export function card(v) {
  const d = digits(v);
  const known = /^(?:4\d{12}(?:\d{3}){0,2}|5[1-5]\d{14}|2(?:22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720)\d{12}|3[47]\d{13}|3(?:0[0-5]|[68]\d)\d{11}|35\d{14}|6(?:011|5\d\d|4[4-9]\d)\d{12}|62\d{14,17})$/.test(d);
  return known && luhn(d);
}

export function iban(v) {
  const s = v.replace(/ /g, '');
  if (s.length < 15 || s.length > 34) return false;
  let rem = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) {
    const n = parseInt(c, 36);
    rem = (rem * (n > 9 ? 100 : 10) + n) % 97;
  }
  return rem === 1;
}

export function ipv4(v, m, text) {
  const p = v.split('.');
  if (p.some((o) => +o > 255 || (o.length > 1 && o[0] === '0'))) return false;
  // Addresses that identify nobody.
  if (/^(?:127\.|0\.|255\.|22[4-9]\.|23\d\.)/.test(v)) return false;
  // "version 4.0.30319.1", "Chrome/120.0.0.0"
  const before = text.slice(Math.max(0, m.index - 14), m.index);
  return !/(?:\bv|version["']?[ :=]*["']?|\bver\.? ?|[A-Za-z]\/|OID\w{0,14}["' =:(]{0,5})$/i.test(before);
}

export function ipv6(v) {
  if (/^::1?$/.test(v) || v.includes(':::') || !/\d/.test(v)) return false;
  const halves = v.split('::');
  if (halves.length > 2) return false;
  const groups = v.split(':').filter(Boolean);
  if (halves.length === 1) return groups.length === 8 && !/^:|:$/.test(v);
  // "::" alone is common in code (std::fs), so ask for real address content.
  return groups.length >= 2 && groups.length <= 7 && groups.some((g) => g.length >= 3);
}

export function phone(v, m, text) {
  const d = digits(v);
  if (/^[01]+$/.test(d) || (/^00/.test(d) && d.length < 11)) return false; // binary, serial numbers
  if (/IS[SB]N[ :]*$/i.test(text.slice(Math.max(0, m.index - 8), m.index))) return false;
  if (d.length < 8 || d.length > 15 || /^(\d)\1+$/.test(d)) return false;
  return !/^\d{4}[-.]\d{2}[-.]\d{2}/.test(v); // a date
}

export function dni(v) {
  const s = v.replace('-', '');
  const n = s.slice(0, -1).replace(/^[XYZ]/, (c) => 'XYZ'.indexOf(c));
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[+n % 23] === s.at(-1);
}

export function cpf(v) {
  const d = digits(v);
  if (/^(\d)\1+$/.test(d)) return false;
  const check = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += +d[i] * (len + 1 - i);
    return ((sum * 10) % 11) % 10;
  };
  return check(9) === +d[9] && check(10) === +d[10];
}

export function nir(v) {
  const s = v.replace(/ /g, '').replace('2A', '19').replace('2B', '18');
  return 97 - Number(BigInt(s.slice(0, 13)) % 97n) === +s.slice(13);
}

/** Password labels get the benefit of the doubt: "password: 123456" counts. */
export const isPasswordLabel = (name) => /pass(?!port)|pwd|contrase|senha|пароль|密码|كلمة|الرقم السري/i.test(name);

/** Is the right-hand side of `password = …` an actual secret, or just code? */
export function looksLikeSecret(v, name, bare) {
  const s = v.trim();
  if (s.length < 3 || isInert(s)) return false;
  if (/^(?:your|my|the|insert|enter|put|replace|add)[-_ ].*(?:key|token|secret|password|here)/i.test(s)) return false;
  if (/^(?:https?|file):\/\//i.test(s)) return false; // token URLs; credentials in URLs have their own rule
  if (/[{}]|\$\(|\$\{/.test(s) && /\$\{|\{\{|\$\(/.test(s)) return false; // templates
  if (/(?:^|[_.-])(?:id|type|name|url|uri|path|file|length|count|limit|expiry|expires)$/i.test(name) && !/key[_-]?id$/i.test(name)) return false;
  const isPassword = isPasswordLabel(name);
  if (bare) {
    if (/^(?:process|os|env|config|settings|self|this|args|req|request|options|opts|import|await|new|function|return|Deno|Bun|std|System|ctx|props|params|state|data|user)[.?:]/i.test(s)) return false;
    if (/^[A-Za-z_$][\w$]*(?:(?:\.|::|->)[A-Za-z_$][\w$]*)+$/.test(s) && (!/\d/.test(s) || (!isPassword && /[.:>][A-Za-z_]+$/.test(s)))) return false; // a.b.c
    if (/^(?:\/|\.\.?\/|~\/|[A-Z]:\\)/.test(s)) return false; // a path
    if (/^\d+$/.test(s) && !isPassword) return false; // max_tokens: 4096
    if (/^[A-Za-z_]+[.!?…]?$/.test(s)) return isPassword ? s.length >= 6 && /[a-z][A-Z]/.test(s) : false; // a plain word or identifier
  } else {
    if (/\s/.test(s) && !isPassword) return false; // a sentence, a label
    if (isPassword && s.split(/\s+/).length > 6) return false;
    if (!isPassword && /^[A-Za-z]+(?:[-_ .:/][A-Za-z]+)*$/.test(s) && s.length < 24) return false;
  }
  return isPassword || s.length >= 8;
}

/** Text that is clearly a stand-in rather than a real value. */
export function isInert(v) {
  return /^\[?[A-Z][A-Z_]*_\d+\]?$/.test(v)
    || /^(?:\$\{?[\w.:-]+\}?|\$\(.*|%\w+%|\{\{.*|<.*|\*+|\.{3,}|x{3,}|#+|-+)$/i.test(v)
    || /^(?:null|none|nil|undefined|true|false|string|str|int|number|boolean|bool|required|optional|any|unknown|changeme|password|passwd|secret|token|pass|pwd|example|redacted|hidden|empty|todo)$/i.test(v);
}
