/** Génère les icônes à partir du logo PorcHub. */
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const logo = (await readFile('../assets/logo-porchub.jpeg')).toString('base64');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
// Recadre le symbole (sans le texte), illisible à la taille d'une icône. `zoom` règle la marge.
const make = async (file, size, zoom, bg) => {
  await page.setViewportSize({ width: size, height: size });
  const k = (size * zoom) / 640; // le symbole occupe ~640 px, centré en (645, 470) sur 1254
  await page.setContent(`<body style="margin:0;overflow:hidden;width:${size}px;height:${size}px;background:${bg};position:relative"><div style="position:absolute;left:${size / 2 - 320 * k}px;top:${size / 2 - 315 * k}px;width:${640 * k}px;height:${620 * k}px;overflow:hidden"><img src="data:image/jpeg;base64,${logo}" style="position:absolute;width:${1254 * k}px;left:${-325 * k}px;top:${-155 * k}px"></div>`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `assets/images/${file}` });
};
await make('icon.png', 1024, 0.82, '#FCF9F3');
await make('android-icon-foreground.png', 1024, 0.58, '#FCF9F3');
await make('splash-icon.png', 512, 0.9, '#FCF9F3');
await make('favicon.png', 48, 0.95, '#FCF9F3');
await browser.close();
