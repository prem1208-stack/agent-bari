import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn('[Gemini] GEMINI_API_KEY not set');
}

export const gemini = new GoogleGenAI({ apiKey: apiKey ?? '' });

// Model we'll use across the app
// 2.5 Flash: cheap, fast, supports Google Search grounding
export const TEXT_MODEL = 'gemini-3.5-flash';

// Nano Banana — Gemini's image generation/editing model.
// This is the model string for image output (different from text models).
export const IMAGE_MODEL = 'gemini-3.1-flash-image-preview';