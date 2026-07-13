const OFF_BASE = 'https://world.openfoodfacts.org/api/v2/product';

const NUTRITION_FIELDS = [
  'product_name',
  'image_nutrition_url',
  'image_nutrition_small_url',
  'nutriments',
  'nutrition_data_per',
  'serving_size',
  'ingredients_text',
  'allergens',
  'nutriscore_grade',
].join(',');

export type NutritionData = {
  serving_size: string | null;
  per: string | null;
  energy_kcal: number | null;
  fat: number | null;
  saturated_fat: number | null;
  carbohydrates: number | null;
  sugars: number | null;
  fiber: number | null;
  proteins: number | null;
  salt: number | null;
  ingredients: string | null;
  allergens: string | null;
  nutriscore: string | null;
};

export type NutritionResult =
  | { kind: 'photo'; imageUrl: string; productName: string | null }
  | { kind: 'data'; data: NutritionData; productName: string | null }
  | { kind: 'none' };

export async function fetchNutrition(upc: string): Promise<NutritionResult> {
  try {
    const url = `${OFF_BASE}/${encodeURIComponent(upc)}.json?fields=${NUTRITION_FIELDS}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'GroceryListingMVP/0.1 (contact: your-email@example.com)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { kind: 'none' };

    const json = await res.json();
    if (json.status !== 1 || !json.product) return { kind: 'none' };
    const p = json.product;

    // Always render from structured data — OFF photos are too inconsistent
    // in quality for catalog use. If no data exists, fall to user upload.
    const n = p.nutriments ?? {};
    
    const hasData =
      n['energy-kcal_100g'] != null ||
      n['proteins_100g'] != null ||
      n['fat_100g'] != null;

    if (hasData) {
      return {
        kind: 'data',
        productName: p.product_name ?? null,
        data: {
          serving_size: p.serving_size ?? null,
          per: p.nutrition_data_per ?? '100g',
          energy_kcal: num(n['energy-kcal_100g']),
          fat: num(n['fat_100g']),
          saturated_fat: num(n['saturated-fat_100g']),
          carbohydrates: num(n['carbohydrates_100g']),
          sugars: num(n['sugars_100g']),
          fiber: num(n['fiber_100g']),
          proteins: num(n['proteins_100g']),
          salt: num(n['salt_100g']),
          ingredients: p.ingredients_text || null,
          allergens: p.allergens || null,
          nutriscore: p.nutriscore_grade ? String(p.nutriscore_grade).toUpperCase() : null,
        },
      };
    }

    return { kind: 'none' };
  } catch (err) {
    console.error('[fetchNutrition] failed', err);
    return { kind: 'none' };
  }
}

function num(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}