import {
  NUTRITION_REFERENCE_DB,
  type NutritionReferenceEntry,
  type PreparationState,
} from '../data/nutritionReference';

export type FiberSource =
  | 'manual'
  | 'label'
  | 'database'
  | 'ai_estimated'
  | 'unknown';

export type FiberConfidence = 'high' | 'medium' | 'low';

export interface FiberEstimationResult {
  matched: boolean;
  fiberG: number | null;
  fiberSource: FiberSource;
  fiberConfidence: FiberConfidence;
  matchedEntry: NutritionReferenceEntry | null;
  reason: string;
}

export const FIBER_SOURCE_LABELS: Record<FiberSource, string> = {
  manual: 'Manual',
  label: 'Nutrition Label',
  database: 'Food Database',
  ai_estimated: 'AI Estimated',
  unknown: 'Unknown',
};

const VALID_FIBER_SOURCES: ReadonlyArray<FiberSource> = [
  'manual',
  'label',
  'database',
  'ai_estimated',
  'unknown',
];

const VALID_FIBER_CONFIDENCES: ReadonlyArray<FiberConfidence> = ['high', 'medium', 'low'];

export function isValidFiberSource(val: unknown): val is FiberSource {
  return typeof val === 'string' && VALID_FIBER_SOURCES.includes(val as FiberSource);
}

export function isValidFiberConfidence(val: unknown): val is FiberConfidence {
  return typeof val === 'string' && VALID_FIBER_CONFIDENCES.includes(val as FiberConfidence);
}

function normalizeFoodName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[()（）,，.。/\-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * Maps explicit, unambiguous cooking methods to a strict PreparationState.
 * - Dry-fried ('乾煎'), stir-fried ('炒'), and dining out ('外食') are intentionally
 *   NOT mapped to roasted/baked/cooked and return null.
 */
export function mapCookingMethodToPreparation(cookingMethod?: string): PreparationState | null {
  if (!cookingMethod) return null;
  const m = cookingMethod.trim().toLowerCase();
  if (m === '生食' || m === 'raw') return 'raw';
  if (m === '水煮' || m === 'boiled') return 'boiled';
  if (m === '清蒸' || m === 'steamed') return 'steamed';
  if (m === '烤' || m === 'baked') return 'baked';
  if (m === 'roasted') return 'roasted';
  if (m === 'cooked') return 'cooked';
  return null;
}

/**
 * Finds an exact verified match in the local CNF 2026 reference dataset.
 * Strict preparation rules:
 * - Raw only matches raw.
 * - Boiled only matches boiled.
 * - Steamed only matches steamed.
 * - Baked only matches baked.
 * - Roasted only matches roasted.
 * - Cooked only matches cooked (never boiled or steamed).
 * - If cookingMethod is provided but ambiguous/unmapped (e.g., 乾煎, 炒, 外食),
 *   returns null so the caller marks the food Unknown.
 */
export function findExactNutritionReference(
  foodName: string,
  cookingMethod?: string
): NutritionReferenceEntry | null {
  const norm = normalizeFoodName(foodName);
  if (!norm) return null;

  const hasCookingMethod = typeof cookingMethod === 'string' && cookingMethod.trim().length > 0;
  const prepHint = mapCookingMethodToPreparation(cookingMethod);

  // If cookingMethod is explicitly provided:
  // - Reject ambiguous/unmapped cooking methods (e.g., 乾煎, 炒, 外食).
  // - Require exact 1:1 preparation match and unambiguous single entry.
  if (hasCookingMethod) {
    if (prepHint === null) return null;
    const matches = NUTRITION_REFERENCE_DB.filter(
      (entry) =>
        entry.preparation === prepHint &&
        entry.names.some((n) => normalizeFoodName(n) === norm)
    );
    return matches.length === 1 ? matches[0] : null;
  }

  // If cookingMethod is missing:
  // - NEVER infer a preparation state from an absent cookingMethod.
  // - ONLY allow a match when the food name itself explicitly and unambiguously
  //   identifies the preparation state (`explicitPrepNames`).
  const explicitMatches = NUTRITION_REFERENCE_DB.filter((entry) =>
    entry.explicitPrepNames.some((n) => normalizeFoodName(n) === norm)
  );
  return explicitMatches.length === 1 ? explicitMatches[0] : null;
}

/**
 * Calculates Fibre for a gram-based portion from a verified per-100g reference.
 * - Rejects negative, zero, or non-finite portions.
 * - Rejects non-gram units (ml, pieces, 顆, 份, scoop) to avoid unsafe conversions.
 * - Rounds to 1 decimal place consistently.
 */
export function estimateFibreFromReference(params: {
  name: string;
  portionValue: number;
  portionUnit: string;
  cookingMethod?: string;
}): FiberEstimationResult {
  const { name, portionValue, portionUnit, cookingMethod } = params;

  if (!Number.isFinite(portionValue) || portionValue <= 0) {
    return {
      matched: false,
      fiberG: null,
      fiberSource: 'unknown',
      fiberConfidence: 'low',
      matchedEntry: null,
      reason: '份量必須大於 0 才可估算膳食纖維。',
    };
  }

  const unitNorm = (portionUnit || '').trim().toLowerCase();
  if (unitNorm !== 'g') {
    return {
      matched: false,
      fiberG: null,
      fiberSource: 'unknown',
      fiberConfidence: 'low',
      matchedEntry: null,
      reason: '僅支援克數 (g) 自動換算；其他單位請改輸入克數或手動填寫。',
    };
  }

  const entry = findExactNutritionReference(name, cookingMethod);
  if (!entry) {
    return {
      matched: false,
      fiberG: null,
      fiberSource: 'unknown',
      fiberConfidence: 'low',
      matchedEntry: null,
      reason: '本地資料庫無精確吻合項目（或烹調方式不相符），已標記為 Unknown。',
    };
  }

  const computed = Math.round(((entry.fiberPer100g * portionValue) / 100) * 10) / 10;
  return {
    matched: true,
    fiberG: computed,
    fiberSource: 'database',
    fiberConfidence: entry.confidence,
    matchedEntry: entry,
    reason: `符合 ${entry.source}（代碼 ${entry.cnfFoodCode}：${entry.officialDescription}）`,
  };
}
