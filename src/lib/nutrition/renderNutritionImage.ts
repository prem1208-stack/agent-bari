import sharp from 'sharp';
import type { NutritionData } from './fetchNutrition';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function renderNutritionImage(
  productName: string | null,
  d: NutritionData
): Promise<string> {
  const W = 700;
  let y = 0;
  const parts: string[] = [];

  const line = (yy: number, weight = 1) =>
    `<rect x="20" y="${yy}" width="${W - 40}" height="${weight}" fill="#000"/>`;
  const text = (
    x: number, yy: number, s: string,
    size = 18, bold = false, anchor: 'start' | 'end' = 'start'
  ) =>
    `<text x="${x}" y="${yy}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" ${
      bold ? 'font-weight="700"' : ''
    } text-anchor="${anchor}">${esc(s)}</text>`;

  // Header
  y = 56;
  parts.push(text(20, y, 'Nutrition Facts', 34, true));
  y += 30;
  if (productName) { parts.push(text(20, y, productName, 16)); y += 22; }
  parts.push(text(20, y, `Per ${d.per ?? '100g'}${d.serving_size ? ` · Serving: ${d.serving_size}` : ''}`, 14));
  y += 14;
  parts.push(line(y, 8)); y += 26;

  // Energy emphasized
  if (d.energy_kcal != null) {
    parts.push(text(20, y, 'Energy', 22, true));
    parts.push(text(W - 20, y, `${d.energy_kcal} kcal`, 22, true, 'end'));
    y += 12; parts.push(line(y, 4)); y += 28;
  }

  const rows: Array<[string, number | null, string, boolean]> = [
    ['Fat', d.fat, 'g', true],
    ['of which saturates', d.saturated_fat, 'g', false],
    ['Carbohydrate', d.carbohydrates, 'g', true],
    ['of which sugars', d.sugars, 'g', false],
    ['Fibre', d.fiber, 'g', true],
    ['Protein', d.proteins, 'g', true],
    ['Salt', d.salt, 'g', true],
  ];
  for (const [label, val, unit, bold] of rows) {
    if (val == null) continue;
    const x = bold ? 20 : 40;
    parts.push(text(x, y, label, 18, bold));
    parts.push(text(W - 20, y, `${val} ${unit}`, 18, bold, 'end'));
    y += 10; parts.push(line(y, 1)); y += 26;
  }

  y += 6; parts.push(line(y, 4)); y += 26;
  if (d.nutriscore) { parts.push(text(20, y, `Nutri-Score: ${d.nutriscore}`, 18, true)); y += 26; }
  if (d.allergens) {
    parts.push(text(20, y, 'Allergens:', 16, true)); y += 20;
    for (const ln of wrap(d.allergens, 80)) { parts.push(text(20, y, ln, 14)); y += 18; }
    y += 4;
  }
  if (d.ingredients) {
    parts.push(text(20, y, 'Ingredients:', 16, true)); y += 20;
    for (const ln of wrap(d.ingredients, 90).slice(0, 8)) { parts.push(text(20, y, ln, 13)); y += 17; }
    y += 6;
  }
  parts.push(text(20, y, 'Source: Open Food Facts — verify against physical packaging.', 12));
  y += 30;

  const H = y;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#ffffff"/>
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="#000" stroke-width="3"/>
    ${parts.join('')}
  </svg>`;

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return png.toString('base64');
}

function wrap(s: string, maxChars: number): string[] {
  const words = s.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) { if (cur) lines.push(cur); cur = w; }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}