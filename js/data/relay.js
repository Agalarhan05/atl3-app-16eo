// Связь прототипа «кабинет клуба ↔ приложение» в реальном времени, пока нет серверной части клуба.
// Транспорт — MQTT поверх WebSocket на открытом брокере. «retain» здесь держат сами участники: устройство помнит
// свои «постоянные» сообщения и повторяет их, когда в сети появляется новый подписчик (тема sys/hello),
// поэтому кабинет, открытый позже, получает обращения, а телефон — текущее состояние клуба.
// В боевой версии этот файл заменяется на запросы к серверу клуба, интерфейс pub/sub остаётся.
//   pub(topic, obj, { retain }) → Promise<boolean>     sub(filter, (obj, topic) => {}) → отписка
// у проверок на своём компьютере отдельный канал: пробные записи не попадают в кабинет клуба
const ROOT = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? 'atl3-local/5d1b7c03e9a64f28/' : 'atl3/c27e90b4f1683ad5/';
const BROKERS = ['wss://broker.emqx.io:8084/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();

const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const varint = n => { const o = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; o.push(d); } while (n > 0); return o; };
const packet = (head, body) => { const p = new Uint8Array(1 + varint(body.length).length + body.length); p[0] = head; p.set(varint(body.length), 1); p.set(body, p.length - body.length); return p; };
const join = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };

const subs = [];                 // { filter, fn }
const seen = new Map();          // тема → последнее тело: одно и то же с двух брокеров отдаём один раз
const KEPT_KEY = 'atl3.relay.kept';
const kept = new Map();          // мои постоянные сообщения: тема → тело
try { for (const [t, b] of JSON.parse(localStorage.getItem(KEPT_KEY) || '[]')) kept.set(t, b); } catch { }
const keep = (topic, body) => { kept.delete(topic); if (body) kept.set(topic, body); while (kept.size > 40) kept.delete(kept.keys().next().value); try { localStorage.setItem(KEPT_KEY, JSON.stringify([...kept])); } catch { } };
const match = (filter, topic) => { const f = filter.split('/'), t = topic.split('/'); if (f.length !== t.length) return false; return f.every((x, i) => x === '+' || x === t[i]); };

function deliver(topic, body) {
  if (!topic.startsWith(ROOT)) return;
  const short = topic.slice(ROOT.length);
  if (short === 'sys/hello') {   // новый подписчик: повторяем ему свои постоянные сообщения
    let h; try { h = JSON.parse(body); } catch { return; }
    if (h.n === ME) return;
    for (const [t, b] of kept) if (match(h.f, t)) setTimeout(() => raw(t, b), 60 + Math.random() * 240);
    return;
  }
  if (seen.get(short) === body) return; seen.set(short, body);
  if (!body) return;
  let obj; try { obj = JSON.parse(body); } catch { return; }
  for (const s of [...subs]) if (match(s.filter, short)) { try { s.fn(obj, short); } catch (e) { console.error(e); } }
}

function link(url) {
  const L = { url, ws: null, up: false, buf: new Uint8Array(0), pid: 1, wait: 0, ping: 0, queue: [] };
  L.send = p => { try { L.ws.send(p); return true; } catch { return false; } };
  L.subscribe = filter => L.up && L.send(packet(0x82, new Uint8Array([L.pid >> 8, L.pid++ & 255, ...str(ROOT + filter), 0])));
  L.open = () => {
    if (L.ws && (L.ws.readyState === 0 || L.ws.readyState === 1)) return;
    let ws; try { ws = new WebSocket(url, 'mqtt'); } catch { return; }
    L.ws = ws; ws.binaryType = 'arraybuffer'; L.buf = new Uint8Array(0);
    ws.onopen = () => ws.send(packet(0x10, new Uint8Array([...str('MQTT'), 4, 2, 0, 50, ...str('atl3' + Math.random().toString(36).slice(2, 12))])));
    ws.onmessage = ev => { L.buf = join(L.buf, new Uint8Array(ev.data)); parse(L); };
    ws.onclose = ws.onerror = () => { if (L.ws !== ws) return; L.up = false; clearInterval(L.ping); L.ws = null; clearTimeout(L.wait); L.wait = setTimeout(L.open, L.delay = Math.min((L.delay || 1000) * 2, 12000)); };
  };
  return L;
}

function parse(L) {
  for (;;) {
    const b = L.buf; if (b.length < 2) return;
    let len = 0, mul = 1, i = 1, d;
    do { if (i >= b.length) return; d = b[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
    if (b.length < i + len) return;
    const type = b[0] >> 4, body = b.subarray(i, i + len); L.buf = b.slice(i + len);
    if (type === 2) {                                   // CONNACK
      if (body[1] !== 0) { L.ws.close(); return; }
      L.up = true; L.delay = 1000;
      L.subscribe('sys/hello');
      for (const s of new Set(subs.map(x => x.filter))) { L.subscribe(s); hello(s); }
      for (const q of L.queue.splice(0)) q();
      clearInterval(L.ping); L.ping = setInterval(() => L.up && L.send(new Uint8Array([0xC0, 0])), 25000);
    } else if (type === 3) {                            // PUBLISH (QoS 0)
      const tl = (body[0] << 8) | body[1], qos = (b[0] >> 1) & 3, at = 2 + tl + (qos ? 2 : 0);
      deliver(dec.decode(body.subarray(2, 2 + tl)), dec.decode(body.subarray(at)));
    }
  }
}

const ME = Math.random().toString(36).slice(2, 10);
const raw = (topic, body) => { const p = packet(0x30, join(new Uint8Array(str(ROOT + topic)), enc.encode(body))); (links || []).forEach(l => l.up && l.send(p)); };
const hello = filter => setTimeout(() => raw('sys/hello', JSON.stringify({ f: filter, n: ME, t: Date.now() })), 150);
let links = null;
function start() {
  if (links) { links.forEach(l => l.open()); return; }
  if (typeof WebSocket === 'undefined') { links = []; return; }
  links = BROKERS.map(link); links.forEach(l => l.open());
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) links.forEach(l => { clearTimeout(l.wait); l.open(); }); });
  if (typeof addEventListener !== 'undefined') addEventListener('online', () => links.forEach(l => { clearTimeout(l.wait); l.open(); }));
}

/** Подписка. Последний сегмент фильтра может быть '+'. Возвращает функцию отписки. */
export function sub(filter, fn) {
  start();
  const s = { filter, fn }; subs.push(s);
  links.forEach(l => { if (l.subscribe(filter)) hello(filter); });
  // уже известное по этой теме (сообщение пришло раньше подписки) отдаём сразу
  for (const [t, body] of seen) if (body && match(filter, t)) { try { fn(JSON.parse(body), t); } catch { } }
  return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); };
}

/** Публикация. retain: брокер хранит сообщение как текущее состояние темы. true — ушло хотя бы на один брокер. */
export function pub(topic, obj, { retain = false, wait = 7000 } = {}) {
  start();
  const body = obj == null ? '' : JSON.stringify(obj);
  if (retain) keep(topic, body);
  const p = packet(0x30 | (retain ? 1 : 0), join(new Uint8Array(str(ROOT + topic)), enc.encode(body)));
  return new Promise(done => {
    let ok = false, left = links.length;
    if (!left) return done(false);
    const one = sent => { if (sent && !ok) { ok = true; seen.set(topic, body); done(true); } if (--left === 0 && !ok) done(false); };
    for (const l of links) {
      if (l.up) { one(l.send(p)); continue; }
      let fired = false;
      const go = () => { if (fired) return; fired = true; one(l.send(p)); };
      l.queue.push(go);
      setTimeout(() => { if (fired) return; fired = true; const i = l.queue.indexOf(go); if (i >= 0) l.queue.splice(i, 1); one(false); }, wait);
    }
  });
}

/** Есть ли связь хотя бы с одним брокером */
export const linked = () => !!links && links.some(l => l.up);
