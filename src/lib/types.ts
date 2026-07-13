// What our app uses internally — same shape regardless of source
export type ProductData = {
  upc: string;
  product_name: string | null;
  brand: string | null;
  category: string | null;
  pack_size: string | null;
  key_tags: string[];
  image_url: string | null;
  raw_categories: string[];
  raw_labels: string[];
};

export type LookupResult = {
  found: boolean;
  source: 'off' | 'go-upc' | null;
  source_url: string | null;
  product: ProductData | null;
};

// NEW — for Day 3
export type EnrichmentResult = {
  found: boolean;
  confidence: 'high' | 'medium' | 'low' | null;
  source_urls: string[];           // all URLs Gemini grounded on
  product: ProductData & {         // extends ProductData with extra fields
    target_audience: string | null;
    special_notes: string | null;
  } | null;
};

// Allowed values — keep in sync with prompts and form dropdowns
export const CATEGORIES = [
  'Dairy', 'Beverages', 'Snacks', 'Bakery', 'Pantry',
  'Frozen', 'Fruits and Vegetables', 'Meat', 'Seafood',
  'Personal Care', 'Household', 'Baby', 'Other',
] as const;

export const TAG_VOCAB = [
  'Halal', 'Organic', 'Vegan', 'Vegetarian', 'Gluten-Free',
  'Sugar-Free', 'Low Fat', 'High Protein', 'No Preservatives',
  'Spicy', 'Kid-Friendly', 'Premium', 'Local', 'Imported',
] as const;

export type ListingContent = {
  listing_title: string;
  bullet_points: string[];
  search_tags: string[];
  consumer_tag_1: string;
  consumer_tag_2: string;
};