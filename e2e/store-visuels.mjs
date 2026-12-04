/**
 * Visuels des stores : captures du robot (format exact de l'iPhone, faux serveur) dans un cadre d'iPhone,
 * avec une phrase d'accroche. Produit store/visuels/ (hors de git). Voir store/fiche-stores.md.
 *   node e2e/store-visuels.mjs            (captures prises dans e2e/captures-store/)
 */
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const SRC = 'e2e/captures-store/standard-';
const OUT = 'store/visuels/';
const FONT = (w) => `node_modules/@expo-google-fonts/${w}`;

// Écran 393 x 852 points (iPhone 15/16 Pro) : la capture fait 393 x 764, on ajoute 54 points en haut et 34 en bas.
const SLIDES = [
  { shot: '05-carte-cocody', title: ['Tout le porc', "d'Abidjan"], sub: 'sur une seule carte' },
  { shot: '10-filtres', title: ['Ouvert, bien noté,', 'dans ton budget'], sub: 'tes filtres en deux secondes' },
  { shot: '09-liste', title: ['Le plus proche', "d'abord"], sub: 'trié par distance, note ou ouverture' },
  { shot: '08-infos', title: ['Horaires et menu', 'avec les prix'], sub: 'tout savoir avant de te déplacer' },
  { shot: '13-avis', title: ['Donne ton avis', 'sur chaque spot'], sub: 'goût, portion, accueil et prix' },
  { shot: 'v14-fiche', title: ['Tu tiens un spot ?', 'Inscris-le gratuitement'], sub: 'horaires, menu, vidéos, avis' },
];

const FORMATS = [
  { name: 'apple-6.9', w: 1320, h: 2868, phone: 1010, text: 540, title: 112, sub: 54 },
  { name: 'google-telephone', w: 1080, h: 1920, phone: 640, text: 380, title: 80, sub: 40 },
];

const b64 = async (p) => (await readFile(p)).toString('base64');
const fonts = `
@font-face { font-family: Fredoka; font-weight: 600; src: url(data:font/ttf;base64,${await b64(`${FONT('fredoka')}/600SemiBold/Fredoka_600SemiBold.ttf`)}); }
@font-face { font-family: Nunito; font-weight: 700; src: url(data:font/ttf;base64,${await b64(`${FONT('nunito')}/700Bold/Nunito_700Bold.ttf`)}); }`;

/** Cadre d'iPhone (même dessin que les vidéos) : écran de `w` px de large. */
function phone(w, img, time = '19:02') {
  const k = w / 393, sh = 852 * k, bez = 12 * k, band = 4.5 * k;
  const fw = w + 2 * (bez + band), fh = sh + 2 * (bez + band);
  const ico = (s) => s.replace(/K/g, k);
  return `
  <div class="frame" style="width:${fw}px;height:${fh}px;border-radius:${62 * k}px;padding:${band}px">
    <i class="btn" style="left:${-3.5 * k + 1}px;top:${120 * k}px;height:${34 * k}px;width:${3.5 * k}px"></i>
    <i class="btn" style="left:${-3.5 * k + 1}px;top:${180 * k}px;height:${64 * k}px;width:${3.5 * k}px"></i>
    <i class="btn" style="left:${-3.5 * k + 1}px;top:${258 * k}px;height:${64 * k}px;width:${3.5 * k}px"></i>
    <i class="btn" style="right:${-3.5 * k + 1}px;top:${210 * k}px;height:${100 * k}px;width:${3.5 * k}px"></i>
    <div class="bezel" style="border-radius:${(62 - 4.5) * k}px;padding:${bez}px">
      <div class="screen" style="width:${w}px;height:${sh}px;border-radius:${55 * k}px">
        <div class="pad top" style="height:${54 * k}px"></div>
        <img src="${img}" style="top:${54 * k}px;width:${w}px;height:${764 * k}px">
        <div class="pad bottom" style="height:${34 * k}px"></div>
        <div class="status" style="height:${54 * k}px;padding:${6 * k}px ${30 * k}px 0 ${50 * k}px;font-size:${17 * k}px">
          <span>${time}</span>
          <span style="display:flex;gap:${6 * k}px;align-items:center">${ico(`
            <svg width="${18 * k}" height="${12 * k}" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
            <svg width="${17 * k}" height="${12 * k}" viewBox="0 0 17 12"><path d="M8.5 2.2c2.6 0 5 1 6.8 2.7l1.2-1.3C14.3 1.6 11.5.4 8.5.4S2.7 1.6.5 3.6l1.2 1.3C3.5 3.2 5.9 2.2 8.5 2.2z M8.5 5.6c1.7 0 3.2.6 4.4 1.7l1.2-1.3C12.6 4.6 10.7 3.8 8.5 3.8S4.4 4.6 2.9 6l1.2 1.3c1.2-1.1 2.7-1.7 4.4-1.7z M8.5 9c.8 0 1.5.3 2 .8L8.5 12 6.5 9.8c.5-.5 1.2-.8 2-.8z"/></svg>
            <svg width="${27 * k}" height="${13 * k}" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" fill="none" stroke="#111" stroke-opacity="0.4"/><rect x="2" y="2" width="17" height="9" rx="2"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2z" fill-opacity="0.45"/></svg>`)}
          </span>
        </div>
        <div class="island" style="left:${(w - 122 * k) / 2}px;top:${11 * k}px;width:${122 * k}px;height:${36 * k}px"><i style="right:${11 * k}px;top:${(36 - 11) / 2 * k}px;width:${11 * k}px;height:${11 * k}px"></i></div>
        <div class="home" style="left:${(w - 134 * k) / 2}px;top:${sh - 13 * k}px;width:${134 * k}px;height:${5 * k}px"></div>
      </div>
    </div>
  </div>`;
}

const css = (f) => `${fonts}
* { margin: 0; box-sizing: border-box; }
body { width: ${f.w}px; height: ${f.h}px; overflow: hidden; background: #FBF7EF; position: relative; }
.blob { position: absolute; border-radius: 50%; background: #F96A1B; }
.text { position: absolute; left: 0; right: 0; top: 0; height: ${f.text}px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 0 60px; }
h1 { font: 600 ${f.title}px/1.05 Fredoka; color: #3A1A14; letter-spacing: -0.01em; }
h1 em { font-style: normal; color: #B2450B; }
p { margin-top: ${f.sub * 0.45}px; font: 700 ${f.sub}px/1.2 Nunito; color: #7A6A5C; }
.wrap { position: absolute; left: 0; right: 0; top: ${f.text}px; display: flex; justify-content: center; }
.frame { position: relative; background: linear-gradient(135deg, #9A958F 0%, #4B4845 22%, #2C2A28 50%, #4B4845 78%, #9A958F 100%); box-shadow: 0 40px 90px rgba(58,26,20,0.30); }
.bezel { width: 100%; height: 100%; background: #0B0B0C; }
.screen { position: relative; overflow: hidden; background: #FBF7EF; }
.screen img { position: absolute; left: 0; }
.pad { position: absolute; left: 0; right: 0; } .pad.top { top: 0; } .pad.bottom { bottom: 0; }
.btn { position: absolute; border-radius: 3px; background: linear-gradient(90deg, #3A3836, #8E8984, #3A3836); }
.status { position: absolute; left: 0; right: 0; top: 0; display: flex; align-items: center; justify-content: space-between; font: 700 1px Nunito; color: #111; z-index: 2; }
.status svg { fill: #111; }
.island { position: absolute; background: #000; border-radius: 99px; z-index: 3; }
.island i { position: absolute; border-radius: 50%; background: radial-gradient(circle at 40% 40%, #2C3A55 0%, #10131B 55%, #000 100%); }
.home { position: absolute; border-radius: 99px; background: #111; z-index: 2; }`;

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
for (const f of FORMATS) {
  const page = await browser.newPage({ viewport: { width: f.w, height: f.h } });
  for (const [i, s] of SLIDES.entries()) {
    const img = `data:image/png;base64,${await b64(`${SRC}${s.shot}.png`)}`;
    const [a, b] = s.title;
    await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css(f)}</style></head><body>
      <div class="blob" style="width:${f.w * 1.1}px;height:${f.w * 1.1}px;left:${-f.w * 0.05}px;top:${f.text + f.phone * 0.55}px;opacity:.14"></div>
      <div class="blob" style="width:${f.w * 0.42}px;height:${f.w * 0.42}px;right:${-f.w * 0.16}px;top:${f.text * 0.55}px;opacity:.10"></div>
      <div class="text"><h1>${a}<br><em>${b}</em></h1><p>${s.sub}</p></div>
      <div class="wrap">${phone(f.phone, img)}</div>
    </body></html>`);
    // Bandes haute et basse de l'écran dans la couleur du bord de la capture.
    await page.evaluate(async () => {
      const img = document.querySelector('.screen img');
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const px = (y) => `rgb(${[...g.getImageData(4, y, 1, 1).data].slice(0, 3)})`;
      document.querySelector('.pad.top').style.background = px(1);
      document.querySelector('.pad.bottom').style.background = px(c.height - 2);
    });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${OUT}${f.name}-${i + 1}.png` });
  }
  await page.close();
}

// Google : image de présentation 1024 x 500 et icône 512 x 512.
const icon = `data:image/png;base64,${await b64('assets/images/icon.png')}`;
const page = await browser.newPage({ viewport: { width: 1024, height: 500 } });
await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonts}
  * { margin: 0; } body { width: 1024px; height: 500px; overflow: hidden; background: #3A1A14; display: flex; align-items: center; gap: 56px; padding: 0 80px; box-sizing: border-box; position: relative; }
  .ring { position: absolute; border-radius: 50%; background: #F96A1B; opacity: .22; }
  img { width: 300px; height: 300px; border-radius: 68px; box-shadow: 0 24px 50px rgba(0,0,0,.35); position: relative; }
  h1 { font: 600 104px/1 Fredoka; color: #FBF7EF; letter-spacing: -0.01em; position: relative; }
  h1 span { color: #FF8A55; }
  p { font: 700 36px/1.25 Nunito; color: #FBF7EF; margin-top: 18px; position: relative; }
</style></head><body>
  <div class="ring" style="width:620px;height:620px;right:-180px;top:-260px"></div>
  <div class="ring" style="width:360px;height:360px;left:-120px;bottom:-200px"></div>
  <img src="${icon}">
  <div><h1>Porc<span>Hub</span></h1><p>Le bon spot à porc,<br>ouvert, près de toi.</p></div>
</body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${OUT}google-banniere.png` });
await page.setViewportSize({ width: 512, height: 512 });
await page.setContent(`<!DOCTYPE html><html><body style="margin:0"><img src="${icon}" style="width:512px;height:512px;display:block"></body></html>`);
await page.screenshot({ path: `${OUT}google-icone.png` });
await browser.close();
console.log('Visuels écrits dans', OUT);
