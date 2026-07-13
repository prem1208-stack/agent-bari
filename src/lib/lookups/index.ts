import type { LookupResult } from '../types';
import { lookupOpenFoodFacts } from './openFoodFacts';
import { lookupGoUpc } from './goUpc';

export async function lookupUpc(upc: string): Promise<LookupResult> {
  // 1. Open Food Facts (free)
  const offResult = await lookupOpenFoodFacts(upc);
  if (offResult) {
    return {
      found: true,
      source: 'off',
      source_url: `https://world.openfoodfacts.org/product/${upc}`,
      product: offResult,
    };
  }

  // 2. Go-UPC (paid fallback)
  const goUpcResult = await lookupGoUpc(upc);
  if (goUpcResult) {
    return {
      found: true,
      source: 'go-upc',
      source_url: `https://go-upc.com/search?q=${upc}`,
      product: goUpcResult,
    };
  }

  // 3. Both missed
  return {
    found: false,
    source: null,
    source_url: null,
    product: null,
  };
}