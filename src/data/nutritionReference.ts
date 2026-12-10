/**
 * Local Verified Nutrition Reference Dataset (Fibre — Phase 3.1, Round 3)
 *
 * Source: Health Canada — Canadian Nutrient File (CNF) 2026
 * Dataset URL: https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109
 * Nutrient: CNF Nutrient Code 291 — Fibre, total dietary (g / 100 g edible portion)
 * Licence: Open Government Licence – Canada
 * Attribution: Contains information licensed under the Open Government Licence – Canada —
 *   Health Canada, Canadian Nutrient File 2026.
 *
 * Scope & Limitations:
 * - Curated, verified subset of 9 commonly logged whole foods (NOT a complete CNF mirror).
 * - Every entry below has been directly verified against CNF 2026 per 100 g edible portion.
 * - Preparation states (raw, boiled, steamed, baked, cooked, roasted) are strictly enforced
 *   and are NEVER treated as interchangeable.
 * - `explicitPrepNames` lists only aliases that explicitly and unambiguously state the
 *   preparation method; generic names (e.g., 'banana', 'apple', '大燕麥片') require an
 *   explicitly selected cookingMethod to match.
 */

export type PreparationState = 'raw' | 'boiled' | 'steamed' | 'baked' | 'cooked' | 'roasted';

export interface NutritionReferenceEntry {
  id: string;
  cnfFoodCode: number;
  cnfNutrientCode: 291;
  officialDescription: string;
  names: string[];
  explicitPrepNames: string[];
  fiberPer100g: number;
  unit: 'g';
  preparation: PreparationState;
  ediblePortionNote: string;
  source: 'Canadian Nutrient File (CNF 2026)';
  confidence: 'high';
}

export const NUTRITION_REFERENCE_META = {
  source: 'Health Canada — Canadian Nutrient File (CNF) 2026',
  nutrientCode: 291,
  nutrientName: 'Fibre, total dietary',
  licence: 'Open Government Licence – Canada',
  attribution:
    'Contains information licensed under the Open Government Licence – Canada — Health Canada, Canadian Nutrient File 2026.',
  entryCount: 9,
} as const;

export const NUTRITION_REFERENCE_DB: ReadonlyArray<NutritionReferenceEntry> = [
  {
    id: 'broccoli-raw',
    cnfFoodCode: 2374,
    cnfNutrientCode: 291,
    officialDescription: 'Broccoli, raw',
    names: ['broccoli raw', 'raw broccoli', '生西蘭花', '生花椰菜', '生綠花椰菜'],
    explicitPrepNames: ['broccoli raw', 'raw broccoli', '生西蘭花', '生花椰菜', '生綠花椰菜'],
    fiberPer100g: 2.4,
    unit: 'g',
    preparation: 'raw',
    ediblePortionNote: 'Per 100 g edible portion',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'broccoli-boiled',
    cnfFoodCode: 2480,
    cnfNutrientCode: 291,
    officialDescription: 'Broccoli, boiled, drained, with salt',
    names: [
      'broccoli boiled',
      'boiled broccoli',
      '水煮西蘭花',
      '水煮花椰菜',
      '水煮綠花椰菜',
      '燙花椰菜',
    ],
    explicitPrepNames: [
      'broccoli boiled',
      'boiled broccoli',
      '水煮西蘭花',
      '水煮花椰菜',
      '水煮綠花椰菜',
      '燙花椰菜',
    ],
    fiberPer100g: 2.4,
    unit: 'g',
    preparation: 'boiled',
    ediblePortionNote: 'Per 100 g edible portion',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'sweet-potato-boiled',
    cnfFoodCode: 2242,
    cnfNutrientCode: 291,
    officialDescription: 'Sweet potato, boiled without skin',
    names: ['sweet potato boiled', 'boiled sweet potato', '水煮地瓜', '水煮番薯'],
    explicitPrepNames: ['sweet potato boiled', 'boiled sweet potato', '水煮地瓜', '水煮番薯'],
    fiberPer100g: 2.5,
    unit: 'g',
    preparation: 'boiled',
    ediblePortionNote: 'Per 100 g edible portion, without skin',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'sweet-potato-baked',
    cnfFoodCode: 2241,
    cnfNutrientCode: 291,
    officialDescription: 'Sweet potato, baked, skin removed after baking',
    names: ['sweet potato baked', 'baked sweet potato', '烤地瓜', '烤番薯', '焗番薯'],
    explicitPrepNames: ['sweet potato baked', 'baked sweet potato', '烤地瓜', '烤番薯', '焗番薯'],
    fiberPer100g: 3.3,
    unit: 'g',
    preparation: 'baked',
    ediblePortionNote: 'Per 100 g edible portion, skin removed after baking',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'oats-dry',
    cnfFoodCode: 4421,
    cnfNutrientCode: 291,
    officialDescription: 'Grains, oats, dry',
    names: ['oats dry', 'dry oats', 'rolled oats', '大燕麥片', '生燕麥片', '乾燕麥'],
    explicitPrepNames: ['oats dry', 'dry oats', '生燕麥片', '乾燕麥'],
    fiberPer100g: 10.6,
    unit: 'g',
    preparation: 'raw',
    ediblePortionNote: 'Per 100 g dry edible portion',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'quinoa-cooked',
    cnfFoodCode: 5917,
    cnfNutrientCode: 291,
    officialDescription: 'Grains, quinoa, cooked',
    names: ['quinoa cooked', 'cooked quinoa', '熟藜麥', '煮藜麥', '藜麥飯'],
    explicitPrepNames: ['quinoa cooked', 'cooked quinoa', '熟藜麥', '煮藜麥'],
    fiberPer100g: 2.8,
    unit: 'g',
    preparation: 'cooked',
    ediblePortionNote: 'Per 100 g cooked edible portion',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'banana-raw',
    cnfFoodCode: 1704,
    cnfNutrientCode: 291,
    officialDescription: 'Banana, raw',
    names: ['banana', 'banana raw', 'raw banana', '香蕉'],
    explicitPrepNames: ['banana raw', 'raw banana'],
    fiberPer100g: 1.7,
    unit: 'g',
    preparation: 'raw',
    ediblePortionNote: 'Per 100 g edible portion',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'apple-raw',
    cnfFoodCode: 1696,
    cnfNutrientCode: 291,
    officialDescription: 'Apple, raw, with skin',
    names: ['apple', 'apple raw', 'raw apple', '蘋果', '連皮蘋果'],
    explicitPrepNames: ['apple raw', 'raw apple'],
    fiberPer100g: 1.9,
    unit: 'g',
    preparation: 'raw',
    ediblePortionNote: 'Per 100 g edible portion, with skin',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
  {
    id: 'chicken-breast-roasted',
    cnfFoodCode: 842,
    cnfNutrientCode: 291,
    officialDescription: 'Chicken, broiler, breast, meat, roasted',
    names: ['chicken breast roasted', 'roasted chicken breast', '烤雞胸肉', '烤雞胸'],
    explicitPrepNames: ['chicken breast roasted', 'roasted chicken breast', '烤雞胸肉', '烤雞胸'],
    fiberPer100g: 0.0,
    unit: 'g',
    preparation: 'roasted',
    ediblePortionNote: 'Per 100 g edible portion, meat only (genuine 0 g fibre)',
    source: 'Canadian Nutrient File (CNF 2026)',
    confidence: 'high',
  },
];
