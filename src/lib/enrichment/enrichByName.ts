import { gemini, TEXT_MODEL } from '../gemini';
import { CATEGORIES, TAG_VOCAB, type EnrichmentResult } from '../types';

const PROMPT = (productName: string) => `
You are extracting product data for a Gulf (UAE/Saudi/GCC) grocery catalog.

User-entered product name: "${productName}"

Search the web for this product. Prioritize these sources in order:
1. The brand's official website
2. carrefouruae.com, lulu.com.sa, noon.com, talabat.com, kibsons.com, choithrams.com
3. General web results (Amazon, manufacturer pages)

Return ONLY a single JSON object, no markdown, no commentary. Schema:

{
  "product_name": "official product name as shown on packaging or retailer",
  "brand": "brand name",
  "category": "EXACTLY one of: ${CATEGORIES.join(', ')}",
  "pack_size": "e.g. '1L', '500g', '12 x 250ml'",
  "key_tags": ["max 5 from: ${TAG_VOCAB.join(', ')}"],
  "target_audience": "1-2 sentences describing who buys this product",
  "special_notes": "1-2 sentences on certifications, origin, distinctive claims, or storage",
  "image_url": "best product image URL found, or null",
  "confidence": "high | medium | low",
  "sources": ["array of URLs you actually used"]
}

Rules:
- key_tags must reflect actual claims visible on the product or stated by the brand. Do not infer "Halal" just because it's a Gulf product — only include it if the source confirms certification.
- If you can't confidently identify the product, set confidence: "low" and set unknown fields to null.
- If the product clearly doesn't exist or you find nothing relevant, return:
  { "confidence": "low", "product_name": null, ... } with all other fields null and sources: [].
- category must match one of the listed values exactly, including capitalization.
- Return valid JSON only. No \`\`\`json fences. No text before or after.
`;

export async function enrichByName(
    productName: string
  ): Promise<EnrichmentResult> {
    const trimmed = productName.trim();
    if (!trimmed) return emptyResult();
  
    // Models to try, in order. If Flash is overloaded, fall through.
    const models = ['gemini-3.5-flash', 'gemini-3.1-pro-preview', 'gemini-3-flash'];  
    for (const model of models) {
      const result = await callWithRetry(model, trimmed);
      if (result) return result;
    }
  
    console.error('[enrichByName] all models failed');
    return emptyResult();
  }
  
  async function callWithRetry(
    model: string,
    productName: string,
    maxAttempts = 3
  ): Promise<EnrichmentResult | null> {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await gemini.models.generateContent({
          model,
          contents: PROMPT(productName),
          config: {
            tools: [{ googleSearch: {} }],
            temperature: 0.2,
          },
        });
  
        const rawText = response.text ?? '';
        const parsed = parseModelJson(rawText);
        if (!parsed || !parsed.product_name) return emptyResult();
  
        const groundingUrls = extractGroundingUrls(response);
        const allUrls = Array.from(new Set([
          ...(Array.isArray(parsed.sources) ? parsed.sources : []),
          ...groundingUrls,
        ]));
  
        return {
          found: true,
          confidence: parsed.confidence ?? 'low',
          source_urls: allUrls,
          product: {
            upc: '',
            product_name: parsed.product_name,
            brand: parsed.brand ?? null,
            category: validateCategory(parsed.category),
            pack_size: parsed.pack_size ?? null,
            key_tags: validateTags(parsed.key_tags),
            image_url: await verifyImageUrl(parsed.image_url),
            raw_categories: parsed.category ? [parsed.category] : [],
            raw_labels: Array.isArray(parsed.key_tags) ? parsed.key_tags : [],
            target_audience: parsed.target_audience ?? null,
            special_notes: parsed.special_notes ?? null,
          },
        };
      } catch (err: any) {
        const status = err?.status ?? err?.error?.code;
        const isTransient = status === 503 || status === 429 || status === 500;
  
        console.warn(
          `[enrichByName] ${model} attempt ${attempt}/${maxAttempts} failed`,
          `status=${status}`,
          isTransient ? '(retrying)' : '(giving up)'
        );
  
        // Non-transient (e.g. 400 bad request, 401 auth) → don't retry this model
        if (!isTransient) return null;
  
        // Last attempt for this model → give up on it, caller will try next model
        if (attempt === maxAttempts) return null;
  
        // Exponential backoff: 1s, 2s, 4s
        const delayMs = 1000 * Math.pow(2, attempt - 1);
        await new Promise(r => setTimeout(r, delayMs));
      }
    }
    return null;
  }

function emptyResult(): EnrichmentResult {
  return {
    found: false,
    confidence: null,
    source_urls: [],
    product: null,
  };
}

// Gemini sometimes wraps JSON in ```json fences despite instructions.
// Strip them defensively.
function parseModelJson(text: string): any | null {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Last-ditch: try to extract the first {...} block
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch { /* fall through */ }
    }
    console.error('[enrichByName] JSON parse failed. Raw:', cleaned.slice(0, 500));
    return null;
  }
}

function validateCategory(cat: unknown): string | null {
  if (typeof cat !== 'string') return null;
  return (CATEGORIES as readonly string[]).includes(cat) ? cat : 'Other';
}

function validateTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const allowed = new Set<string>(TAG_VOCAB);
  return tags
    .filter((t): t is string => typeof t === 'string' && allowed.has(t))
    .slice(0, 5);
}

// Grounding metadata shape varies by SDK version; pull defensively
function extractGroundingUrls(response: any): string[] {
  const urls: string[] = [];
  try {
    const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    for (const chunk of chunks) {
      const uri = chunk?.web?.uri;
      if (typeof uri === 'string') urls.push(uri);
    }
  } catch { /* ignore */ }
  return urls;
}

/**
 * HEAD-check a URL to verify it actually resolves to an image.
 * Returns the URL if it's reachable and image-typed, null otherwise.
 * Times out fast — we don't want to hold up enrichment for a dead URL.
 */
async function verifyImageUrl(url: string | null | undefined): Promise<string | null> {
  if (!url || typeof url !== 'string') return null;
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(4000),
      redirect: 'follow',
    });
    if (!res.ok) {
      console.warn('[verifyImageUrl] not OK', res.status, url);
      return null;
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.startsWith('image/')) {
      console.warn('[verifyImageUrl] not an image', contentType, url);
      return null;
    }
    return url;
  } catch (err: any) {
    console.warn('[verifyImageUrl] fetch failed', err?.message ?? err, url);
    return null;
  }
}