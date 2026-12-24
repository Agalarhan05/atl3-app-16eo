// Код входа. В QR нет ничего, что можно сохранить и использовать позже: номер телефона в системе (id), отрезок времени и подпись.
// id случайный, выдаётся при входе вместе с ключом; номера карты, телефона и имени в коде нет. Закрыли телефон — id больше не пускает.
// Подпись — HMAC-SHA256 от «Q:id:отрезок» на ключе этого телефона. Ключ лежит в защищённом хранилище (Keychain / Keystore)
// и в QR не попадает. Сервер клуба находит ключ по id, считает ту же подпись и сравнивает.
import { RULES } from './rules.js';

const K = new Uint32Array(64), H0 = new Uint32Array(8);
(() => { let n = 0; for (let c = 2; n < 64; c++) { let p = true; for (let i = 2; i * i <= c; i++) if (c % i === 0) { p = false; break; } if (!p) continue; const f = x => ((x - Math.floor(x)) * 4294967296) >>> 0; if (n < 8) H0[n] = f(Math.sqrt(c)); K[n++] = f(Math.cbrt(c)); } })();
const rr = (x, n) => (x >>> n) | (x << (32 - n));
export function sha256(bytes) {
  const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n), dv = new DataView(m.buffer), h = Uint32Array.from(H0), w = new Uint32Array(64);
  m.set(bytes); m[l] = 0x80; dv.setUint32(n - 4, l * 8);
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(b, 17) ^ rr(b, 19) ^ (b >>> 10)); }
    let [a, b, c, d, e, f, g, x] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (x + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      x = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += x;
  }
  const out = new Uint8Array(32), od = new DataView(out.buffer); h.forEach((v, i) => od.setUint32(i * 4, v)); return out;
}
export function hmac(key, text) {
  const e = new TextEncoder(), k0 = e.encode(key), k = new Uint8Array(64); k.set(k0.length > 64 ? sha256(k0) : k0);
  const t = e.encode(text), a = new Uint8Array(64 + t.length), b = new Uint8Array(96);
  for (let i = 0; i < 64; i++) { a[i] = k[i] ^ 0x36; b[i] = k[i] ^ 0x5c; }
  a.set(t, 64); b.set(sha256(a), 64); return sha256(b);
}
export const newKey = () => { const a = new Uint8Array(16); globalThis.crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const newId = () => { const a = new Uint8Array(10); globalThis.crypto.getRandomValues(a); return [...a].map(x => B32[x & 31]).join(''); };
/** Строка для QR: только заглавные и цифры, поэтому квадрат крупный и читается с первого раза */
export function payload(id, key, t = Date.now()) {
  const slot = Math.floor(t / (RULES.passSec * 1000)), mac = hmac(key, `Q:${id}:${slot}`);
  let s = ''; for (let i = 0; i < 12; i++) s += B32[mac[i] & 31];
  return `ATL:${id}:${slot.toString(36).toUpperCase()}:${s}`;
}
/** Шесть цифр для администратора: вместе с фамилией, если считыватель не работает */
export function digits(id, key, t = Date.now()) {
  const m = hmac(key, `D:${id}:${Math.floor(t / (RULES.digitsSec * 1000))}`);
  return String(((m[0] << 16 | m[1] << 8 | m[2]) >>> 0) % 1000000).padStart(6, '0');
}
