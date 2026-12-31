import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '../public/assets/postcards');
const MANIFEST_PATH = path.resolve(__dirname, '../src/data/postcardPhotos.json');

const UA = 'VelkobrezenskyDen/1.0 (https://brezensky-den.vercel.app; contact: local-edu-game)';

const TARGETS = [
  { id: 'zamek', titles: ['Velké Březno (nový zámek)', 'Zámek Velké Březno'] },
  { id: 'pivovar', titles: ['Pivovar Velké Březno', 'Velké Březno (pivovar)'] },
  { id: 'privoz', titles: ['Přívoz Velké Březno – Povrly', 'Přívoz Velké Březno'] },
  { id: 'nadrazi', titles: ['Zubrnická museální železnice', 'Velké Březno (nádraží)'] },
  { id: 'ropik', titles: ['Velké Březno'] },
  { id: 'valtirov_hrobka', titles: ['Kostel svatého Václava (Valtířov)', 'Valtířov (Velké Březno)'] },
  { id: 'povrly_kozivrch', titles: ['Kozí vrch (České středohoří)', 'Kozí vrch'] },
  { id: 'povrly_nestedice', titles: ['Povrly', 'Neštědice'] },
  { id: 'zubrnice_skanzen', titles: ['Muzeum v přírodě Zubrnice', 'Skanzen Zubrnice'] },
  { id: 'zubrnice_kostel', titles: ['Kostel svaté Maří Magdaleny (Zubrnice)'] },
  { id: 'zubrnice_nadrazi', titles: ['Železniční muzeum Zubrnice', 'Zubrnice (nádraží)'] },
];

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWikiPageImages(titles) {
  const url =
    'https://cs.wikipedia.org/w/api.php?action=query&redirects=1&prop=pageimages|imageinfo&piprop=thumbnail|name&pithumbsize=640&format=json&titles=' +
    encodeURIComponent(titles.join('|'));
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Wikipedia API HTTP ${res.status}`);
  return res.json();
}

async function downloadFile(url, dest) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Download HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 3000) throw new Error('Image too small');
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const allTitles = [...new Set(TARGETS.flatMap((t) => t.titles))];
  console.log(`Querying Czech Wikipedia for ${allTitles.length} article titles...`);
  const data = await fetchWikiPageImages(allTitles);
  const pages = Object.values(data.query?.pages || {});
  const normalized = new Map();
  for (const n of data.query?.normalized || []) normalized.set(n.from, n.to);
  const redirects = new Map();
  for (const r of data.query?.redirects || []) redirects.set(r.from, r.to);

  const pageByTitle = new Map();
  for (const p of pages) {
    if (p.title) pageByTitle.set(p.title, p);
  }

  const resolvePage = (title) => {
    let cur = normalized.get(title) ?? title;
    cur = redirects.get(cur) ?? cur;
    return pageByTitle.get(cur);
  };

  const manifest = {};
  for (const target of TARGETS) {
    let saved = false;
    for (const title of target.titles) {
      const page = resolvePage(title);
      const thumbUrl = page?.thumbnail?.source;
      if (!thumbUrl) continue;
      if (!/\.jpe?g(\?|$)/i.test(thumbUrl) && !/\.png(\?|$)/i.test(thumbUrl)) continue;
      const ext = /\.png(\?|$)/i.test(thumbUrl) ? 'png' : 'jpg';
      const filename = `${target.id}.${ext}`;
      const dest = path.join(OUT_DIR, filename);
      try {
        const bytes = await downloadFile(thumbUrl, dest);
        manifest[target.id] = {
          file: `postcards/${filename}`,
          credit: `Foto: Wikimedia Commons · ${page.title}`,
        };
        console.log(`  OK ${target.id} <- ${page.title} (${Math.round(bytes / 1024)} KB)`);
        saved = true;
        await sleep(350);
        break;
      } catch (err) {
        console.warn(`  WARN ${target.id} (${title}): ${err.message}`);
      }
    }
    if (!saved) {
      console.log(`  SKIP ${target.id} (no suitable thumbnail found)`);
    }
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Saved manifest with ${Object.keys(manifest).length} real photos -> ${MANIFEST_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
