import { ThinkingLevel } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

const VALID_GEMINI_MODEL_REGEX = /^gemini-[a-z0-9][a-z0-9._-]*$/i;

export function resolveGeminiPrimaryModel(rawOverride?: string): string {
  const candidate = (rawOverride ?? process.env.GEMINI_MODEL ?? '').trim();
  if (candidate && VALID_GEMINI_MODEL_REGEX.test(candidate)) {
    return candidate;
  }
  return DEFAULT_GEMINI_MODEL;
}

export function resolveGeminiThinkingLevel(modelName: string): ThinkingLevel {
  const lower = modelName.toLowerCase();
  if (lower.includes('flash') || lower.includes('lite')) {
    return ThinkingLevel.MINIMAL;
  }
  return ThinkingLevel.LOW;
}
