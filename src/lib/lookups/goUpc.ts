import type { ProductData } from '../types';

export async function lookupGoUpc(upc: string): Promise<ProductData | null> {
  const apiKey = process.env.GO_UPC_API_KEY;
  if (!apiKey) {
    console.warn('[Go-UPC] No API key configured, skipping');
    return null;
  }

  try {
    const url = `https://go-upc.com/api/v1/code/${encodeURIComponent(upc)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 404) return null;
    if (!res.ok) {
      console.error('[Go-UPC] Error response', res.status);
      return null;
    }

    const json = await res.json();
    const p = json.product;
    if (!p || !p.name) return null;

    return {
      upc,
      product_name: p.name.trim(),
      brand: p.brand ?? null,
      category: p.category ?? null,
      pack_size: p.size ?? null,
      key_tags: [],
      image_url: p.imageUrl ?? null,
      raw_categories: p.category ? [p.category] : [],
      raw_labels: [],
    };
  } catch (err) {
    console.error('[Go-UPC lookup failed]', err);
    return null;
  }
}