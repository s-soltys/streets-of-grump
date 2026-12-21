import { chromium } from 'playwright';
const [,, base, out, ...queries] = process.argv;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 960, height: 720 } });
for (const q of queries) {
  const [name, query, wait] = q.split('|');
  await p.goto(base + query);
  await p.waitForTimeout(Number(wait || 3500));
  await p.screenshot({ path: `${out}/${name}.png` });
}
await b.close();
