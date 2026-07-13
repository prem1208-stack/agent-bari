import { generateWithRetry } from '../geminiRetry';
import { TAG_VOCAB, type ListingContent } from '../types';

type ProductInput = {
  product_name: string;
  brand: string | null;
  category: string | null;
  pack_size: string | null;
  key_tags: string[];
  target_audience: string | null;
  special_notes: string | null;
};

const PROMPT = (p: ProductInput) => `
You are an e-commerce copywriter for a Gulf (UAE/GCC) grocery marketplace.
Write listing content for this product.

Product data:
- Name: ${p.product_name}
- Brand: ${p.brand ?? 'unknown'}
- Category: ${p.category ?? 'unknown'}
- Pack size: ${p.pack_size ?? 'unknown'}
- Existing tags: ${p.key_tags.join(', ') || 'none'}
- Target audience: ${p.target_audience ?? 'general shoppers'}
- Special notes: ${p.special_notes ?? 'none'}

Return ONLY a single JSON object, no markdown fences, no commentary:

{
  "listing_title": "60-80 characters. Include brand + product + pack size. SEO-friendly, no ALL CAPS, no exclamation marks.",
  "bullet_points": [
    "4 to 6 bullets. Each 8-15 words. Lead with the strongest benefit.",
    "Mention certifications (Halal, Organic) only if in the product data.",
    "Include pack size / quantity in one bullet.",
    "Factual and clear, lightly aspirational. No hype words like 'amazing' or 'best ever'."
  ],
  "search_tags": ["10-15 lowercase keyword phrases a Gulf shopper would type. Mix brand, category, use-case, and generic terms."],
  "consumer_tag_1": "the single most important at-a-glance tag, chosen from: ${TAG_VOCAB.join(', ')}",
  "consumer_tag_2": "the second most important, from the same list, different from tag 1"
}

Rules:
- consumer_tag_1 and consumer_tag_2 MUST come from the provided list and must be supported by the product data. If fewer than 2 are clearly supported, pick the most plausible from the list rather than inventing new ones.
- Do not fabricate certifications or claims not present in the product data.
- Return valid JSON only.
`;

export async function generateListing(
  product: ProductInput
): Promise<ListingContent | null> {
  const raw = await generateWithRetry({
    model: 'gemini-3.5-flash',
    contents: PROMPT(product),
    temperature: 0.7,         // higher than enrichment — copy benefits from flair
    useSearch: false,         // pure generation, no grounding needed
  });

  if (raw === null) {
    console.error('[generateListing] all models failed');
    return null;
  }

  const parsed = parseJson(raw);
  if (!parsed) return null;

  return {
    listing_title: String(parsed.listing_title ?? '').trim(),
    bullet_points: Array.isArray(parsed.bullet_points)
      ? parsed.bullet_points.map((b: any) => String(b).trim()).filter(Boolean).slice(0, 6)
      : [],
    search_tags: Array.isArray(parsed.search_tags)
      ? parsed.search_tags.map((t: any) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 15)
      : [],
    consumer_tag_1: validateConsumerTag(parsed.consumer_tag_1),
    consumer_tag_2: validateConsumerTag(parsed.consumer_tag_2),
  };
}

function validateConsumerTag(tag: unknown): string {
  if (typeof tag === 'string' && (TAG_VOCAB as readonly string[]).includes(tag)) {
    return tag;
  }
  return '';  // empty = user must pick manually in the UI
}

function parseJson(text: string): any | null {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch { /* fall through */ }
    }
    console.error('[generateListing] JSON parse failed. Raw:', cleaned.slice(0, 500));
    return null;
  }
}