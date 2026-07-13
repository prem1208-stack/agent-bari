import type { ProductData } from '../types';

const OFF_BASE = 'https://world.openfoodfacts.org/api/v2/product';

const FIELDS = [
  'product_name',
  'product_name_en',
  'brands',
  'categories_tags',
  'labels_tags',
  'quantity',
  'image_url',
  'image_front_url',
].join(',');

export async function lookupOpenFoodFacts(
  upc: string
): Promise<ProductData | null> {
  try {
    const url = `${OFF_BASE}/${encodeURIComponent(upc)}.json?fields=${FIELDS}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'GroceryListingMVP/0.1 (contact: your-email@example.com)',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) return null;

    const json = await res.json();
    if (json.status !== 1 || !json.product) return null;

    const p = json.product;
    const name = p.product_name_en || p.product_name;
    if (!name || typeof name !== 'string' || name.trim() === '') return null;

    return {
      upc,
      product_name: name.trim(),
      brand: p.brands ?? null,
      category: extractPrimaryCategory(p.categories_tags),
      pack_size: p.quantity ?? null,
      key_tags: extractTags(p.labels_tags),
      image_url: p.image_front_url || p.image_url || null,
      raw_categories: p.categories_tags ?? [],
      raw_labels: p.labels_tags ?? [],
    };
  } catch (err) {
    console.error('[OFF lookup failed]', err);
    return null;
  }
}

function extractPrimaryCategory(tags: string[] | undefined): string | null {
  if (!tags || tags.length === 0) return null;
  const first = tags.find(t => t.startsWith('en:')) ?? tags[0];
  if (!first) return null;
  const raw = first.replace(/^en:/, '').replace(/-/g, ' ');
  return raw.replace(/\b\w/g, c => c.toUpperCase());
}

const OUR_TAG_VOCAB: Record<string, string> = {
  'organic': 'Organic',
  'vegan': 'Vegan',
  'vegetarian': 'Vegetarian',
  'gluten-free': 'Gluten-Free',
  'no-gluten': 'Gluten-Free',
  'sugar-free': 'Sugar-Free',
  'no-sugar': 'Sugar-Free',
  'low-fat': 'Low Fat',
  'high-protein': 'High Protein',
  'no-preservatives': 'No Preservatives',
  'halal': 'Halal',
  'kosher': 'Kosher',
};

function extractTags(labels: string[] | undefined): string[] {
  if (!labels) return [];
  const found = new Set<string>();
  for (const label of labels) {
    const clean = label.replace(/^en:/, '').toLowerCase();
    if (OUR_TAG_VOCAB[clean]) found.add(OUR_TAG_VOCAB[clean]);
  }
  return Array.from(found).slice(0, 5);
}