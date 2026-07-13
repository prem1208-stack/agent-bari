import { gemini } from './gemini';

type GenConfig = {
  model: string;
  contents: string;
  temperature?: number;
  useSearch?: boolean;
};

/**
 * Calls Gemini with retry on transient errors (503/500) and
 * fast-fail on rate limits (429). Falls through a list of models.
 * Returns the raw text response, or null if all attempts fail.
 */
export async function generateWithRetry(
  cfg: GenConfig,
  fallbackModels: string[] = ['gemini-3.5-flash', 'gemini-3.1-pro-preview', 'gemini-3-flash']
): Promise<string | null> {
  const models = [cfg.model, ...fallbackModels.filter(m => m !== cfg.model)];

  for (const model of models) {
    const text = await tryModel(model, cfg);
    if (text !== null) return text;
  }
  return null;
}

async function tryModel(
  model: string,
  cfg: GenConfig,
  maxAttempts = 3
): Promise<string | null> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await gemini.models.generateContent({
        model,
        contents: cfg.contents,
        config: {
          temperature: cfg.temperature ?? 0.7,
          ...(cfg.useSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });
      const usage = response.usageMetadata;
      console.log(`[gemini] ${model} input=${usage?.promptTokenCount} output=${usage?.candidatesTokenCount}`);
      return response.text ?? '';
    } catch (err: any) {
      const status = err?.status ?? err?.error?.code;
      const isServerBusy = status === 503 || status === 500;
      const isRateLimit = status === 429;

      if (isRateLimit) {
        console.warn(`[geminiRetry] ${model} rate limited (429), skipping to next model`);
        return null;
      }
      if (!isServerBusy) {
        console.warn(`[geminiRetry] ${model} non-retryable error status=${status}`);
        return null;
      }
      console.warn(`[geminiRetry] ${model} attempt ${attempt}/${maxAttempts} busy (503)`);
      if (attempt === maxAttempts) return null;
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
    }
  }
  return null;
}