import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const publicDir = path.resolve(process.cwd(), 'public');

const jobs = [
  { input: 'favicon.svg', output: 'favicon-32x32.png', width: 32 },
  { input: 'icon-maskable.svg', output: 'apple-touch-icon.png', width: 180 },
  { input: 'favicon.svg', output: 'icon-192.png', width: 192 },
  { input: 'favicon.svg', output: 'icon-512.png', width: 512 },
  { input: 'icon-maskable.svg', output: 'icon-maskable-512.png', width: 512 },
  { input: 'og-image.svg', output: 'og-image.png', width: 1200 },
];

for (const job of jobs) {
  const svg = fs.readFileSync(path.join(publicDir, job.input));
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: job.width },
    font: {
      loadSystemFonts: true,
      defaultFontFamily: 'Noto Sans',
    },
  });
  const rendered = resvg.render();
  const outPath = path.join(publicDir, job.output);
  fs.writeFileSync(outPath, rendered.asPng());
  console.log(`Generated ${job.output} (${rendered.width}x${rendered.height})`);
}
