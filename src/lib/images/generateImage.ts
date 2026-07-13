import { gemini, IMAGE_MODEL } from '../gemini';

type ChatTurn = {
  role: 'user' | 'model';
  text?: string;
  imageBase64?: string;  // prior generated image, for multi-turn context
};

type GenInput = {
  productName: string;
  brand: string | null;
  baseImageBase64: string | null;   // the product reference image
  baseImageMime?: string;
  history: ChatTurn[];               // prior conversation
  userPrompt: string;                // the new instruction
};

const SYSTEM_PREAMBLE = (productName: string, brand: string | null) => `
You are generating product photography for a Gulf grocery e-commerce listing.
Product: ${productName}${brand ? ` by ${brand}` : ''}.

Hard requirements for every image:
- Keep the product's packaging, label text, and proportions EXACTLY as in the reference image. Do not redesign or invent packaging.
- E-commerce quality: product in sharp focus, clean composition, well lit.
- No added text, watermarks, logos, or borders.
- Photorealistic unless the user explicitly asks otherwise.
`;

/**
 * Generates one image from the user's instruction, with multi-turn context.
 * Returns base64 PNG data, or null on failure.
 */
export async function generateProductImage(
  input: GenInput
): Promise<{ imageBase64: string; modelNote: string | null } | null> {
  // Build the multimodal contents array
  const parts: any[] = [];

  // System framing as the first user part
  parts.push({ text: SYSTEM_PREAMBLE(input.productName, input.brand) });

  // Reference/base image, if we have one
  if (input.baseImageBase64) {
    parts.push({
      inlineData: {
        mimeType: input.baseImageMime ?? 'image/png',
        data: input.baseImageBase64,
      },
    });
    parts.push({ text: 'Above is the product reference image. Preserve it exactly.' });
  }

  // Replay prior conversation so the model has context ("make it warmer" etc.)
  for (const turn of input.history) {
    if (turn.text) parts.push({ text: `[${turn.role}] ${turn.text}` });
    if (turn.imageBase64) {
      parts.push({
        inlineData: { mimeType: 'image/png', data: turn.imageBase64 },
      });
    }
  }

  // The new instruction
  parts.push({ text: `[user] ${input.userPrompt}` });

  try {
    const response = await gemini.models.generateContent({
      model: IMAGE_MODEL,
      contents: [{ role: 'user', parts }],
    });

    // Pull the image part out of the response
    const candidates = response.candidates ?? [];
    for (const c of candidates) {
      for (const part of c.content?.parts ?? []) {
        if (part.inlineData?.data) {
          return {
            imageBase64: part.inlineData.data,
            modelNote: extractText(response),
          };
        }
      }
    }

    console.error('[generateProductImage] no image part in response');
    return null;
  } catch (err: any) {
    const status = err?.status ?? err?.error?.code;
    console.error(`[generateProductImage] failed status=${status}`, err?.message);
    return null;
  }
}

function extractText(response: any): string | null {
  try {
    const parts = response?.candidates?.[0]?.content?.parts ?? [];
    const texts = parts.filter((p: any) => p.text).map((p: any) => p.text);
    return texts.length ? texts.join(' ').trim() : null;
  } catch {
    return null;
  }
}