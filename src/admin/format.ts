/** Mise en forme des nombres, dates et exports de l'administration. */

/** « 1 240 » avec une espace fine insécable, comme dans la maquette. */
export const num = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** « 03/09 » ; avec l'année si elle n'est pas celle d'aujourd'hui. */
export function shortDate(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  const two = (x: number) => String(x).padStart(2, '0');
  const base = `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}`;
  return d.getUTCFullYear() === new Date(now).getUTCFullYear() ? base : `${base}/${d.getUTCFullYear()}`;
}

/** « il y a 12 min », « Hier », « il y a 3 j », sinon la date. */
export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'Jamais';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '–';
  const min = Math.max(0, Math.round((now - t) / 60000));
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const days = Math.floor((now - t) / 86400000);
  if (days <= 1) return 'Hier';
  if (days < 7) return `il y a ${days} j`;
  if (days < 30) return `il y a ${Math.floor(days / 7)} sem.`;
  return shortDate(iso, now);
}

/** « Aujourd'hui », « Hier », « il y a 3 j »… pour une dernière activité. */
export function lastSeen(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'Jamais';
  const t = Date.parse(iso);
  const day = (x: number) => Math.floor(x / 86400000);
  if (day(now) === day(t)) return 'Aujourd’hui';
  return ago(iso, now);
}

/** Écart avec la période précédente : « +4 », « +9 % ». `null` s'il n'y a rien à comparer. */
export function percent(now: number, before: number) {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return `${p >= 0 ? '+' : ''}${p} %`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n > 1 ? many : one}`;

/** Initiales d'un prénom (« Aya K. » → « AK »). */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?';

export const SPOT_TYPES: Record<string, string> = { four: 'Restaurant', grill: 'Rôtisserie & grill', lounge: 'Lounge & bar-grill', boucher: 'Boucherie-charcuterie', traiteur: 'Traiteur & événements' };

/** Tableau CSV lisible par Excel (séparateur « ; », BOM UTF-8). */
export function toCsv(rows: (string | number | boolean | null | undefined)[][]) {
  const cell = (v: string | number | boolean | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    // Une formule glissée dans un nom ne doit pas s'exécuter à l'ouverture dans un tableur.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

/** Téléchargement depuis le navigateur. */
export function download(name: string, content: string) {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lien WhatsApp d'un numéro « +2250700000000 ». */
export const whatsapp = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`;

const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const hour = (h: number) => `${h >= 24 ? h - 24 : h} h`;

/** Horaires regroupés, du lundi au dimanche : « Lundi – jeudi · 11 h – 23 h ». */
export function hoursRows(hours: ({ open: number; close: number } | null)[]) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const text = (d: number) => {
    const h = hours[d];
    return h ? `${hour(h.open)} – ${hour(h.close)}` : 'Fermé';
  };
  const rows: { days: string; text: string }[] = [];
  let start = 0;
  for (let i = 1; i <= order.length; i++) {
    if (i < order.length && text(order[i]) === text(order[start])) continue;
    const first = DAY_NAMES[order[start]];
    const last = DAY_NAMES[order[i - 1]].toLowerCase();
    rows.push({ days: i - 1 === start ? first : `${first} – ${last}`, text: text(order[start]) });
    start = i;
  }
  return rows;
}
