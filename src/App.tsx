import React, { useState, useEffect, useContext, createContext, useMemo, useRef } from 'react';
import {
  Home,
  Utensils,
  Activity,
  Calendar,
  TrendingUp,
  Settings,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Plus,
  Minus,
  Scale,
  Download,
  Upload,
  X,
  Check,
  Sparkles,
  Database,
  Share2,
  Calculator,
  Info,
  Flame,
  Footprints,
  Trash2,
  AlertCircle,
  Heart,
  Camera,
  Edit3,
  CheckSquare,
  Square,
  ChefHat,
  Loader2,
  Sunrise,
  Sun,
  Moon,
  Cookie,
  Coffee,
  FileSpreadsheet,
  Clock,
  Zap,
  ShieldCheck
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  Cell,
  PieChart,
  Pie,
  ComposedChart,
  LineChart,
  Line,
  CartesianGrid
} from 'recharts';
import {
  estimateFibreFromReference,
  FIBER_SOURCE_LABELS,
  isValidFiberConfidence,
  isValidFiberSource,
  type FiberConfidence,
  type FiberSource,
} from './utils/fibreEstimation';

// ============================================================================
// 1. TIMEZONE & DATE UTILITIES (Strict America/Toronto Local Date)
// ============================================================================
const APP_TIMEZONE = 'America/Toronto';
const DEFAULT_USER_ID = 'local_user_001';

/**
 * Returns YYYY-MM-DD strictly in America/Toronto timezone.
 */
function getTorontoDateStr(dateObj = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);
}

/**
 * Returns HH:MM (24-hour) strictly in America/Toronto timezone.
 */
function getTorontoTimeStr(dateObj = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dateObj);
  const hh = parts.find((p) => p.type === 'hour')?.value || '08';
  const mm = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${hh === '24' ? '00' : hh}:${mm}`;
}

/**
 * Validates HH:MM 24-hour time string.
 */
function isValidTimeStr(timeStr: unknown): timeStr is string {
  if (typeof timeStr !== 'string' || !/^\d{2}:\d{2}$/.test(timeStr)) return false;
  const [h, m] = timeStr.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

/**
 * Shifts a YYYY-MM-DD string by deltaDays safely without local timezone drift.
 */
function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Returns exact calendar day difference (dateB - dateA) without DST drift.
 */
function daysBetweenDateStr(dateA, dateB) {
  const [y1, m1, d1] = dateA.split('-').map(Number);
  const [y2, m2, d2] = dateB.split('-').map(Number);
  const utcA = Date.UTC(y1, m1 - 1, d1);
  const utcB = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utcB - utcA) / 86400000);
}

/**
 * Returns the Monday (YYYY-MM-DD) of the Monday–Sunday week containing dateStr.
 */
function getMondayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const day = utcDate.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return shiftDateStr(dateStr, diffToMonday);
}

/**
 * Returns the Sunday (YYYY-MM-DD) of the week starting on weekStartDate (Monday).
 */
function getSundayOfWeek(weekStartDate) {
  return shiftDateStr(weekStartDate, 6);
}

/**
 * Returns the 7 YYYY-MM-DD dates (Mon–Sun) for the week starting on weekStartDate.
 */
function getWeekDates(weekStartDate) {
  return Array.from({ length: 7 }, (_, i) => shiftDateStr(weekStartDate, i));
}

/**
 * Formats YYYY-MM-DD into Traditional Chinese display with weekday.
 */
function formatDisplayDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const weekdays = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
  const wd = weekdays[utcDate.getUTCDay()];
  return `${y}年${m}月${d}日 (${wd})`;
}

/**
 * Generates a unique ID for records.
 */
function generateId(prefix = 'rec') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Validates that a string is a real calendar date in YYYY-MM-DD format
 * (e.g., rejects 2026-02-30 or 2026-13-01).
 */
function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Strictly parses a required finite number without silently converting invalid inputs to 0.
 */
function parseStrictFiniteNumber(value, fieldLabel, { min = -Infinity, allowZero = true } = {}) {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') {
    throw new Error(`${fieldLabel} 不可為空，必須為有效數字。`);
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error(`${fieldLabel} 必須為有效有限數字（不可為 NaN 或 Infinity）。`);
  }
  if (num < min || (!allowZero && num === 0)) {
    throw new Error(
      allowZero ? `${fieldLabel} 不可小於 ${min}。` : `${fieldLabel} 必須大於 ${min}。`
    );
  }
  return num;
}

/**
 * Strictly parses an optional finite number (null/undefined/'' allowed -> null).
 */
function parseOptionalFiniteNumber(value, fieldLabel, { min = -Infinity } = {}) {
  if (value === '' || value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  if (typeof value === 'boolean') {
    throw new Error(`${fieldLabel} 格式無效，必須為數字或空值。`);
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error(`${fieldLabel} 必須為有效有限數字。`);
  }
  if (num < min) {
    throw new Error(`${fieldLabel} 不可小於 ${min}。`);
  }
  return num;
}

/**
 * Unified domain validator for weight and optional body measurements.
 * Used consistently across HomeTab, TrendsTab, IndexedDBRepository.upsertWeightRecord,
 * and IndexedDBRepository.importAllData.
 * - Weight: 20–200 kg (required)
 * - Body fat: 1–70% (optional; blank/whitespace -> null)
 * - Waist: >= 30 cm (optional; blank/whitespace -> null)
 * - Hip: >= 30 cm (optional; blank/whitespace -> null)
 */
function validateWeightMeasurementFields(record, prefix = '') {
  const label = (name) => (prefix ? `${prefix}.${name}` : name);
  const weightKg = parseStrictFiniteNumber(record?.weightKg, label('體重 (kg)'), {
    min: 20,
    allowZero: false,
  });
  if (weightKg > 200) {
    throw new Error(`${label('體重 (kg)')} 必須介於 20 至 200 kg 之間。`);
  }

  const bodyFatPct = parseOptionalFiniteNumber(record?.bodyFatPct, label('體脂率 (%)'), {
    min: 1,
  });
  if (bodyFatPct !== null && bodyFatPct > 70) {
    throw new Error(`${label('體脂率 (%)')} 必須介於 1 至 70% 之間。`);
  }

  const waistCm = parseOptionalFiniteNumber(record?.waistCm, label('腰圍 (cm)'), { min: 30 });
  const hipCm = parseOptionalFiniteNumber(record?.hipCm, label('臀圍 (cm)'), { min: 30 });

  return { weightKg, bodyFatPct, waistCm, hipCm };
}

// ============================================================================
// 2. NUTRITION CALCULATOR (Mifflin-St Jeor — Gentle, Sustainable Deficit)
// ============================================================================
function calculateNutritionTargets({
  age,
  biologicalSex,
  heightCm,
  weightKg,
  activityMultiplier = 1.44,
}) {
  const w = Number(weightKg) || 49.5;
  const h = Number(heightCm) || 158;
  const a = Number(age) || 28;
  const sexOffset = biologicalSex === 'male' ? 5 : -161;

  // Mifflin-St Jeor BMR
  const bmrRaw = 10 * w + 6.25 * h - 5 * a + sexOffset;
  const bmrKcal = Math.round(bmrRaw);

  // Estimated TDEE based on sedentary office job + 3–5 weekly workouts
  const tdeeKcal = Math.round(bmrRaw * activityMultiplier);

  // Gentle deficit (~200 kcal below TDEE) to protect metabolism, hormones & satiety
  const targetCalories = Math.max(bmrKcal + 150, Math.round((tdeeKcal - 200) / 10) * 10);
  const minCalories = targetCalories - 50;
  const maxCalories = targetCalories + 50;

  // Macro distribution: ~1.9g/kg protein, ~29% fat, remaining carbs
  const targetProteinG = Math.round(w * 1.92);
  const targetFatG = Math.round((targetCalories * 0.29) / 9);
  const remainingCarbsKcal = Math.max(0, targetCalories - targetProteinG * 4 - targetFatG * 9);
  const targetCarbsG = Math.round(remainingCarbsKcal / 4);

  return {
    bmrKcal,
    tdeeKcal,
    targetCalories,
    calorieRangeMin: minCalories,
    calorieRangeMax: maxCalories,
    targetProteinG,
    targetFatG,
    targetCarbsG,
    targetFiberG: 24,
    targetSodiumMg: 2000,
    targetWaterMl: 2000,
  };
}

// ============================================================================
// 3. INITIAL DEFAULT PROFILE (Strictly No Fake Activity or Cycle Assumptions)
// ============================================================================
function createDefaultProfile() {
  const now = new Date().toISOString();
  return {
    id: 'profile_main',
    userId: DEFAULT_USER_ID,
    date: getTorontoDateStr(),
    age: 28,
    biologicalSex: 'female',
    heightCm: 158,
    referenceWeightKg: 49.5, // 49–50 kg reference
    weightRangeNote: '49–50 kg',
    targetWeightKg: 48,
    maintenanceMinKg: 48,
    maintenanceMaxKg: 49,
    targetDate: '2026-12-31',
    jobType: '久坐辦公室工作為主',
    exerciseHabits:
      '每週 1–2 次步行/跑步機（Incline 14%, 2.7–2.8 mph, 45–60 分鐘）＋ 每週 2–3 次 Dumbbell / Strength Training Fitness Class',
    activityMultiplier: 1.44,
    // Calculated Defaults (Mifflin-St Jeor)
    bmrKcal: 1182,
    tdeeKcal: 1700,
    calorieRangeMin: 1450,
    calorieRangeMax: 1550,
    targetCalories: 1500,
    targetProteinG: 95,
    targetFatG: 48,
    targetCarbsG: 172,
    targetFiberG: 24,
    targetSodiumMg: 2000,
    targetWaterMl: 2000,
    favoriteFoods: ['雞胸肉', '鮭魚', '希臘乳酪', '水煮蛋', '蝦仁', '毛豆', '地瓜'],
    favoriteMealTemplates: [],
    // Apple Watch baselines strictly left null until user enters real data
    avgSteps: null,
    avgRestingEnergy: null,
    avgActiveEnergy: null,
    // Menstrual cycle length strictly left null (never assume 28 days)
    avgCycleLengthDays: null,
    timezone: APP_TIMEZONE,
    createdAt: now,
    updatedAt: now,
  };
}

function createEmptyDailySummary(dateStr) {
  const now = new Date().toISOString();
  return {
    id: `summary_${dateStr}`,
    userId: DEFAULT_USER_ID,
    date: dateStr,
    totalCaloriesIn: 0,
    totalProteinG: 0,
    totalFatG: 0,
    totalCarbsG: 0,
    totalFiberG: 0,
    totalSodiumMg: 0,
    waterMl: 0,
    // Apple Watch / Activity fields strictly null until entered/imported
    steps: null,
    restingEnergyKcal: null,
    activeEnergyKcal: null,
    totalEnergyBurnedKcal: null,
    energyBalanceKcal: null,
    exerciseMinutes: null,
    appleHealthSource: null,
    appleHealthSyncedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

// ============================================================================
// 3B. TYPESCRIPT DOMAIN INTERFACES (Preserving Exact DB_VERSION = 6 Schemas)
// ============================================================================
interface MealTemplateIngredient {
  name: string;
  brand: string;
  portionValue: number;
  portionUnit: string;
  cookingMethod: string;
  calories: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fiberG: number;
  fiberSource?: FiberSource;
  fiberConfidence?: FiberConfidence;
  fiberUpdatedAt?: string;
  sodiumMg: number;
  oilAddedG: number;
  seasonings: string;
  riskTags: string[];
}

interface MealTemplate {
  id: string;
  name: string;
  defaultMealType: string;
  ingredients: MealTemplateIngredient[];
  createdAt: string;
  updatedAt: string;
}

interface UserProfile {
  id: string;
  userId: string;
  date?: string;
  age: number;
  biologicalSex: string;
  heightCm: number;
  referenceWeightKg: number;
  weightRangeNote?: string;
  targetWeightKg: number;
  maintenanceMinKg?: number;
  maintenanceMaxKg?: number;
  targetDate?: string;
  jobType?: string;
  exerciseHabits?: string;
  activityMultiplier?: number;
  bmrKcal?: number;
  tdeeKcal?: number;
  calorieRangeMin?: number;
  calorieRangeMax?: number;
  targetCalories: number;
  targetProteinG: number;
  targetFatG: number;
  targetCarbsG: number;
  targetFiberG: number;
  targetSodiumMg: number;
  targetWaterMl: number;
  favoriteFoods: string[];
  favoriteMealTemplates: MealTemplate[];
  avgSteps: number | null;
  avgRestingEnergy: number | null;
  avgActiveEnergy: number | null;
  avgCycleLengthDays: number | null;
  timezone?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

interface DailySummary {
  id: string;
  userId: string;
  date: string;
  totalCaloriesIn: number;
  totalProteinG: number;
  totalFatG: number;
  totalCarbsG: number;
  totalFiberG: number;
  totalSodiumMg: number;
  waterMl: number;
  steps: number | null;
  restingEnergyKcal: number | null;
  activeEnergyKcal: number | null;
  totalEnergyBurnedKcal: number | null;
  energyBalanceKcal: number | null;
  exerciseMinutes: number | null;
  appleHealthSource: string | null;
  appleHealthSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface WeightRecord {
  id: string;
  userId: string;
  date: string;
  weightKg: number;
  bodyFatPct: number | null;
  waistCm: number | null;
  hipCm: number | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

interface WaterLog {
  id: string;
  userId: string;
  date: string;
  amountMl: number;
  createdAt: string;
  updatedAt: string;
}

interface FoodItem {
  id: string;
  userId: string;
  date: string;
  mealType: string;
  name: string;
  brand?: string;
  isIncluded: boolean;
  portionValue: number;
  portionUnit: string;
  cookingMethod: string;
  seasonings?: string;
  calories: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fiberG: number;
  fiberSource?: FiberSource;
  fiberConfidence?: FiberConfidence;
  fiberUpdatedAt?: string;
  sodiumMg: number;
  oilAddedG: number;
  riskTags: string[];
  photoDataUrl?: string | null;
  isEstimated?: boolean;
  uncertaintyNote?: string;
  createdAt: string;
  updatedAt: string;
}

interface ActivityRecord {
  id: string;
  userId: string;
  date: string;
  startTime?: string;
  workoutType: string;
  durationMin: number;
  distanceKm: number | null;
  inclinePct: number | null;
  speedMph: number | null;
  activeCaloriesKcal: number | null;
  countedInAppleHealth: boolean;
  source?: string;
  importedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

interface AppleHealthDaily {
  id: string;
  userId: string;
  date: string;
  steps: number | null;
  restingEnergyKcal: number | null;
  activeEnergyKcal: number | null;
  totalEnergyBurnedKcal: number | null;
  exerciseMinutes: number | null;
  source: string;
  sourceDetails: string[];
  sourceBreakdown: Record<string, any> | null;
  importedAt?: string;
  importHash?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CycleRecord {
  id: string;
  userId: string;
  startDate: string;
  endDate: string | null;
  flowIntensity: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

interface DailySymptom {
  id: string;
  userId: string;
  date: string;
  bloating: number | null;
  waterRetention: number | null;
  constipation: number | null;
  breastTenderness: number | null;
  fatigue: number | null;
  mood: number | null;
  sleepHours: number | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

interface WeeklyReview {
  id: string;
  userId: string;
  weekStartDate: string;
  weekEndDate: string;
  cycleTrackingConfirmedComplete: boolean;
  checkIn: any;
  actionPlan: any[];
  snapshot: any;
  generatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type BristolStoolType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface BowelMovement {
  id: string;
  userId: string;
  date: string;
  time: string;
  timestamp: number;
  bristolType: BristolStoolType | null;
  stoolColor: string | null;
  symptoms: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

interface BowelDailyAnalysisResult {
  dailySummary: string;
  stoolHealthAssessment: string;
  possibleFactors: string;
  practicalSuggestions: string[];
  warningSigns: {
    hasWarning: boolean;
    severity: 'none' | 'attention' | 'urgent';
    message: string;
    items: string[];
  };
  overallAssessment: {
    looksNormal: string;
    deservesAttention: string;
    monitorNextDays: string;
  };
}

interface BowelDailyAnalysis {
  id: string;
  userId: string;
  date: string;
  analysis: BowelDailyAnalysisResult;
  generatedAt: string;
  recordFingerprint: string;
  status: 'current' | 'outdated';
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 4. DATA ACCESS LAYER (DAL) — IndexedDB Implementation (Supabase-Ready)
// ============================================================================
const DB_NAME = 'FatLossDashboardDB';
const DB_VERSION = 6;
const STORES = {
  PROFILE: 'profile',
  DAILY_SUMMARIES: 'daily_summaries',
  WEIGHT_RECORDS: 'weight_records',
  WATER_LOGS: 'water_logs',
  FOOD_ITEMS: 'food_items',
  ACTIVITY_RECORDS: 'activity_records',
  APPLE_HEALTH_DAILY: 'apple_health_daily',
  CYCLE_RECORDS: 'cycle_records',
  DAILY_SYMPTOMS: 'daily_symptoms',
  WEEKLY_REVIEWS: 'weekly_reviews',
  BOWEL_MOVEMENTS: 'bowel_movements',
  BOWEL_DAILY_ANALYSES: 'bowel_daily_analyses',
};

class IndexedDBRepository {
  private dbPromise: Promise<IDBDatabase> | null;

  constructor() {
    this.dbPromise = null;
  }

  openDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('此瀏覽器不支援 IndexedDB'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORES.PROFILE)) {
          db.createObjectStore(STORES.PROFILE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.DAILY_SUMMARIES)) {
          db.createObjectStore(STORES.DAILY_SUMMARIES, { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains(STORES.WEIGHT_RECORDS)) {
          db.createObjectStore(STORES.WEIGHT_RECORDS, { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains(STORES.WATER_LOGS)) {
          const waterStore = db.createObjectStore(STORES.WATER_LOGS, { keyPath: 'id' });
          waterStore.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.FOOD_ITEMS)) {
          const foodStore = db.createObjectStore(STORES.FOOD_ITEMS, { keyPath: 'id' });
          foodStore.createIndex('date', 'date', { unique: false });
        }
        // Phase 3 migration (v2 -> v3): add activity_records & apple_health_daily without touching existing stores
        if (!db.objectStoreNames.contains(STORES.ACTIVITY_RECORDS)) {
          const activityStore = db.createObjectStore(STORES.ACTIVITY_RECORDS, { keyPath: 'id' });
          activityStore.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.APPLE_HEALTH_DAILY)) {
          db.createObjectStore(STORES.APPLE_HEALTH_DAILY, { keyPath: 'date' });
        }
        // Phase 4 migration (v3 -> v4): add cycle_records & daily_symptoms without modifying existing 7 stores
        if (!db.objectStoreNames.contains(STORES.CYCLE_RECORDS)) {
          const cycleStore = db.createObjectStore(STORES.CYCLE_RECORDS, { keyPath: 'id' });
          cycleStore.createIndex('startDate', 'startDate', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.DAILY_SYMPTOMS)) {
          db.createObjectStore(STORES.DAILY_SYMPTOMS, { keyPath: 'date' });
        }
        // Phase 6 migration (v4 -> v5): add weekly_reviews (keyPath: weekStartDate) without modifying existing 9 stores
        if (!db.objectStoreNames.contains(STORES.WEEKLY_REVIEWS)) {
          db.createObjectStore(STORES.WEEKLY_REVIEWS, { keyPath: 'weekStartDate' });
        }
        // Bowel Movement Tracker migration (v5 -> v6): add bowel_movements & bowel_daily_analyses without touching existing 10 stores
        if (!db.objectStoreNames.contains(STORES.BOWEL_MOVEMENTS)) {
          const bowelStore = db.createObjectStore(STORES.BOWEL_MOVEMENTS, { keyPath: 'id' });
          bowelStore.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.BOWEL_DAILY_ANALYSES)) {
          db.createObjectStore(STORES.BOWEL_DAILY_ANALYSES, { keyPath: 'date' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.dbPromise;
  }

  async _tx<T = any>(
    storeName: string,
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T> | void
  ): Promise<T> {
    const db = await this.openDB();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result: T;
      let settled = false;
      const fail = (err: any) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('IndexedDB transaction failed'));
        }
      };
      let req: IDBRequest<T> | void;
      try {
        req = operation(store);
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // ignore abort error
        }
        fail(err);
        return;
      }
      if (req) {
        req.onsuccess = () => {
          result = req.result;
        };
        req.onerror = () => fail(req.error);
      }
      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('IndexedDB transaction aborted'));
    });
  }

  async getProfile(): Promise<UserProfile> {
    const existing = await this._tx<UserProfile | undefined>(STORES.PROFILE, 'readonly', (s) => s.get('profile_main'));
    if (existing) return existing;
    const defaultProfile = createDefaultProfile();
    await this.saveProfile(defaultProfile);
    return defaultProfile;
  }

  async saveProfile(profile) {
    const now = new Date().toISOString();
    const record = {
      ...profile,
      id: 'profile_main',
      userId: profile.userId || DEFAULT_USER_ID,
      updatedAt: now,
      createdAt: profile.createdAt || now,
    };
    await this._tx(STORES.PROFILE, 'readwrite', (s) => s.put(record));
    return record;
  }

  async getDailySummary(dateStr: string): Promise<DailySummary> {
    const existing = await this._tx<DailySummary | undefined>(STORES.DAILY_SUMMARIES, 'readonly', (s) => s.get(dateStr));
    return existing || createEmptyDailySummary(dateStr);
  }

  async saveDailySummary(summary) {
    const now = new Date().toISOString();
    const record = {
      ...summary,
      id: summary.id || `summary_${summary.date}`,
      userId: summary.userId || DEFAULT_USER_ID,
      updatedAt: now,
      createdAt: summary.createdAt || now,
    };
    await this._tx(STORES.DAILY_SUMMARIES, 'readwrite', (s) => s.put(record));
    return record;
  }

  async getAllDailySummaries(): Promise<DailySummary[]> {
    const list = await this._tx<DailySummary[]>(STORES.DAILY_SUMMARIES, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => a.date.localeCompare(b.date));
  }

  async getWeightRecords(): Promise<WeightRecord[]> {
    const list = await this._tx<WeightRecord[]>(STORES.WEIGHT_RECORDS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => b.date.localeCompare(a.date));
  }

  async upsertWeightRecord(record) {
    if (!record || !isValidCalendarDate(record.date)) {
      throw new Error('請輸入有效的體重紀錄日期 (YYYY-MM-DD)。');
    }
    const torontoToday = getTorontoDateStr();
    if (record.date > torontoToday) {
      throw new Error(
        `體重紀錄日期不可晚於今日 (${torontoToday})；僅能記錄截至今日的實際量測數據。`
      );
    }
    const { weightKg, bodyFatPct, waistCm, hipCm } = validateWeightMeasurementFields(record);

    const now = new Date().toISOString();
    const existing = await this._tx<WeightRecord | undefined>(STORES.WEIGHT_RECORDS, 'readonly', (s) => s.get(record.date));
    const finalRecord = {
      id: existing?.id || generateId('wt'),
      userId: DEFAULT_USER_ID,
      date: record.date,
      weightKg,
      bodyFatPct,
      waistCm,
      hipCm,
      notes: record.notes ? String(record.notes).trim() : '',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await this._tx(STORES.WEIGHT_RECORDS, 'readwrite', (s) => s.put(finalRecord));
    return finalRecord;
  }

  async deleteWeightRecord(dateStr) {
    await this._tx(STORES.WEIGHT_RECORDS, 'readwrite', (s) => s.delete(dateStr));
  }

  async addWaterLog({ date, amountMl }): Promise<{ log: WaterLog | null; summary: DailySummary }> {
    const delta = Number(amountMl);
    if (!Number.isFinite(delta) || delta === 0) {
      const current = await this.getDailySummary(date);
      return { log: null, summary: current };
    }

    const db = await this.openDB();
    return new Promise<{ log: WaterLog | null; summary: DailySummary }>((resolve, reject) => {
      const tx = db.transaction([STORES.WATER_LOGS, STORES.DAILY_SUMMARIES], 'readwrite');
      const summaryStore = tx.objectStore(STORES.DAILY_SUMMARIES);
      const waterStore = tx.objectStore(STORES.WATER_LOGS);

      let resultLog = null;
      let resultSummary = null;
      let settled = false;

      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('儲存飲水紀錄失敗'));
        }
      };

      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve({ log: resultLog, summary: resultSummary });
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('飲水紀錄交易已中止'));

      const getReq = summaryStore.get(date);
      getReq.onerror = () => fail(getReq.error);
      getReq.onsuccess = () => {
        try {
          const current = getReq.result || createEmptyDailySummary(date);
          const currentWater = Number(current.waterMl) || 0;
          const updatedWater = Math.max(0, currentWater + delta);
          const effectiveDelta = updatedWater - currentWater;

          if (effectiveDelta === 0) {
            resultLog = null;
            resultSummary = current;
            return;
          }

          const now = new Date().toISOString();
          resultLog = {
            id: generateId('water'),
            userId: DEFAULT_USER_ID,
            date,
            amountMl: effectiveDelta,
            createdAt: now,
            updatedAt: now,
          };
          resultSummary = {
            ...current,
            id: current.id || `summary_${date}`,
            userId: current.userId || DEFAULT_USER_ID,
            date,
            waterMl: updatedWater,
            createdAt: current.createdAt || now,
            updatedAt: now,
          };

          waterStore.put(resultLog);
          summaryStore.put(resultSummary);
        } catch (err) {
          try {
            tx.abort();
          } catch {
            // ignore abort error
          }
          fail(err);
        }
      };
    });
  }

  async getWaterLogsByDate(dateStr: string): Promise<WaterLog[]> {
    const db = await this.openDB();
    return new Promise<WaterLog[]>((resolve, reject) => {
      const tx = db.transaction(STORES.WATER_LOGS, 'readonly');
      const index = tx.objectStore(STORES.WATER_LOGS).index('date');
      const req = index.getAll(dateStr);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async getAllWaterLogs(): Promise<WaterLog[]> {
    const list = await this._tx<WaterLog[]>(STORES.WATER_LOGS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }

  async deleteWaterLog(id: string, dateStr: string): Promise<{ summary: DailySummary }> {
    const db = await this.openDB();
    return new Promise<{ summary: DailySummary }>((resolve, reject) => {
      const tx = db.transaction([STORES.WATER_LOGS, STORES.DAILY_SUMMARIES], 'readwrite');
      const waterStore = tx.objectStore(STORES.WATER_LOGS);
      const summaryStore = tx.objectStore(STORES.DAILY_SUMMARIES);

      let resultSummary: DailySummary | null = null;
      let settled = false;
      const fail = (err: unknown) => {
        if (!settled) {
          settled = true;
          try {
            tx.abort();
          } catch {
            // ignore
          }
          reject(err instanceof Error ? err : new Error('刪除飲水紀錄失敗'));
        }
      };

      tx.oncomplete = () => {
        if (!settled && resultSummary) {
          settled = true;
          resolve({ summary: resultSummary });
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('刪除飲水紀錄交易已中止'));

      const delReq = waterStore.delete(id);
      delReq.onerror = () => fail(delReq.error);
      delReq.onsuccess = () => {
        const logsReq = waterStore.index('date').getAll(dateStr);
        const sumReq = summaryStore.get(dateStr);
        let logsDone = false;
        let sumDone = false;
        let logsList: WaterLog[] = [];
        let existingSum: DailySummary | null = null;

        const finish = () => {
          if (!logsDone || !sumDone) return;
          const totalWater = Math.max(
            0,
            logsList.reduce((acc, item) => acc + (Number(item.amountMl) || 0), 0)
          );
          const now = new Date().toISOString();
          const base = existingSum || createEmptyDailySummary(dateStr);
          resultSummary = {
            ...base,
            id: base.id || `summary_${dateStr}`,
            userId: base.userId || DEFAULT_USER_ID,
            date: dateStr,
            waterMl: Math.round(totalWater),
            createdAt: base.createdAt || now,
            updatedAt: now,
          };
          const putReq = summaryStore.put(resultSummary);
          putReq.onerror = () => fail(putReq.error);
        };

        logsReq.onerror = () => fail(logsReq.error);
        logsReq.onsuccess = () => {
          logsList = (logsReq.result as WaterLog[]) || [];
          logsDone = true;
          finish();
        };
        sumReq.onerror = () => fail(sumReq.error);
        sumReq.onsuccess = () => {
          existingSum = (sumReq.result as DailySummary | undefined) || null;
          sumDone = true;
          finish();
        };
      };
    });
  }

  // --- Phase 2: Food Items DAL & Central Recalculation ---
  async getAllFoodItems(): Promise<FoodItem[]> {
    const list = await this._tx<FoodItem[]>(STORES.FOOD_ITEMS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }

  async getFoodItemsByDate(dateStr: string): Promise<FoodItem[]> {
    const db = await this.openDB();
    return new Promise<FoodItem[]>((resolve, reject) => {
      const tx = db.transaction(STORES.FOOD_ITEMS, 'readonly');
      const index = tx.objectStore(STORES.FOOD_ITEMS).index('date');
      const req = index.getAll(dateStr);
      req.onsuccess = () => {
        const res = (req.result || []).sort((a, b) =>
          (a.createdAt || '').localeCompare(b.createdAt || '')
        );
        resolve(res);
      };
      req.onerror = () => reject(req.error);
    });
  }

  _buildRecalculatedSummary(existing, items, dateStr, now) {
    const base = existing || createEmptyDailySummary(dateStr);
    const included = (items || []).filter((item) => item.isIncluded !== false);
    const totals = included.reduce(
      (acc, item) => ({
        calories: acc.calories + (Number(item.calories) || 0),
        protein: acc.protein + (Number(item.proteinG) || 0),
        fat: acc.fat + (Number(item.fatG) || 0),
        carbs: acc.carbs + (Number(item.carbsG) || 0),
        fiber: acc.fiber + (item.fiberSource === 'unknown' ? 0 : Number(item.fiberG) || 0),
        sodium: acc.sodium + (Number(item.sodiumMg) || 0),
      }),
      { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sodium: 0 }
    );

    const totalCaloriesIn = Math.round(totals.calories);
    const energyBalanceKcal =
      base.totalEnergyBurnedKcal != null
        ? Math.round(totalCaloriesIn - base.totalEnergyBurnedKcal)
        : null;

    return {
      ...base,
      id: base.id || `summary_${dateStr}`,
      userId: base.userId || DEFAULT_USER_ID,
      date: dateStr,
      totalCaloriesIn,
      totalProteinG: Math.round(totals.protein * 10) / 10,
      totalFatG: Math.round(totals.fat * 10) / 10,
      totalCarbsG: Math.round(totals.carbs * 10) / 10,
      totalFiberG: Math.round(totals.fiber * 10) / 10,
      totalSodiumMg: Math.round(totals.sodium),
      energyBalanceKcal,
      createdAt: base.createdAt || now,
      updatedAt: now,
    };
  }

  async _mutateFoodAndRecalculate(dateStr: string, mutateFn: any): Promise<DailySummary> {
    const db = await this.openDB();
    return new Promise<DailySummary>((resolve, reject) => {
      const tx = db.transaction([STORES.FOOD_ITEMS, STORES.DAILY_SUMMARIES], 'readwrite');
      const foodStore = tx.objectStore(STORES.FOOD_ITEMS);
      const summaryStore = tx.objectStore(STORES.DAILY_SUMMARIES);

      let savedSummary = null;
      let settled = false;

      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('飲食紀錄交易失敗'));
        }
      };

      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(savedSummary);
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('飲食紀錄交易已中止'));

      const runRecalc = () => {
        const itemsReq = foodStore.index('date').getAll(dateStr);
        const summaryReq = summaryStore.get(dateStr);
        let itemsDone = false;
        let summaryDone = false;
        let itemsList = [];
        let existingSummary = null;

        const maybeFinish = () => {
          if (!itemsDone || !summaryDone) return;
          try {
            const now = new Date().toISOString();
            savedSummary = this._buildRecalculatedSummary(existingSummary, itemsList, dateStr, now);
            summaryStore.put(savedSummary);
          } catch (err) {
            try {
              tx.abort();
            } catch {
              // ignore abort error
            }
            fail(err);
          }
        };

        itemsReq.onerror = () => fail(itemsReq.error);
        itemsReq.onsuccess = () => {
          itemsList = itemsReq.result || [];
          itemsDone = true;
          maybeFinish();
        };

        summaryReq.onerror = () => fail(summaryReq.error);
        summaryReq.onsuccess = () => {
          existingSummary = summaryReq.result || null;
          summaryDone = true;
          maybeFinish();
        };
      };

      try {
        const mutateReq = mutateFn ? mutateFn(foodStore) : null;
        if (mutateReq) {
          mutateReq.onerror = () => fail(mutateReq.error);
          mutateReq.onsuccess = () => runRecalc();
        } else {
          runRecalc();
        }
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // ignore abort error
        }
        fail(err);
      }
    });
  }

  async recalculateDailySummary(dateStr) {
    return this._mutateFoodAndRecalculate(dateStr, null);
  }

  async upsertFoodItem(item) {
    const now = new Date().toISOString();
    const record = {
      ...item,
      id: item.id || generateId('food'),
      userId: item.userId || DEFAULT_USER_ID,
      isIncluded: item.isIncluded !== false,
      portionValue: parseStrictFiniteNumber(item.portionValue, '份量', { min: 0, allowZero: false }),
      calories: parseStrictFiniteNumber(item.calories, '熱量', { min: 0 }),
      proteinG: parseStrictFiniteNumber(item.proteinG, '蛋白質', { min: 0 }),
      fatG: parseStrictFiniteNumber(item.fatG, '脂肪', { min: 0 }),
      carbsG: parseStrictFiniteNumber(item.carbsG, '碳水化合物', { min: 0 }),
      fiberG: parseStrictFiniteNumber(item.fiberG ?? 0, '膳食纖維', { min: 0 }),
      ...(isValidFiberSource(item.fiberSource) ? { fiberSource: item.fiberSource } : {}),
      ...(isValidFiberConfidence(item.fiberConfidence) ? { fiberConfidence: item.fiberConfidence } : {}),
      ...(typeof item.fiberUpdatedAt === 'string' && item.fiberUpdatedAt.trim()
        ? { fiberUpdatedAt: item.fiberUpdatedAt }
        : {}),
      sodiumMg: parseStrictFiniteNumber(item.sodiumMg ?? 0, '鈉含量', { min: 0 }),
      oilAddedG: parseStrictFiniteNumber(item.oilAddedG ?? 0, '額外用油', { min: 0 }),
      riskTags: Array.isArray(item.riskTags) ? item.riskTags : [],
      createdAt: item.createdAt || now,
      updatedAt: now,
    };
    const summary = await this._mutateFoodAndRecalculate(record.date, (foodStore) =>
      foodStore.put(record)
    );
    return { item: record, summary };
  }

  async deleteFoodItem(id, dateStr) {
    const summary = await this._mutateFoodAndRecalculate(dateStr, (foodStore) =>
      foodStore.delete(id)
    );
    return { summary };
  }

  /**
   * Atomically validates and inserts multiple food items for a single date, then
   * recalculates daily_summaries once inside ONE IndexedDB readwrite transaction.
   * If any validation or write fails, the transaction is aborted so zero records are saved.
   */
  async bulkInsertFoodItemsAndRecalculate(
    items: any[],
    dateStr: string
  ): Promise<{ items: FoodItem[]; summary: DailySummary }> {
    if (!isValidCalendarDate(dateStr)) {
      throw new Error(`無效的飲食日期 (${dateStr})，已中止批次寫入。`);
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('餐單沒有可寫入的食材項目。');
    }

    // 1. Validate & build all complete food records BEFORE opening any IndexedDB transaction
    const now = new Date().toISOString();
    const records = items.map((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`第 ${idx + 1} 項食材格式無效，已中止寫入。`);
      }
      if (typeof item.name !== 'string' || !item.name.trim()) {
        throw new Error(`第 ${idx + 1} 項食材缺少有效名稱，已中止寫入。`);
      }
      const labelPrefix = `第 ${idx + 1} 項「${item.name.trim()}」`;
      return {
        ...item,
        id: generateId('food'),
        userId: item.userId || DEFAULT_USER_ID,
        date: dateStr,
        name: item.name.trim(),
        brand: typeof item.brand === 'string' ? item.brand.trim() : '',
        isIncluded: item.isIncluded !== false,
        portionValue: parseStrictFiniteNumber(item.portionValue, `${labelPrefix} 份量`, {
          min: 0,
          allowZero: false,
        }),
        portionUnit:
          typeof item.portionUnit === 'string' && item.portionUnit.trim()
            ? item.portionUnit.trim()
            : 'g',
        cookingMethod: item.cookingMethod || '生食',
        seasonings: typeof item.seasonings === 'string' ? item.seasonings.trim() : '',
        calories: parseStrictFiniteNumber(item.calories, `${labelPrefix} 熱量`, { min: 0 }),
        proteinG: parseStrictFiniteNumber(item.proteinG, `${labelPrefix} 蛋白質`, { min: 0 }),
        fatG: parseStrictFiniteNumber(item.fatG, `${labelPrefix} 脂肪`, { min: 0 }),
        carbsG: parseStrictFiniteNumber(item.carbsG, `${labelPrefix} 碳水化合物`, { min: 0 }),
        fiberG: parseStrictFiniteNumber(item.fiberG ?? 0, `${labelPrefix} 膳食纖維`, { min: 0 }),
        ...(isValidFiberSource(item.fiberSource) ? { fiberSource: item.fiberSource } : {}),
        ...(isValidFiberConfidence(item.fiberConfidence) ? { fiberConfidence: item.fiberConfidence } : {}),
        ...(typeof item.fiberUpdatedAt === 'string' && item.fiberUpdatedAt.trim()
          ? { fiberUpdatedAt: item.fiberUpdatedAt }
          : {}),
        sodiumMg: parseStrictFiniteNumber(item.sodiumMg ?? 0, `${labelPrefix} 鈉含量`, { min: 0 }),
        oilAddedG: parseStrictFiniteNumber(item.oilAddedG ?? 0, `${labelPrefix} 額外用油`, {
          min: 0,
        }),
        riskTags: Array.isArray(item.riskTags) ? [...item.riskTags] : [],
        photoDataUrl: item.photoDataUrl ?? null,
        isEstimated: Boolean(item.isEstimated),
        uncertaintyNote: typeof item.uncertaintyNote === 'string' ? item.uncertaintyNote : '',
        createdAt: now,
        updatedAt: now,
      };
    });

    // 2. Single atomic readwrite transaction across food_items & daily_summaries
    const db = await this.openDB();
    return new Promise<{ items: FoodItem[]; summary: DailySummary }>((resolve, reject) => {
      const tx = db.transaction([STORES.FOOD_ITEMS, STORES.DAILY_SUMMARIES], 'readwrite');
      const foodStore = tx.objectStore(STORES.FOOD_ITEMS);
      const summaryStore = tx.objectStore(STORES.DAILY_SUMMARIES);

      let savedSummary = null;
      let settled = false;

      const abortAndFail = (err) => {
        if (settled) return;
        settled = true;
        try {
          tx.abort();
        } catch {
          // ignore if transaction already aborted/finished
        }
        reject(err || new Error('批次寫入餐單失敗，已取消整筆交易，未儲存任何食材。'));
      };

      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve({ items: records, summary: savedSummary });
        }
      };
      tx.onerror = () => abortAndFail(tx.error);
      tx.onabort = () => {
        if (!settled) {
          settled = true;
          reject(tx.error || new Error('批次寫入餐單交易已中止，未儲存任何食材。'));
        }
      };

      const recalculateOnce = () => {
        const itemsReq = foodStore.index('date').getAll(dateStr);
        const summaryReq = summaryStore.get(dateStr);
        let itemsDone = false;
        let summaryDone = false;
        let allDateItems = [];
        let existingSummary = null;

        const finishSummary = () => {
          if (!itemsDone || !summaryDone) return;
          try {
            const recalcNow = new Date().toISOString();
            savedSummary = this._buildRecalculatedSummary(
              existingSummary,
              allDateItems,
              dateStr,
              recalcNow
            );
            const sumPutReq = summaryStore.put(savedSummary);
            sumPutReq.onerror = () => abortAndFail(sumPutReq.error);
          } catch (err) {
            abortAndFail(err);
          }
        };

        itemsReq.onerror = () => abortAndFail(itemsReq.error);
        itemsReq.onsuccess = () => {
          allDateItems = itemsReq.result || [];
          itemsDone = true;
          finishSummary();
        };

        summaryReq.onerror = () => abortAndFail(summaryReq.error);
        summaryReq.onsuccess = () => {
          existingSummary = summaryReq.result || null;
          summaryDone = true;
          finishSummary();
        };
      };

      const insertNext = (idx) => {
        if (idx >= records.length) {
          recalculateOnce();
          return;
        }
        try {
          const putReq = foodStore.put(records[idx]);
          putReq.onerror = () => abortAndFail(putReq.error);
          putReq.onsuccess = () => insertNext(idx + 1);
        } catch (err) {
          abortAndFail(err);
        }
      };

      insertNext(0);
    });
  }

  // --- Phase 3: Activity Records, Apple Health Daily & Energy Balance Engine ---
  _computeEnergyFields(existingSummary, appleHealthDaily, activityRecords) {
    const base = existingSummary || {};
    const ah = appleHealthDaily || null;
    const workouts = Array.isArray(activityRecords) ? activityRecords : [];

    // Strict rule: ONLY manual workouts with countedInAppleHealth === false can supplement
    // Active Energy and Exercise Minutes. Workouts with countedInAppleHealth === true are
    // NEVER added on top of Apple Health (even when Apple Health activeEnergyKcal is null).
    const uncountedWorkouts = workouts.filter((w) => w.countedInAppleHealth === false);
    const hasExtraManualActive = uncountedWorkouts.some((w) => w.activeCaloriesKcal != null);
    const extraManualActiveKcal = uncountedWorkouts.reduce(
      (sum, w) => (w.activeCaloriesKcal != null ? sum + Number(w.activeCaloriesKcal) : sum),
      0
    );
    const hasExtraManualMinutes = uncountedWorkouts.length > 0;
    const extraManualMinutes = uncountedWorkouts.reduce(
      (sum, w) => sum + (Number(w.durationMin) || 0),
      0
    );

    const steps = ah?.steps != null ? Math.round(Number(ah.steps)) : null;
    const restingEnergyKcal =
      ah?.restingEnergyKcal != null ? Math.round(Number(ah.restingEnergyKcal)) : null;

    let activeEnergyKcal = null;
    if (ah?.activeEnergyKcal != null) {
      activeEnergyKcal = Math.round(
        Number(ah.activeEnergyKcal) + (hasExtraManualActive ? extraManualActiveKcal : 0)
      );
    } else if (hasExtraManualActive) {
      activeEnergyKcal = Math.round(extraManualActiveKcal);
    }

    // Strict anti-double-counting rule for Total Energy Burned:
    // 1. If Apple Health provides totalEnergyBurnedKcal, use it directly + uncounted manual workouts only.
    // 2. Otherwise, compute ONLY when BOTH restingEnergyKcal and activeEnergyKcal exist.
    // 3. Otherwise, keep null (never treat missing energy as 0 kcal).
    let totalEnergyBurnedKcal = null;
    if (ah?.totalEnergyBurnedKcal != null) {
      totalEnergyBurnedKcal = Math.round(
        Number(ah.totalEnergyBurnedKcal) + (hasExtraManualActive ? extraManualActiveKcal : 0)
      );
    } else if (restingEnergyKcal != null && activeEnergyKcal != null) {
      totalEnergyBurnedKcal = Math.round(restingEnergyKcal + activeEnergyKcal);
    }

    // Exercise Minutes: never double-count workouts marked countedInAppleHealth === true
    let exerciseMinutes = null;
    if (ah?.exerciseMinutes != null) {
      exerciseMinutes = Math.round(Number(ah.exerciseMinutes) + extraManualMinutes);
    } else if (hasExtraManualMinutes) {
      exerciseMinutes = Math.round(extraManualMinutes);
    }

    const totalCaloriesIn = Number(base.totalCaloriesIn) || 0;
    const energyBalanceKcal =
      totalEnergyBurnedKcal != null ? Math.round(totalCaloriesIn - totalEnergyBurnedKcal) : null;

    const appleHealthSource = ah?.source || (hasExtraManualMinutes ? 'manual_workout' : null);
    const appleHealthSyncedAt =
      ah?.importedAt ||
      (hasExtraManualMinutes
        ? uncountedWorkouts[uncountedWorkouts.length - 1].updatedAt
        : null);

    return {
      steps,
      restingEnergyKcal,
      activeEnergyKcal,
      totalEnergyBurnedKcal,
      energyBalanceKcal,
      exerciseMinutes,
      appleHealthSource,
      appleHealthSyncedAt,
    };
  }

  async getAllActivityRecords(): Promise<ActivityRecord[]> {
    const list = await this._tx<ActivityRecord[]>(STORES.ACTIVITY_RECORDS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (a.startTime || a.createdAt || '').localeCompare(b.startTime || b.createdAt || '');
    });
  }

  async getAllAppleHealthDaily(): Promise<AppleHealthDaily[]> {
    const list = await this._tx<AppleHealthDaily[]>(STORES.APPLE_HEALTH_DAILY, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => b.date.localeCompare(a.date));
  }

  async _mutateActivityAndRecalculate(
    datesInput: string | string[],
    mutateFn: any
  ): Promise<Record<string, DailySummary>> {
    const db = await this.openDB();
    return new Promise<Record<string, DailySummary>>((resolve, reject) => {
      const tx = db.transaction(
        [STORES.ACTIVITY_RECORDS, STORES.APPLE_HEALTH_DAILY, STORES.DAILY_SUMMARIES],
        'readwrite'
      );
      const actStore = tx.objectStore(STORES.ACTIVITY_RECORDS);
      const ahStore = tx.objectStore(STORES.APPLE_HEALTH_DAILY);
      const summaryStore = tx.objectStore(STORES.DAILY_SUMMARIES);

      const savedSummaries = {};
      let settled = false;
      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('活動紀錄交易失敗'));
        }
      };

      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(savedSummaries);
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('活動紀錄交易已中止'));

      const recalcDatesSequentially = (dateList, idx = 0) => {
        if (idx >= dateList.length) return;
        const d = dateList[idx];
        const actsReq = actStore.index('date').getAll(d);
        const ahReq = ahStore.get(d);
        const sumReq = summaryStore.get(d);
        let actsDone = false;
        let ahDone = false;
        let sumDone = false;
        let actsList = [];
        let ahRec = null;
        let existingSum = null;

        const maybeFinishDate = () => {
          if (!actsDone || !ahDone || !sumDone) return;
          try {
            const now = new Date().toISOString();
            const base = existingSum || createEmptyDailySummary(d);
            const energyFields = this._computeEnergyFields(base, ahRec, actsList);
            const updatedSummary = {
              ...base,
              ...energyFields,
              id: base.id || `summary_${d}`,
              userId: base.userId || DEFAULT_USER_ID,
              date: d,
              createdAt: base.createdAt || now,
              updatedAt: now,
            };
            savedSummaries[d] = updatedSummary;
            const putReq = summaryStore.put(updatedSummary);
            putReq.onerror = () => fail(putReq.error);
            putReq.onsuccess = () => recalcDatesSequentially(dateList, idx + 1);
          } catch (err) {
            try {
              tx.abort();
            } catch {
              // ignore abort error
            }
            fail(err);
          }
        };

        actsReq.onerror = () => fail(actsReq.error);
        actsReq.onsuccess = () => {
          actsList = actsReq.result || [];
          actsDone = true;
          maybeFinishDate();
        };
        ahReq.onerror = () => fail(ahReq.error);
        ahReq.onsuccess = () => {
          ahRec = ahReq.result || null;
          ahDone = true;
          maybeFinishDate();
        };
        sumReq.onerror = () => fail(sumReq.error);
        sumReq.onsuccess = () => {
          existingSum = sumReq.result || null;
          sumDone = true;
          maybeFinishDate();
        };
      };

      const startRecalc = (dates) => {
        const uniqueDates = Array.from(new Set(dates.filter(Boolean)));
        recalcDatesSequentially(uniqueDates, 0);
      };

      try {
        const initialDates = Array.isArray(datesInput) ? datesInput : [datesInput];
        if (mutateFn) {
          mutateFn({ actStore, ahStore, fail, done: (extraDates = []) => startRecalc([...initialDates, ...extraDates]) });
        } else {
          startRecalc(initialDates);
        }
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // ignore abort error
        }
        fail(err);
      }
    });
  }

  async upsertActivityRecord(record) {
    if (!isValidCalendarDate(record.date)) {
      throw new Error('運動日期格式無效。');
    }
    const now = new Date().toISOString();
    const finalRecord = {
      id: record.id || generateId('act'),
      userId: record.userId || DEFAULT_USER_ID,
      date: record.date,
      startTime: record.startTime ? String(record.startTime).trim() : '',
      workoutType: String(record.workoutType || 'Other'),
      durationMin: parseStrictFiniteNumber(record.durationMin, '持續時間 (分鐘)', {
        min: 0,
        allowZero: false,
      }),
      distanceKm: parseOptionalFiniteNumber(record.distanceKm, '距離', { min: 0 }),
      inclinePct: parseOptionalFiniteNumber(record.inclinePct, '坡度 Incline', { min: 0 }),
      speedMph: parseOptionalFiniteNumber(record.speedMph, '速度 Speed', { min: 0 }),
      activeCaloriesKcal: parseOptionalFiniteNumber(record.activeCaloriesKcal, '活動消耗熱量', {
        min: 0,
      }),
      countedInAppleHealth: record.countedInAppleHealth !== false,
      source: record.source || 'manual',
      importedAt: record.importedAt || now,
      notes: record.notes ? String(record.notes).trim() : '',
      createdAt: record.createdAt || now,
      updatedAt: now,
    };

    // Single transaction: check existing record for old date, put updated record, recalculate both old & new dates
    const updatedSummaries = await this._mutateActivityAndRecalculate(
      [finalRecord.date],
      ({ actStore, fail, done }) => {
        const getReq = actStore.get(finalRecord.id);
        getReq.onerror = () => fail(getReq.error);
        getReq.onsuccess = () => {
          const prevRecord = getReq.result;
          const oldDate = prevRecord && prevRecord.date !== finalRecord.date ? prevRecord.date : null;
          const putReq = actStore.put({
            ...finalRecord,
            createdAt: prevRecord?.createdAt || finalRecord.createdAt,
          });
          putReq.onerror = () => fail(putReq.error);
          putReq.onsuccess = () => done(oldDate ? [oldDate] : []);
        };
      }
    );

    return {
      record: finalRecord,
      summary: updatedSummaries[finalRecord.date],
      updatedSummaries,
    };
  }

  async deleteActivityRecord(id, dateStr) {
    const updatedSummaries = await this._mutateActivityAndRecalculate(
      [dateStr],
      ({ actStore, fail, done }) => {
        const delReq = actStore.delete(id);
        delReq.onerror = () => fail(delReq.error);
        delReq.onsuccess = () => done([]);
      }
    );
    return { summary: updatedSummaries[dateStr], updatedSummaries };
  }

  _toOptionalStrictNumber(val) {
    if (val === null || val === undefined || typeof val === 'boolean') return null;
    if (typeof val === 'string' && val.trim() === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }

  _normalizeSourceBreakdown(sourceBreakdown) {
    if (!sourceBreakdown || typeof sourceBreakdown !== 'object' || Array.isArray(sourceBreakdown)) {
      return null;
    }
    const metricKeys = Object.keys(sourceBreakdown).sort();
    const normalized = {};
    for (const metricKey of metricKeys) {
      const entry = sourceBreakdown[metricKey];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const rawAllSources =
        entry.allSources && typeof entry.allSources === 'object' && !Array.isArray(entry.allSources)
          ? entry.allSources
          : {};
      const sortedAllSources = {};
      for (const srcKey of Object.keys(rawAllSources).sort()) {
        const val = this._toOptionalStrictNumber(rawAllSources[srcKey]);
        sortedAllSources[srcKey] = val;
      }
      const selectedSourceStr =
        entry.selectedSource !== null && entry.selectedSource !== undefined
          ? String(entry.selectedSource).trim()
          : '';
      normalized[metricKey] = {
        selectedSource: selectedSourceStr.length > 0 ? selectedSourceStr : null,
        selectedValue: this._toOptionalStrictNumber(entry.selectedValue),
        allSources: sortedAllSources,
        isUnknownSource: Boolean(entry.isUnknownSource),
      };
    }
    return Object.keys(normalized).length > 0 ? normalized : null;
  }

  _mergeSourceBreakdown(existingBreakdown, incomingBreakdown) {
    const prevNorm = this._normalizeSourceBreakdown(existingBreakdown);
    const nextNorm = this._normalizeSourceBreakdown(incomingBreakdown);
    if (!prevNorm && !nextNorm) return null;
    if (!prevNorm) return nextNorm;
    if (!nextNorm) return prevNorm;

    const allMetricKeys = Array.from(
      new Set([...Object.keys(prevNorm), ...Object.keys(nextNorm)])
    ).sort();
    const merged = {};

    for (const metricKey of allMetricKeys) {
      const prevEntry = prevNorm[metricKey] || null;
      const nextEntry = nextNorm[metricKey] || null;
      if (!prevEntry) {
        merged[metricKey] = nextEntry;
        continue;
      }
      if (!nextEntry) {
        merged[metricKey] = prevEntry;
        continue;
      }

      // Nested merge of allSources: preserve existing sources not present in new CSV;
      // update only sources provided with valid non-null values in the new CSV.
      const mergedAllSources = { ...(prevEntry.allSources || {}) };
      for (const [srcName, srcVal] of Object.entries(nextEntry.allSources || {})) {
        if (srcVal !== null && srcVal !== undefined) {
          mergedAllSources[srcName] = srcVal;
        } else if (!(srcName in mergedAllSources)) {
          mergedAllSources[srcName] = null;
        }
      }

      const resolvedSelectedSource =
        nextEntry.selectedSource !== null && nextEntry.selectedSource !== undefined
          ? nextEntry.selectedSource
          : prevEntry.selectedSource ?? null;
      const isSameSelectedSource =
        resolvedSelectedSource !== null && resolvedSelectedSource === prevEntry.selectedSource;

      // If incoming selectedSource differs from existing selectedSource and incoming selectedValue is null,
      // selectedValue MUST remain null (never inherit the previous source's value).
      // Only when selectedSource is unchanged and incoming selectedValue is null may we retain existing selectedValue.
      let resolvedSelectedValue = null;
      if (nextEntry.selectedValue !== null && nextEntry.selectedValue !== undefined) {
        resolvedSelectedValue = nextEntry.selectedValue;
      } else if (isSameSelectedSource) {
        resolvedSelectedValue = prevEntry.selectedValue ?? null;
      }

      merged[metricKey] = {
        selectedSource: resolvedSelectedSource,
        selectedValue: resolvedSelectedValue,
        allSources: mergedAllSources,
        isUnknownSource: Boolean(nextEntry.isUnknownSource),
      };
    }

    return this._normalizeSourceBreakdown(merged);
  }

  _computeAppleHealthHash(rec) {
    const normalizedSources = Array.isArray(rec.sourceDetails)
      ? Array.from(new Set(rec.sourceDetails.map((s) => String(s).trim()).filter(Boolean))).sort()
      : [];
    const normalizedBreakdown = this._normalizeSourceBreakdown(rec.sourceBreakdown);
    return JSON.stringify({
      date: rec.date,
      steps: rec.steps ?? null,
      restingEnergyKcal: rec.restingEnergyKcal ?? null,
      activeEnergyKcal: rec.activeEnergyKcal ?? null,
      totalEnergyBurnedKcal: rec.totalEnergyBurnedKcal ?? null,
      exerciseMinutes: rec.exerciseMinutes ?? null,
      sourceDetails: normalizedSources,
      sourceBreakdown: normalizedBreakdown,
    });
  }

  async upsertAppleHealthDaily(dailyRecord) {
    if (!isValidCalendarDate(dailyRecord.date)) {
      throw new Error('Apple Health 日期格式無效。');
    }
    const now = new Date().toISOString();
    const sourceDetails: string[] = Array.isArray(dailyRecord.sourceDetails)
      ? Array.from(
          new Set<string>(
            dailyRecord.sourceDetails
              .map((s: unknown) => String(s).trim())
              .filter((s: string) => s.length > 0)
          )
        )
      : [];
    const finalRecord: AppleHealthDaily = {
      id: dailyRecord.id || `ah_${dailyRecord.date}`,
      userId: dailyRecord.userId || DEFAULT_USER_ID,
      date: dailyRecord.date,
      steps: parseOptionalFiniteNumber(dailyRecord.steps, '步數 Steps', { min: 0 }),
      restingEnergyKcal: parseOptionalFiniteNumber(dailyRecord.restingEnergyKcal, '靜息能量', {
        min: 0,
      }),
      activeEnergyKcal: parseOptionalFiniteNumber(dailyRecord.activeEnergyKcal, '活動能量', {
        min: 0,
      }),
      totalEnergyBurnedKcal: parseOptionalFiniteNumber(
        dailyRecord.totalEnergyBurnedKcal,
        '總消耗 Total Energy Burned',
        { min: 0 }
      ),
      exerciseMinutes: parseOptionalFiniteNumber(dailyRecord.exerciseMinutes, '運動時間', {
        min: 0,
      }),
      source: dailyRecord.source || 'manual_apple_health',
      sourceDetails,
      sourceBreakdown: dailyRecord.sourceBreakdown || null,
      importedAt: dailyRecord.importedAt || now,
      importHash: null,
      createdAt: dailyRecord.createdAt || now,
      updatedAt: now,
    };
    finalRecord.importHash = this._computeAppleHealthHash(finalRecord);

    const updatedSummaries = await this._mutateActivityAndRecalculate(
      [finalRecord.date],
      ({ ahStore, fail, done }) => {
        const putReq = ahStore.put(finalRecord);
        putReq.onerror = () => fail(putReq.error);
        putReq.onsuccess = () => done([]);
      }
    );
    return { record: finalRecord, summary: updatedSummaries[finalRecord.date], updatedSummaries };
  }

  async importAppleHealthDailyBatch(
    records: any[]
  ): Promise<{ importedCount: number; skippedDuplicateCount: number }> {
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('沒有可匯入的有效 Apple Health 紀錄。');
    }
    const now = new Date().toISOString();
    // Validate ALL records before starting any write transaction
    const validated = records.map((r, idx) => {
      if (!r || typeof r !== 'object' || !isValidCalendarDate(r.date)) {
        throw new Error(`第 ${idx + 1} 筆匯入資料的日期無效 (${r?.date})。`);
      }
      const steps = parseOptionalFiniteNumber(r.steps, `第 ${idx + 1} 筆 steps`, { min: 0 });
      const restingEnergyKcal = parseOptionalFiniteNumber(
        r.restingEnergyKcal,
        `第 ${idx + 1} 筆 restingEnergyKcal`,
        { min: 0 }
      );
      const activeEnergyKcal = parseOptionalFiniteNumber(
        r.activeEnergyKcal,
        `第 ${idx + 1} 筆 activeEnergyKcal`,
        { min: 0 }
      );
      const totalEnergyBurnedKcal = parseOptionalFiniteNumber(
        r.totalEnergyBurnedKcal,
        `第 ${idx + 1} 筆 totalEnergyBurnedKcal`,
        { min: 0 }
      );
      const exerciseMinutes = parseOptionalFiniteNumber(
        r.exerciseMinutes,
        `第 ${idx + 1} 筆 exerciseMinutes`,
        { min: 0 }
      );
      const sourceDetails = Array.isArray(r.sourceDetails)
        ? Array.from(new Set(r.sourceDetails.map((s) => String(s).trim()).filter(Boolean)))
        : [];
      const sourceBreakdown =
        r.sourceBreakdown && typeof r.sourceBreakdown === 'object' ? r.sourceBreakdown : null;

      return {
        id: `ah_${r.date}`,
        userId: DEFAULT_USER_ID,
        date: r.date,
        steps,
        restingEnergyKcal,
        activeEnergyKcal,
        totalEnergyBurnedKcal,
        exerciseMinutes,
        source: r.source || 'apple_health_csv',
        sourceDetails,
        sourceBreakdown,
        importedAt: now,
        createdAt: now,
        updatedAt: now,
      };
    });

    const db = await this.openDB();
    return new Promise<{ importedCount: number; skippedDuplicateCount: number }>((resolve, reject) => {
      const tx = db.transaction(
        [STORES.APPLE_HEALTH_DAILY, STORES.ACTIVITY_RECORDS, STORES.DAILY_SUMMARIES],
        'readwrite'
      );
      const ahStore = tx.objectStore(STORES.APPLE_HEALTH_DAILY);
      const actStore = tx.objectStore(STORES.ACTIVITY_RECORDS);
      const sumStore = tx.objectStore(STORES.DAILY_SUMMARIES);

      let importedCount = 0;
      let skippedDuplicateCount = 0;
      let settled = false;

      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('Apple Health CSV 匯入交易失敗，原有資料未受影響。'));
        }
      };

      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve({ importedCount, skippedDuplicateCount });
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('Apple Health CSV 匯入交易已中止。'));

      const processNext = (index) => {
        if (index >= validated.length) return;
        const rec = validated[index];
        const existingAhReq = ahStore.get(rec.date);
        existingAhReq.onerror = () => fail(existingAhReq.error);
        existingAhReq.onsuccess = () => {
          const existingAh = existingAhReq.result || null;

          // Field-by-field merge: incoming non-null overrides; incoming null preserves existing value
          const mergeField = (incomingVal, existingVal) =>
            incomingVal !== null && incomingVal !== undefined
              ? incomingVal
              : existingVal !== undefined
              ? existingVal
              : null;

          const mergedSourceDetails = Array.from(
            new Set([
              ...(Array.isArray(existingAh?.sourceDetails) ? existingAh.sourceDetails : []),
              ...(Array.isArray(rec.sourceDetails) ? rec.sourceDetails : []),
            ])
          );

          const mergedSourceBreakdown = this._mergeSourceBreakdown(
            existingAh?.sourceBreakdown,
            rec.sourceBreakdown
          );

          const mergedCandidate = {
            id: existingAh?.id || rec.id,
            userId: existingAh?.userId || rec.userId,
            date: rec.date,
            steps: mergeField(rec.steps, existingAh?.steps),
            restingEnergyKcal: mergeField(rec.restingEnergyKcal, existingAh?.restingEnergyKcal),
            activeEnergyKcal: mergeField(rec.activeEnergyKcal, existingAh?.activeEnergyKcal),
            totalEnergyBurnedKcal: mergeField(
              rec.totalEnergyBurnedKcal,
              existingAh?.totalEnergyBurnedKcal
            ),
            exerciseMinutes: mergeField(rec.exerciseMinutes, existingAh?.exerciseMinutes),
            source: rec.source || existingAh?.source || 'apple_health_csv',
            sourceDetails: mergedSourceDetails,
            sourceBreakdown: mergedSourceBreakdown,
            importedAt: now,
            createdAt: existingAh?.createdAt || now,
            updatedAt: now,
          };

          const mergedHash = this._computeAppleHealthHash(mergedCandidate);
          const existingHash = existingAh ? this._computeAppleHealthHash(existingAh) : null;

          // Skip ONLY when the merged result is identical to what is already stored
          if (existingAh && existingHash === mergedHash) {
            skippedDuplicateCount += 1;
            processNext(index + 1);
            return;
          }

          const mergedAh = {
            ...mergedCandidate,
            importHash: mergedHash,
          };
          ahStore.put(mergedAh);
          importedCount += 1;

          const actsReq = actStore.index('date').getAll(rec.date);
          const sumReq = sumStore.get(rec.date);
          let actsDone = false;
          let sumDone = false;
          let actsList = [];
          let existingSum = null;

          const finishDate = () => {
            if (!actsDone || !sumDone) return;
            try {
              const base = existingSum || createEmptyDailySummary(rec.date);
              const energyFields = this._computeEnergyFields(base, mergedAh, actsList);
              sumStore.put({
                ...base,
                ...energyFields,
                id: base.id || `summary_${rec.date}`,
                userId: base.userId || DEFAULT_USER_ID,
                date: rec.date,
                createdAt: base.createdAt || now,
                updatedAt: now,
              });
              processNext(index + 1);
            } catch (err) {
              try {
                tx.abort();
              } catch {
                // ignore abort error
              }
              fail(err);
            }
          };

          actsReq.onerror = () => fail(actsReq.error);
          actsReq.onsuccess = () => {
            actsList = actsReq.result || [];
            actsDone = true;
            finishDate();
          };
          sumReq.onerror = () => fail(sumReq.error);
          sumReq.onsuccess = () => {
            existingSum = sumReq.result || null;
            sumDone = true;
            finishDate();
          };
        };
      };

      try {
        processNext(0);
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // ignore abort error
        }
        fail(err);
      }
    });
  }

  // --- Phase 4: Menstrual Cycle Records & Daily Symptoms DAL ---
  async getAllCycleRecords(): Promise<CycleRecord[]> {
    const list = await this._tx<CycleRecord[]>(STORES.CYCLE_RECORDS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => b.startDate.localeCompare(a.startDate));
  }

  async upsertCycleRecord(record) {
    if (!record || !isValidCalendarDate(record.startDate)) {
      throw new Error('請輸入有效的月經開始日期 (YYYY-MM-DD)。');
    }
    const torontoToday = getTorontoDateStr();
    if (record.startDate > torontoToday) {
      throw new Error(
        `月經開始日期不可晚於今日 (${torontoToday})；僅能記錄截至今日的實際經期日期。`
      );
    }
    const endDate =
      record.endDate && String(record.endDate).trim() !== '' ? String(record.endDate).trim() : null;
    if (endDate) {
      if (!isValidCalendarDate(endDate)) {
        throw new Error('月經結束日期格式無效。');
      }
      if (endDate > torontoToday) {
        throw new Error(
          `月經結束日期不可晚於今日 (${torontoToday})；僅能記錄截至今日的實際經期日期。`
        );
      }
      if (endDate < record.startDate) {
        throw new Error('月經結束日期不可早於開始日期。');
      }
    }
    const allowedFlows = ['Light', 'Medium', 'Heavy'];
    const flowIntensity =
      record.flowIntensity && allowedFlows.includes(record.flowIntensity)
        ? record.flowIntensity
        : null;

    const now = new Date().toISOString();
    const finalRecord = {
      id: record.id || generateId('cyc'),
      userId: record.userId || DEFAULT_USER_ID,
      startDate: record.startDate,
      endDate,
      flowIntensity,
      notes: record.notes ? String(record.notes).trim() : '',
      createdAt: record.createdAt || now,
      updatedAt: now,
    };

    // Single readwrite transaction: check duplicate startDate (excluding current record ID) before put
    const db = await this.openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES.CYCLE_RECORDS, 'readwrite');
      const store = tx.objectStore(STORES.CYCLE_RECORDS);
      let settled = false;
      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('儲存經期紀錄失敗。'));
        }
      };

      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('經期紀錄交易已中止。'));

      const dupReq = store.index('startDate').getAll(finalRecord.startDate);
      dupReq.onerror = () => fail(dupReq.error);
      dupReq.onsuccess = () => {
        const existingSameStart = (dupReq.result || []).filter((r) => r.id !== finalRecord.id);
        if (existingSameStart.length > 0) {
          try {
            tx.abort();
          } catch {
            // ignore abort error
          }
          fail(
            new Error(
              `已有開始日期為 ${finalRecord.startDate} 的經期紀錄，不可重複建立相同開始日期；請直接編輯原紀錄或選擇其他日期。`
            )
          );
          return;
        }
        const putReq = store.put(finalRecord);
        putReq.onerror = () => fail(putReq.error);
      };
    });

    return finalRecord;
  }

  async deleteCycleRecord(id) {
    await this._tx(STORES.CYCLE_RECORDS, 'readwrite', (s) => s.delete(id));
  }

  async getAllDailySymptoms(): Promise<DailySymptom[]> {
    const list = await this._tx<DailySymptom[]>(STORES.DAILY_SYMPTOMS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => b.date.localeCompare(a.date));
  }

  _validateSymptomScore(val, label) {
    const num = parseOptionalFiniteNumber(val, label, { min: 0 });
    if (num === null) return null;
    if (num > 5 || !Number.isInteger(num)) {
      throw new Error(`${label} 必須為 0 至 5 的整數。`);
    }
    return num;
  }

  async upsertDailySymptom(record) {
    if (!record || !isValidCalendarDate(record.date)) {
      throw new Error('症狀紀錄日期格式無效。');
    }
    const bloating = this._validateSymptomScore(record.bloating, '腹脹');
    const waterRetention = this._validateSymptomScore(record.waterRetention, '水腫');
    const constipation = this._validateSymptomScore(record.constipation, '便秘');
    const breastTenderness = this._validateSymptomScore(record.breastTenderness, '胸脹');
    const fatigue = this._validateSymptomScore(record.fatigue, '疲倦');
    const mood = this._validateSymptomScore(record.mood, '情緒');
    const sleepHours = parseOptionalFiniteNumber(record.sleepHours, '睡眠時數', { min: 0 });
    if (sleepHours !== null && sleepHours > 24) {
      throw new Error('睡眠時數不可超過 24 小時。');
    }
    const notes = record.notes ? String(record.notes).trim() : '';

    const hasAnyValue =
      [bloating, waterRetention, constipation, breastTenderness, fatigue, mood, sleepHours].some(
        (v) => v !== null
      ) || notes.length > 0;
    if (!hasAnyValue) {
      throw new Error('請至少填寫一項症狀、睡眠時數或備註。');
    }

    const now = new Date().toISOString();
    const existing = await this._tx<DailySymptom | undefined>(STORES.DAILY_SYMPTOMS, 'readonly', (s) => s.get(record.date));
    const finalRecord = {
      id: existing?.id || record.id || `sym_${record.date}`,
      userId: existing?.userId || record.userId || DEFAULT_USER_ID,
      date: record.date,
      bloating,
      waterRetention,
      constipation,
      breastTenderness,
      fatigue,
      mood,
      sleepHours,
      notes,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await this._tx(STORES.DAILY_SYMPTOMS, 'readwrite', (s) => s.put(finalRecord));
    return finalRecord;
  }

  async deleteDailySymptom(dateStr) {
    await this._tx(STORES.DAILY_SYMPTOMS, 'readwrite', (s) => s.delete(dateStr));
  }

  // --- Phase 6: Weekly Lifestyle Reviews & Check-ins DAL (1 record per Monday–Sunday week) ---
  async getAllWeeklyReviews(): Promise<WeeklyReview[]> {
    const list = await this._tx<WeeklyReview[]>(STORES.WEEKLY_REVIEWS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate));
  }

  _validateWeeklyRating(val, label) {
    const num = parseOptionalFiniteNumber(val, label, { min: 1 });
    if (num === null) return null;
    if (num > 5 || !Number.isInteger(num)) {
      throw new Error(`${label} 必須為 1 至 5 的整數。`);
    }
    return num;
  }

  _normalizeWeeklyReviewRecord(record, existing = null) {
    if (!record || !isValidCalendarDate(record.weekStartDate)) {
      throw new Error('每週回顧的週一日期格式無效。');
    }
    const normalizedMonday = getMondayOfWeek(record.weekStartDate);
    const weekEndDate = getSundayOfWeek(normalizedMonday);
    const now = new Date().toISOString();

    let checkIn = null;
    if (record.checkIn && typeof record.checkIn === 'object') {
      const ci = record.checkIn;
      const hunger = this._validateWeeklyRating(ci.hunger, '飢餓感');
      const fullness = this._validateWeeklyRating(ci.fullness, '飽足感');
      const cravings = this._validateWeeklyRating(ci.cravings, '零食渴望');
      const sleep = this._validateWeeklyRating(ci.sleep, '睡眠品質');
      const mood = this._validateWeeklyRating(ci.mood, '情緒狀態');
      const energy = this._validateWeeklyRating(ci.energy, '精神活力');
      const notes = ci.notes ? String(ci.notes).trim() : '';
      const hasAny =
        [hunger, fullness, cravings, sleep, mood, energy].some((v) => v !== null) ||
        notes.length > 0;
      if (hasAny) {
        checkIn = {
          hunger,
          fullness,
          cravings,
          sleep,
          mood,
          energy,
          notes,
          updatedAt: ci.updatedAt || now,
        };
      }
    }

    const allowedStatuses = ['Pending', 'In Progress', 'Completed', 'Not Completed'];
    const rawPlan = Array.isArray(record.actionPlan) ? record.actionPlan : [];
    if (rawPlan.length > 3) {
      throw new Error('每週行動計畫最多只能設定 3 個目標。');
    }
    const actionPlan = rawPlan
      .filter((g) => g && typeof g === 'object' && typeof g.title === 'string' && g.title.trim())
      .slice(0, 3)
      .map((g) => ({
        id: typeof g.id === 'string' && g.id.trim() ? g.id : generateId('goal'),
        title: g.title.trim(),
        category: g.category ? String(g.category).trim() : '生活習慣',
        status: allowedStatuses.includes(g.status) ? g.status : 'Pending',
        notes: g.notes ? String(g.notes).trim() : '',
        isCustom: Boolean(g.isCustom),
      }));

    const snapshot =
      record.snapshot && typeof record.snapshot === 'object' && !Array.isArray(record.snapshot)
        ? record.snapshot
        : null;

    return {
      id: existing?.id || record.id || `rev_${normalizedMonday}`,
      userId: existing?.userId || record.userId || DEFAULT_USER_ID,
      weekStartDate: normalizedMonday,
      weekEndDate,
      cycleTrackingConfirmedComplete: record.cycleTrackingConfirmedComplete === true,
      checkIn,
      actionPlan,
      snapshot,
      generatedAt: record.generatedAt || existing?.generatedAt || (snapshot ? now : null),
      createdAt: existing?.createdAt || record.createdAt || now,
      updatedAt: now,
    };
  }

  async upsertWeeklyReview(record) {
    if (!record || !isValidCalendarDate(record.weekStartDate)) {
      throw new Error('請選擇有效的週期日期。');
    }
    const normalizedMonday = getMondayOfWeek(record.weekStartDate);
    const existing = await this._tx<WeeklyReview | undefined>(STORES.WEEKLY_REVIEWS, 'readonly', (s) =>
      s.get(normalizedMonday)
    );
    const finalRecord = this._normalizeWeeklyReviewRecord(
      { ...record, weekStartDate: normalizedMonday },
      existing
    );
    await this._tx(STORES.WEEKLY_REVIEWS, 'readwrite', (s) => s.put(finalRecord));
    return finalRecord;
  }

  async deleteWeeklyReview(weekStartDate) {
    const normalizedMonday = getMondayOfWeek(weekStartDate);
    await this._tx(STORES.WEEKLY_REVIEWS, 'readwrite', (s) => s.delete(normalizedMonday));
  }

  // --- Bowel Movement Tracker DAL ---
  _validateBristolType(val: unknown): BristolStoolType | null {
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    if (!Number.isInteger(num) || num < 1 || num > 7) {
      throw new Error('Bristol 糞便分類必須為 1 至 7 的整數。');
    }
    return num as BristolStoolType;
  }

  _buildBowelTimestamp(dateStr: string, timeStr: string): number {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    return Date.UTC(y, m - 1, d, hh, mm, 0);
  }

  async getAllBowelMovements(): Promise<BowelMovement[]> {
    const list = await this._tx<BowelMovement[]>(STORES.BOWEL_MOVEMENTS, 'readonly', (s) =>
      s.getAll()
    );
    return (list || []).sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = a.time.localeCompare(b.time);
      if (timeCmp !== 0) return timeCmp;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }

  async upsertBowelMovement(
    record: Partial<BowelMovement> & { date: string; time: string }
  ): Promise<BowelMovement> {
    if (!record || !isValidCalendarDate(record.date)) {
      throw new Error('請輸入有效的排便日期 (YYYY-MM-DD)。');
    }
    if (!isValidTimeStr(record.time)) {
      throw new Error('請輸入有效的排便時間 (HH:MM)。');
    }
    const bristolType = this._validateBristolType(record.bristolType);
    const stoolColor =
      typeof record.stoolColor === 'string' && record.stoolColor.trim()
        ? record.stoolColor.trim()
        : null;
    const symptoms: string[] = Array.isArray(record.symptoms)
      ? Array.from(
          new Set<string>(
            record.symptoms
              .map((s: unknown) => String(s).trim())
              .filter((s: string) => s.length > 0)
          )
        )
      : [];
    const notes = typeof record.notes === 'string' ? record.notes.trim() : '';

    const now = new Date().toISOString();
    const recordId =
      typeof record.id === 'string' && record.id.trim() ? record.id.trim() : generateId('bm');
    const existing = await this._tx<BowelMovement | undefined>(
      STORES.BOWEL_MOVEMENTS,
      'readonly',
      (s) => s.get(recordId)
    );
    const finalRecord: BowelMovement = {
      id: recordId,
      userId: existing?.userId || record.userId || DEFAULT_USER_ID,
      date: record.date,
      time: record.time,
      timestamp: this._buildBowelTimestamp(record.date, record.time),
      bristolType,
      stoolColor,
      symptoms,
      notes,
      createdAt: existing?.createdAt || record.createdAt || now,
      updatedAt: now,
    };
    await this._tx(STORES.BOWEL_MOVEMENTS, 'readwrite', (s) => s.put(finalRecord));
    return finalRecord;
  }

  async deleteBowelMovement(id: string): Promise<void> {
    await this._tx(STORES.BOWEL_MOVEMENTS, 'readwrite', (s) => s.delete(id));
  }

  async getAllBowelDailyAnalyses(): Promise<BowelDailyAnalysis[]> {
    const list = await this._tx<BowelDailyAnalysis[]>(
      STORES.BOWEL_DAILY_ANALYSES,
      'readonly',
      (s) => s.getAll()
    );
    return (list || []).sort((a, b) => b.date.localeCompare(a.date));
  }

  async exportAllData() {
    const [
      profile,
      dailySummaries,
      weightRecords,
      waterLogs,
      foodItems,
      activityRecords,
      appleHealthDaily,
      cycleRecords,
      dailySymptoms,
      weeklyReviews,
      bowelMovements,
      bowelDailyAnalyses,
    ] = await Promise.all([
      this.getProfile(),
      this.getAllDailySummaries(),
      this.getWeightRecords(),
      this._tx<WaterLog[]>(STORES.WATER_LOGS, 'readonly', (s) => s.getAll()),
      this.getAllFoodItems(),
      this.getAllActivityRecords(),
      this.getAllAppleHealthDaily(),
      this.getAllCycleRecords(),
      this.getAllDailySymptoms(),
      this.getAllWeeklyReviews(),
      this.getAllBowelMovements(),
      this.getAllBowelDailyAnalyses(),
    ]);
    return {
      schemaVersion: 6,
      exportedAt: new Date().toISOString(),
      timezone: APP_TIMEZONE,
      data: {
        profile,
        dailySummaries,
        weightRecords,
        waterLogs: waterLogs || [],
        foodItems: foodItems || [],
        activityRecords: activityRecords || [],
        appleHealthDaily: appleHealthDaily || [],
        cycleRecords: cycleRecords || [],
        dailySymptoms: dailySymptoms || [],
        weeklyReviews: weeklyReviews || [],
        bowelMovements: bowelMovements || [],
        bowelDailyAnalyses: bowelDailyAnalyses || [],
      },
    };
  }

  async importAllData(payload) {
    if (!payload || typeof payload !== 'object' || !payload.data || typeof payload.data !== 'object') {
      throw new Error('備份檔案格式不正確，缺少必要資料欄位。');
    }
    const SUPPORTED_BACKUP_SCHEMA_VERSIONS = [2, 3, 4, 5, 6];
    if (!SUPPORTED_BACKUP_SCHEMA_VERSIONS.includes(payload.schemaVersion)) {
      throw new Error(
        `不支援的備份檔案版本 (schemaVersion: ${payload.schemaVersion ?? '未知'})；目前僅支援 v2、v3、v4、v5 或 v6 備份格式。`
      );
    }

    const {
      profile,
      dailySummaries = [],
      weightRecords = [],
      waterLogs = [],
      foodItems = [],
      activityRecords = [],
      appleHealthDaily = [],
      cycleRecords = [],
      dailySymptoms = [],
      weeklyReviews = [],
      bowelMovements = [],
      bowelDailyAnalyses = [],
    } = payload.data;

    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
      throw new Error('備份檔案缺少有效的個人資料 (profile)。');
    }
    if (!Array.isArray(dailySummaries)) {
      throw new Error('備份檔案格式錯誤：dailySummaries 必須為陣列。');
    }
    if (!Array.isArray(weightRecords)) {
      throw new Error('備份檔案格式錯誤：weightRecords 必須為陣列。');
    }
    if (!Array.isArray(waterLogs)) {
      throw new Error('備份檔案格式錯誤：waterLogs 必須為陣列。');
    }
    if (!Array.isArray(foodItems)) {
      throw new Error('備份檔案格式錯誤：foodItems 必須為陣列。');
    }
    if (!Array.isArray(activityRecords)) {
      throw new Error('備份檔案格式錯誤：activityRecords 必須為陣列。');
    }
    if (!Array.isArray(appleHealthDaily)) {
      throw new Error('備份檔案格式錯誤：appleHealthDaily 必須為陣列。');
    }
    if (!Array.isArray(cycleRecords)) {
      throw new Error('備份檔案格式錯誤：cycleRecords 必須為陣列。');
    }
    if (!Array.isArray(dailySymptoms)) {
      throw new Error('備份檔案格式錯誤：dailySymptoms 必須為陣列。');
    }
    if (!Array.isArray(weeklyReviews)) {
      throw new Error('備份檔案格式錯誤：weeklyReviews 必須為陣列。');
    }
    if (!Array.isArray(bowelMovements)) {
      throw new Error('備份檔案格式錯誤：bowelMovements 必須為陣列。');
    }
    if (!Array.isArray(bowelDailyAnalyses)) {
      throw new Error('備份檔案格式錯誤：bowelDailyAnalyses 必須為陣列。');
    }

    const now = new Date().toISOString();

    // Strict profile validation (before clearing any store)
    if (profile.targetDate && !isValidCalendarDate(profile.targetDate)) {
      throw new Error('profile.targetDate 不是有效的真實日曆日期。');
    }
    const validatedProfile = {
      ...profile,
      id: 'profile_main',
      userId: profile.userId || DEFAULT_USER_ID,
      age: parseStrictFiniteNumber(profile.age, 'profile.age', { min: 1, allowZero: false }),
      heightCm: parseStrictFiniteNumber(profile.heightCm, 'profile.heightCm', { min: 1, allowZero: false }),
      referenceWeightKg: parseStrictFiniteNumber(profile.referenceWeightKg, 'profile.referenceWeightKg', { min: 1, allowZero: false }),
      targetWeightKg: parseStrictFiniteNumber(profile.targetWeightKg, 'profile.targetWeightKg', { min: 1, allowZero: false }),
      targetCalories: parseStrictFiniteNumber(profile.targetCalories, 'profile.targetCalories', { min: 0 }),
      targetProteinG: parseStrictFiniteNumber(profile.targetProteinG, 'profile.targetProteinG', { min: 0 }),
      targetFatG: parseStrictFiniteNumber(profile.targetFatG, 'profile.targetFatG', { min: 0 }),
      targetCarbsG: parseStrictFiniteNumber(profile.targetCarbsG, 'profile.targetCarbsG', { min: 0 }),
      targetFiberG: parseStrictFiniteNumber(profile.targetFiberG, 'profile.targetFiberG', { min: 0 }),
      targetSodiumMg: parseStrictFiniteNumber(profile.targetSodiumMg, 'profile.targetSodiumMg', { min: 0 }),
      targetWaterMl: parseStrictFiniteNumber(profile.targetWaterMl, 'profile.targetWaterMl', { min: 0 }),
      favoriteMealTemplates: normalizeMealTemplatesArray(profile.favoriteMealTemplates, now),
      createdAt: profile.createdAt || now,
      updatedAt: now,
    };

    const validatedSummaries = dailySummaries.map((s, idx) => {
      if (!s || typeof s !== 'object' || Array.isArray(s)) {
        throw new Error(`dailySummaries 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (!isValidCalendarDate(s.date)) {
        throw new Error(`dailySummaries 第 ${idx + 1} 筆資料的日期 (${s.date}) 不是有效的真實日期。`);
      }
      return {
        ...s,
        id: typeof s.id === 'string' && s.id.trim() ? s.id : `summary_${s.date}`,
        userId: s.userId || DEFAULT_USER_ID,
        totalCaloriesIn: parseStrictFiniteNumber(s.totalCaloriesIn, `dailySummaries[${idx}].totalCaloriesIn`, { min: 0 }),
        totalProteinG: parseStrictFiniteNumber(s.totalProteinG, `dailySummaries[${idx}].totalProteinG`, { min: 0 }),
        totalFatG: parseStrictFiniteNumber(s.totalFatG, `dailySummaries[${idx}].totalFatG`, { min: 0 }),
        totalCarbsG: parseStrictFiniteNumber(s.totalCarbsG, `dailySummaries[${idx}].totalCarbsG`, { min: 0 }),
        totalFiberG: parseStrictFiniteNumber(s.totalFiberG, `dailySummaries[${idx}].totalFiberG`, { min: 0 }),
        totalSodiumMg: parseStrictFiniteNumber(s.totalSodiumMg, `dailySummaries[${idx}].totalSodiumMg`, { min: 0 }),
        waterMl: parseStrictFiniteNumber(s.waterMl, `dailySummaries[${idx}].waterMl`, { min: 0 }),
        createdAt: s.createdAt || now,
        updatedAt: s.updatedAt || now,
      };
    });

    const torontoTodayForImport = getTorontoDateStr();
    const validatedWeights = weightRecords.map((w, idx) => {
      if (!w || typeof w !== 'object' || Array.isArray(w)) {
        throw new Error(`weightRecords 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (!isValidCalendarDate(w.date)) {
        throw new Error(`weightRecords 第 ${idx + 1} 筆資料的日期 (${w.date}) 不是有效的真實日期。`);
      }
      if (w.date > torontoTodayForImport) {
        throw new Error(
          `weightRecords 第 ${idx + 1} 筆資料的日期 (${w.date}) 晚於今日 (${torontoTodayForImport})；僅能還原截至今日的實際體重紀錄。`
        );
      }
      const { weightKg, bodyFatPct, waistCm, hipCm } = validateWeightMeasurementFields(
        w,
        `weightRecords[${idx}]`
      );
      return {
        ...w,
        id: typeof w.id === 'string' && w.id.trim() ? w.id : generateId('wt'),
        userId: w.userId || DEFAULT_USER_ID,
        weightKg,
        bodyFatPct,
        waistCm,
        hipCm,
        createdAt: w.createdAt || now,
        updatedAt: w.updatedAt || now,
      };
    });

    const validatedWaterLogs = waterLogs.map((wl, idx) => {
      if (!wl || typeof wl !== 'object' || Array.isArray(wl)) {
        throw new Error(`waterLogs 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (typeof wl.id !== 'string' || !wl.id.trim()) {
        throw new Error(`waterLogs 第 ${idx + 1} 筆資料缺少有效 ID。`);
      }
      if (!isValidCalendarDate(wl.date)) {
        throw new Error(`waterLogs 第 ${idx + 1} 筆資料的日期 (${wl.date}) 不是有效的真實日期。`);
      }
      return {
        ...wl,
        userId: wl.userId || DEFAULT_USER_ID,
        amountMl: parseStrictFiniteNumber(wl.amountMl, `waterLogs[${idx}].amountMl`),
        createdAt: wl.createdAt || now,
        updatedAt: wl.updatedAt || now,
      };
    });

    const validatedFoodItems = foodItems.map((fi, idx) => {
      if (!fi || typeof fi !== 'object' || Array.isArray(fi)) {
        throw new Error(`foodItems 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (typeof fi.id !== 'string' || !fi.id.trim()) {
        throw new Error(`foodItems 第 ${idx + 1} 筆資料缺少有效 ID。`);
      }
      if (!isValidCalendarDate(fi.date)) {
        throw new Error(`foodItems 第 ${idx + 1} 筆資料的日期 (${fi.date}) 不是有效的真實日期。`);
      }
      if (typeof fi.name !== 'string' || !fi.name.trim()) {
        throw new Error(`foodItems 第 ${idx + 1} 筆資料缺少有效食物名稱。`);
      }
      return {
        ...fi,
        userId: fi.userId || DEFAULT_USER_ID,
        name: fi.name.trim(),
        isIncluded: fi.isIncluded !== false,
        portionValue: parseStrictFiniteNumber(fi.portionValue, `foodItems[${idx}].portionValue`, { min: 0, allowZero: false }),
        calories: parseStrictFiniteNumber(fi.calories, `foodItems[${idx}].calories`, { min: 0 }),
        proteinG: parseStrictFiniteNumber(fi.proteinG, `foodItems[${idx}].proteinG`, { min: 0 }),
        fatG: parseStrictFiniteNumber(fi.fatG, `foodItems[${idx}].fatG`, { min: 0 }),
        carbsG: parseStrictFiniteNumber(fi.carbsG, `foodItems[${idx}].carbsG`, { min: 0 }),
        fiberG: parseStrictFiniteNumber(fi.fiberG, `foodItems[${idx}].fiberG`, { min: 0 }),
        ...(isValidFiberSource(fi.fiberSource) ? { fiberSource: fi.fiberSource } : {}),
        ...(isValidFiberConfidence(fi.fiberConfidence) ? { fiberConfidence: fi.fiberConfidence } : {}),
        ...(typeof fi.fiberUpdatedAt === 'string' && fi.fiberUpdatedAt.trim()
          ? { fiberUpdatedAt: fi.fiberUpdatedAt }
          : {}),
        sodiumMg: parseStrictFiniteNumber(fi.sodiumMg, `foodItems[${idx}].sodiumMg`, { min: 0 }),
        oilAddedG: parseStrictFiniteNumber(fi.oilAddedG, `foodItems[${idx}].oilAddedG`, { min: 0 }),
        riskTags: Array.isArray(fi.riskTags) ? fi.riskTags : [],
        createdAt: fi.createdAt || now,
        updatedAt: fi.updatedAt || now,
      };
    });

    const validatedActivities = activityRecords.map((act, idx) => {
      if (!act || typeof act !== 'object' || Array.isArray(act)) {
        throw new Error(`activityRecords 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (typeof act.id !== 'string' || !act.id.trim()) {
        throw new Error(`activityRecords 第 ${idx + 1} 筆資料缺少有效 ID。`);
      }
      if (!isValidCalendarDate(act.date)) {
        throw new Error(`activityRecords 第 ${idx + 1} 筆資料的日期 (${act.date}) 不是有效的真實日期。`);
      }
      return {
        ...act,
        userId: act.userId || DEFAULT_USER_ID,
        workoutType: String(act.workoutType || 'Other'),
        durationMin: parseStrictFiniteNumber(act.durationMin, `activityRecords[${idx}].durationMin`, { min: 0, allowZero: false }),
        distanceKm: parseOptionalFiniteNumber(act.distanceKm, `activityRecords[${idx}].distanceKm`, { min: 0 }),
        inclinePct: parseOptionalFiniteNumber(act.inclinePct, `activityRecords[${idx}].inclinePct`, { min: 0 }),
        speedMph: parseOptionalFiniteNumber(act.speedMph, `activityRecords[${idx}].speedMph`, { min: 0 }),
        activeCaloriesKcal: parseOptionalFiniteNumber(act.activeCaloriesKcal, `activityRecords[${idx}].activeCaloriesKcal`, { min: 0 }),
        countedInAppleHealth: act.countedInAppleHealth !== false,
        createdAt: act.createdAt || now,
        updatedAt: act.updatedAt || now,
      };
    });

    const validatedAppleHealth = appleHealthDaily.map((ah, idx) => {
      if (!ah || typeof ah !== 'object' || Array.isArray(ah)) {
        throw new Error(`appleHealthDaily 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (!isValidCalendarDate(ah.date)) {
        throw new Error(`appleHealthDaily 第 ${idx + 1} 筆資料的日期 (${ah.date}) 不是有效的真實日期。`);
      }
      const sourceDetails = Array.isArray(ah.sourceDetails)
        ? Array.from(new Set(ah.sourceDetails.map((s) => String(s).trim()).filter(Boolean)))
        : [];
      const restoredAh = {
        ...ah,
        id: typeof ah.id === 'string' && ah.id.trim() ? ah.id : `ah_${ah.date}`,
        userId: ah.userId || DEFAULT_USER_ID,
        steps: parseOptionalFiniteNumber(ah.steps, `appleHealthDaily[${idx}].steps`, { min: 0 }),
        restingEnergyKcal: parseOptionalFiniteNumber(ah.restingEnergyKcal, `appleHealthDaily[${idx}].restingEnergyKcal`, { min: 0 }),
        activeEnergyKcal: parseOptionalFiniteNumber(ah.activeEnergyKcal, `appleHealthDaily[${idx}].activeEnergyKcal`, { min: 0 }),
        totalEnergyBurnedKcal: parseOptionalFiniteNumber(ah.totalEnergyBurnedKcal, `appleHealthDaily[${idx}].totalEnergyBurnedKcal`, { min: 0 }),
        exerciseMinutes: parseOptionalFiniteNumber(ah.exerciseMinutes, `appleHealthDaily[${idx}].exerciseMinutes`, { min: 0 }),
        sourceDetails,
        sourceBreakdown:
          ah.sourceBreakdown &&
          typeof ah.sourceBreakdown === 'object' &&
          !Array.isArray(ah.sourceBreakdown)
            ? ah.sourceBreakdown
            : null,
        createdAt: ah.createdAt || now,
        updatedAt: ah.updatedAt || now,
      };
      restoredAh.importHash = this._computeAppleHealthHash(restoredAh);
      return restoredAh;
    });

    const torontoToday = getTorontoDateStr();
    const allowedFlows = ['Light', 'Medium', 'Heavy'];
    const validatedCycles = cycleRecords.map((cyc, idx) => {
      if (!cyc || typeof cyc !== 'object' || Array.isArray(cyc)) {
        throw new Error(`cycleRecords 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (typeof cyc.id !== 'string' || !cyc.id.trim()) {
        throw new Error(`cycleRecords 第 ${idx + 1} 筆資料缺少有效 ID。`);
      }
      if (!isValidCalendarDate(cyc.startDate)) {
        throw new Error(`cycleRecords 第 ${idx + 1} 筆資料的開始日期 (${cyc.startDate}) 無效。`);
      }
      if (cyc.startDate > torontoToday) {
        throw new Error(
          `cycleRecords 第 ${idx + 1} 筆資料的開始日期 (${cyc.startDate}) 晚於今日 (${torontoToday})；僅能還原截至今日的實際經期日期。`
        );
      }
      const endDate =
        cyc.endDate && String(cyc.endDate).trim() !== '' ? String(cyc.endDate).trim() : null;
      if (endDate) {
        if (!isValidCalendarDate(endDate)) {
          throw new Error(`cycleRecords 第 ${idx + 1} 筆資料的結束日期 (${endDate}) 無效。`);
        }
        if (endDate > torontoToday) {
          throw new Error(
            `cycleRecords 第 ${idx + 1} 筆資料的結束日期 (${endDate}) 晚於今日 (${torontoToday})；僅能還原截至今日的實際經期日期。`
          );
        }
        if (endDate < cyc.startDate) {
          throw new Error(`cycleRecords 第 ${idx + 1} 筆資料結束日期早於開始日期。`);
        }
      }
      const flowIntensity =
        cyc.flowIntensity && allowedFlows.includes(cyc.flowIntensity) ? cyc.flowIntensity : null;
      return {
        ...cyc,
        userId: cyc.userId || DEFAULT_USER_ID,
        startDate: cyc.startDate,
        endDate,
        flowIntensity,
        notes: cyc.notes ? String(cyc.notes).trim() : '',
        createdAt: cyc.createdAt || now,
        updatedAt: cyc.updatedAt || now,
      };
    });

    const validatedSymptoms = dailySymptoms.map((sym, idx) => {
      if (!sym || typeof sym !== 'object' || Array.isArray(sym)) {
        throw new Error(`dailySymptoms 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (!isValidCalendarDate(sym.date)) {
        throw new Error(`dailySymptoms 第 ${idx + 1} 筆資料的日期 (${sym.date}) 無效。`);
      }
      const sleepHours = parseOptionalFiniteNumber(sym.sleepHours, `dailySymptoms[${idx}].sleepHours`, {
        min: 0,
      });
      if (sleepHours !== null && sleepHours > 24) {
        throw new Error(`dailySymptoms 第 ${idx + 1} 筆資料的睡眠時數不可超過 24 小時。`);
      }
      return {
        ...sym,
        id: typeof sym.id === 'string' && sym.id.trim() ? sym.id : `sym_${sym.date}`,
        userId: sym.userId || DEFAULT_USER_ID,
        date: sym.date,
        bloating: this._validateSymptomScore(sym.bloating, `dailySymptoms[${idx}].bloating`),
        waterRetention: this._validateSymptomScore(
          sym.waterRetention,
          `dailySymptoms[${idx}].waterRetention`
        ),
        constipation: this._validateSymptomScore(
          sym.constipation,
          `dailySymptoms[${idx}].constipation`
        ),
        breastTenderness: this._validateSymptomScore(
          sym.breastTenderness,
          `dailySymptoms[${idx}].breastTenderness`
        ),
        fatigue: this._validateSymptomScore(sym.fatigue, `dailySymptoms[${idx}].fatigue`),
        mood: this._validateSymptomScore(sym.mood, `dailySymptoms[${idx}].mood`),
        sleepHours,
        notes: sym.notes ? String(sym.notes).trim() : '',
        createdAt: sym.createdAt || now,
        updatedAt: sym.updatedAt || now,
      };
    });

    const seenWeeklyStarts = new Set();
    const validatedWeeklyReviews = weeklyReviews.map((rev, idx) => {
      if (!rev || typeof rev !== 'object' || Array.isArray(rev)) {
        throw new Error(`weeklyReviews 第 ${idx + 1} 筆資料格式無效。`);
      }
      const normalized = this._normalizeWeeklyReviewRecord(rev);
      if (seenWeeklyStarts.has(normalized.weekStartDate)) {
        throw new Error(
          `備份檔案包含重複的每週回顧週期（週一日期：${normalized.weekStartDate}），已中止還原以保護現有資料，請移除重複項目後再試。`
        );
      }
      seenWeeklyStarts.add(normalized.weekStartDate);
      return normalized;
    });

    const validatedBowelMovements: BowelMovement[] = bowelMovements.map((bm, idx) => {
      if (!bm || typeof bm !== 'object' || Array.isArray(bm)) {
        throw new Error(`bowelMovements 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (!isValidCalendarDate(bm.date)) {
        throw new Error(`bowelMovements 第 ${idx + 1} 筆資料的日期 (${bm.date}) 無效。`);
      }
      if (!isValidTimeStr(bm.time)) {
        throw new Error(`bowelMovements 第 ${idx + 1} 筆資料的時間 (${bm.time}) 無效。`);
      }
      const bristolType = this._validateBristolType(bm.bristolType);
      const symptoms: string[] = Array.isArray(bm.symptoms)
        ? Array.from(
            new Set<string>(
              bm.symptoms.map((s: unknown) => String(s).trim()).filter((s: string) => s.length > 0)
            )
          )
        : [];
      return {
        id: typeof bm.id === 'string' && bm.id.trim() ? bm.id.trim() : generateId('bm'),
        userId: bm.userId || DEFAULT_USER_ID,
        date: bm.date,
        time: bm.time,
        timestamp:
          typeof bm.timestamp === 'number' && Number.isFinite(bm.timestamp)
            ? bm.timestamp
            : this._buildBowelTimestamp(bm.date, bm.time),
        bristolType,
        stoolColor:
          typeof bm.stoolColor === 'string' && bm.stoolColor.trim() ? bm.stoolColor.trim() : null,
        symptoms,
        notes: typeof bm.notes === 'string' ? bm.notes.trim() : '',
        createdAt: bm.createdAt || now,
        updatedAt: bm.updatedAt || now,
      };
    });

    const validatedBowelAnalyses: BowelDailyAnalysis[] = bowelDailyAnalyses.map((ba, idx) => {
      if (!ba || typeof ba !== 'object' || Array.isArray(ba)) {
        throw new Error(`bowelDailyAnalyses 第 ${idx + 1} 筆資料格式無效。`);
      }
      if (!isValidCalendarDate(ba.date)) {
        throw new Error(`bowelDailyAnalyses 第 ${idx + 1} 筆資料的日期 (${ba.date}) 無效。`);
      }
      if (!ba.analysis || typeof ba.analysis !== 'object') {
        throw new Error(`bowelDailyAnalyses 第 ${idx + 1} 筆資料缺少有效分析內容。`);
      }
      return {
        id: typeof ba.id === 'string' && ba.id.trim() ? ba.id.trim() : `bma_${ba.date}`,
        userId: ba.userId || DEFAULT_USER_ID,
        date: ba.date,
        analysis: ba.analysis,
        generatedAt: ba.generatedAt || now,
        recordFingerprint: typeof ba.recordFingerprint === 'string' ? ba.recordFingerprint : '',
        status: ba.status === 'outdated' ? 'outdated' : 'current',
        createdAt: ba.createdAt || now,
        updatedAt: ba.updatedAt || now,
      };
    });

    // Atomic single transaction across all stores: any error aborts & rolls back automatically
    const db = await this.openDB();
    const storeNames = Object.values(STORES);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('還原交易失敗，已自動復原原有資料。'));
      tx.onabort = () => reject(tx.error || new Error('還原交易已中止，原有資料未受影響。'));

      try {
        for (const name of storeNames) {
          tx.objectStore(name).clear();
        }
        tx.objectStore(STORES.PROFILE).put(validatedProfile);
        const summaryStore = tx.objectStore(STORES.DAILY_SUMMARIES);
        for (const s of validatedSummaries) summaryStore.put(s);
        const weightStore = tx.objectStore(STORES.WEIGHT_RECORDS);
        for (const w of validatedWeights) weightStore.put(w);
        const waterStore = tx.objectStore(STORES.WATER_LOGS);
        for (const wl of validatedWaterLogs) waterStore.put(wl);
        const foodStore = tx.objectStore(STORES.FOOD_ITEMS);
        for (const fi of validatedFoodItems) foodStore.put(fi);
        const activityStore = tx.objectStore(STORES.ACTIVITY_RECORDS);
        for (const act of validatedActivities) activityStore.put(act);
        const appleHealthStore = tx.objectStore(STORES.APPLE_HEALTH_DAILY);
        for (const ah of validatedAppleHealth) appleHealthStore.put(ah);
        const cycleStore = tx.objectStore(STORES.CYCLE_RECORDS);
        for (const cyc of validatedCycles) cycleStore.put(cyc);
        const symptomStore = tx.objectStore(STORES.DAILY_SYMPTOMS);
        for (const sym of validatedSymptoms) symptomStore.put(sym);
        const weeklyStore = tx.objectStore(STORES.WEEKLY_REVIEWS);
        for (const rev of validatedWeeklyReviews) weeklyStore.put(rev);
        const bowelStore = tx.objectStore(STORES.BOWEL_MOVEMENTS);
        for (const bm of validatedBowelMovements) bowelStore.put(bm);
        const bowelAnalysisStore = tx.objectStore(STORES.BOWEL_DAILY_ANALYSES);
        for (const ba of validatedBowelAnalyses) bowelAnalysisStore.put(ba);
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // ignore abort error
        }
        reject(err);
      }
    });

    // Report duplicate cycle start dates found in imported backup without silently deleting them
    const startCounts = {};
    for (const cyc of validatedCycles) {
      startCounts[cyc.startDate] = (startCounts[cyc.startDate] || 0) + 1;
    }
    const duplicateCycleStartDates = Object.keys(startCounts)
      .filter((d) => startCounts[d] > 1)
      .sort();

    return { duplicateCycleStartDates };
  }

  async resetAllData() {
    const db = await this.openDB();
    const storeNames = Object.values(STORES);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      let settled = false;
      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('重設資料庫交易失敗，原有資料未受影響。'));
        }
      };

      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error || new Error('重設資料庫交易已中止'));

      try {
        for (const name of storeNames) {
          tx.objectStore(name).clear();
        }
      } catch (err) {
        try {
          tx.abort();
        } catch {
          // ignore abort error
        }
        fail(err);
      }
    });
    return this.getProfile();
  }
}

const dataRepo = new IndexedDBRepository();

// ============================================================================
// 4B. IMAGE COMPRESSION & GEMINI VISION AI FOOD RECOGNITION
// ============================================================================
function compressImageToBase64(file: File, maxWidth = 800, quality = 0.72): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const rawResult = e.target?.result;
      if (typeof rawResult !== 'string') {
        reject(new Error('圖片讀取格式無效'));
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('無法初始化畫布'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = rawResult;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Backend API base URL for Gemini Vision food analysis (public URL only; NEVER store API keys in frontend).
// API keys MUST live strictly on the server (e.g., Cloudflare Worker secret GEMINI_API_KEY).
const API_BASE_URL = (
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

const AI_FOOD_ANALYZE_ENDPOINT = API_BASE_URL ? `${API_BASE_URL}/api/analyze-food` : '';

const BRISTOL_STOOL_TYPES: ReadonlyArray<{
  type: BristolStoolType;
  shortLabel: string;
  description: string;
  interpretation: string;
  visual: string;
}> = [
  { type: 1, shortLabel: 'Type 1', description: '分離硬塊，如堅果狀', interpretation: '偏硬（較難排出）', visual: '●  ●  ●' },
  { type: 2, shortLabel: 'Type 2', description: '香腸狀，但表面凹凸硬塊', interpretation: '偏硬', visual: '●●●' },
  { type: 3, shortLabel: 'Type 3', description: '香腸狀，表面有裂紋', interpretation: '大致成形', visual: '▬▬▬' },
  { type: 4, shortLabel: 'Type 4', description: '光滑柔軟的香腸或蛇狀', interpretation: '一般最理想', visual: '━━━' },
  { type: 5, shortLabel: 'Type 5', description: '柔軟塊狀，邊緣清晰', interpretation: '偏軟', visual: '◐ ◐ ◐' },
  { type: 6, shortLabel: 'Type 6', description: '蓬鬆糊狀，邊緣不規則', interpretation: '偏稀／軟糊', visual: '≈ ≈ ≈' },
  { type: 7, shortLabel: 'Type 7', description: '完全水狀，無固體塊', interpretation: '水狀腹瀉', visual: '〰〰〰' },
];

const STOOL_COLOR_OPTIONS: ReadonlyArray<{ id: string; label: string; dotColor: string }> = [
  { id: 'Brown', label: '啡色 Brown', dotColor: '#7C5438' },
  { id: 'Light brown', label: '淺啡 Light brown', dotColor: '#B5895A' },
  { id: 'Dark brown', label: '深啡 Dark brown', dotColor: '#4A3121' },
  { id: 'Green', label: '綠色 Green', dotColor: '#6D8C54' },
  { id: 'Yellow', label: '黃色 Yellow', dotColor: '#D6B04D' },
  { id: 'Black', label: '黑色 Black', dotColor: '#262322' },
  { id: 'Red', label: '紅色 Red', dotColor: '#C44536' },
  { id: 'Pale / Clay-colored', label: '灰白 / 陶土色 Pale', dotColor: '#D4CFC7' },
  { id: 'Other / Not sure', label: '其他 / 不確定', dotColor: '#A89F95' },
];

const BOWEL_SYMPTOM_OPTIONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'Normal / Easy to pass', label: '順暢正常' },
  { id: 'Straining', label: '需要用力' },
  { id: 'Urgency', label: '急迫感' },
  { id: 'Incomplete evacuation', label: '排不乾淨感' },
  { id: 'Abdominal pain', label: '腹痛' },
  { id: 'Bloating', label: '腹脹' },
  { id: 'Excessive gas', label: '排氣多' },
  { id: 'Mucus', label: '黏液' },
  { id: 'Visible blood', label: '可見血絲 / 血便' },
  { id: 'Other', label: '其他' },
];

async function analyzeFoodPhotoWithGemini(dataUrl, userHint = '') {
  if (!AI_FOOD_ANALYZE_ENDPOINT) {
    throw new Error(
      '尚未設定 AI 辨識後端服務（未設定 VITE_API_BASE_URL）。GitHub Pages 為靜態託管，需先部署後端 Worker。你仍可直接手動填寫營養素或使用「常用原型食物快選」。'
    );
  }

  const parts = typeof dataUrl === 'string' ? dataUrl.split(',') : [];
  const base64Data = parts[1];
  if (!base64Data) {
    throw new Error('照片格式無效，請重新上傳食物照片。');
  }

  let response;
  try {
    response = await fetch(AI_FOOD_ANALYZE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: base64Data,
        mimeType: 'image/jpeg',
        userHint: userHint || '',
      }),
    });
  } catch {
    throw new Error(
      '無法連線至 AI 辨識後端服務，請檢查網路或確認後端已部署。你仍可直接手動填寫營養素或使用「常用原型食物快選」。'
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    let serverMsg = '';
    if (contentType.includes('application/json')) {
      try {
        const errBody = await response.json();
        serverMsg = errBody?.error || '';
      } catch {
        // ignore JSON parse error
      }
    }
    if (response.status === 404 || response.status === 405 || response.status === 501 || response.status === 503) {
      throw new Error(
        serverMsg ||
          '後端 AI 辨識端點尚未設定或未啟用。你仍可使用手動輸入或「常用原型食物快選」。'
      );
    }
    if (response.status === 429) {
      throw new Error(serverMsg || 'AI 辨識服務目前用量已達上限，請稍後再試或先手動輸入營養資訊。');
    }
    throw new Error(serverMsg || `AI 辨識服務錯誤 (${response.status})，請手動輸入營養資訊。`);
  }

  if (!contentType.includes('application/json')) {
    throw new Error(
      '後端 AI 辨識端點未回傳 JSON，請確認 /api/analyze-food 已正確部署。你仍可手動輸入或使用快選。'
    );
  }

  const result = await response.json();
  if (!result || typeof result !== 'object' || typeof result.name !== 'string') {
    throw new Error('未能解析 AI 回傳結果，請改用手動輸入。');
  }
  return result;
}

const QUICK_WHOLE_FOODS = [
  { name: '舒肥/水煮雞胸肉', portionValue: 100, portionUnit: 'g', cookingMethod: '水煮', calories: 120, proteinG: 24, fatG: 1.8, carbsG: 0, fiberG: 0, sodiumMg: 180, riskTags: [] },
  { name: '水煮蛋', portionValue: 1, portionUnit: '顆', cookingMethod: '水煮', calories: 72, proteinG: 6.3, fatG: 4.8, carbsG: 0.4, fiberG: 0, sodiumMg: 71, riskTags: [] },
  { name: '無糖希臘乳酪 (低脂)', portionValue: 150, portionUnit: 'g', cookingMethod: '生食', calories: 95, proteinG: 15, fatG: 0.6, carbsG: 6, fiberG: 0, sodiumMg: 55, riskTags: [] },
  { name: '乾煎鮭魚', portionValue: 100, portionUnit: 'g', cookingMethod: '乾煎', calories: 208, proteinG: 20, fatG: 13, carbsG: 0, fiberG: 0, sodiumMg: 60, riskTags: [] },
  { name: '熟糙米飯', portionValue: 150, portionUnit: 'g', cookingMethod: '清蒸', calories: 168, proteinG: 3.8, fatG: 1.4, carbsG: 35, fiberG: 2.7, sodiumMg: 5, riskTags: [] },
  { name: '水煮綠花椰菜', portionValue: 100, portionUnit: 'g', cookingMethod: '水煮', calories: 35, proteinG: 2.4, fatG: 0.4, carbsG: 7.2, fiberG: 3.3, sodiumMg: 41, riskTags: ['產氣'] },
  { name: '大燕麥片', portionValue: 40, portionUnit: 'g', cookingMethod: '水煮', calories: 152, proteinG: 5.3, fatG: 2.8, carbsG: 27, fiberG: 4, sodiumMg: 2, riskTags: [] },
  { name: '無糖鮮奶拿鐵 (中杯)', portionValue: 300, portionUnit: 'ml', cookingMethod: '生食', calories: 130, proteinG: 7, fatG: 7, carbsG: 10, fiberG: 0, sodiumMg: 95, riskTags: [] },
  { name: '川燙蝦仁', portionValue: 100, portionUnit: 'g', cookingMethod: '水煮', calories: 99, proteinG: 21, fatG: 0.9, carbsG: 0.2, fiberG: 0, sodiumMg: 148, riskTags: [] },
  { name: '水煮毛豆仁', portionValue: 100, portionUnit: 'g', cookingMethod: '水煮', calories: 121, proteinG: 11.9, fatG: 5.2, carbsG: 8.9, fiberG: 5.2, sodiumMg: 6, riskTags: ['產氣'] },
];

const MEAL_CONFIG = [
  { id: 'breakfast', title: 'Breakfast 早餐', hint: '原型食物與優質蛋白開啟一天', icon: Sunrise },
  { id: 'lunch', title: 'Lunch 午餐', hint: '足夠飽足感，穩定下午食慾', icon: Sun },
  { id: 'dinner', title: 'Dinner 晚餐', hint: '依今日剩餘額度彈性搭配', icon: Moon },
  { id: 'snacks', title: 'Snacks 點心與零食', hint: '不需完全戒掉，誠實記錄份量', icon: Cookie },
  { id: 'drinks', title: 'Drinks 飲品', hint: '含糖飲品、拿鐵或蛋白飲', icon: Coffee },
];

const COOKING_METHODS = ['水煮', '清蒸', '乾煎', '炒', '烤', '外食', '生食'];
const PORTION_UNITS = ['g', '份', '顆', 'ml', 'pieces', 'scoop'];

/**
 * Validates and normalizes a single ingredient inside a Custom Meal Template
 * using the exact same field model and numeric validation rules as food_items.
 */
function normalizeMealTemplateIngredient(ing, idx, prefix = 'ingredient') {
  if (!ing || typeof ing !== 'object' || Array.isArray(ing)) {
    throw new Error(`${prefix}[${idx + 1}] 格式無效。`);
  }
  if (typeof ing.name !== 'string' || !ing.name.trim()) {
    throw new Error(`${prefix}[${idx + 1}] 缺少有效的食材名稱。`);
  }
  const unit =
    typeof ing.portionUnit === 'string' && ing.portionUnit.trim()
      ? ing.portionUnit.trim()
      : 'g';
  const method =
    typeof ing.cookingMethod === 'string' && COOKING_METHODS.includes(ing.cookingMethod)
      ? ing.cookingMethod
      : '';
  return {
    name: ing.name.trim(),
    brand: typeof ing.brand === 'string' ? ing.brand.trim() : '',
    portionValue: parseStrictFiniteNumber(ing.portionValue, `${prefix}[${idx + 1}] 份量`, {
      min: 0,
      allowZero: false,
    }),
    portionUnit: unit,
    cookingMethod: method,
    calories: parseStrictFiniteNumber(ing.calories, `${prefix}[${idx + 1}] 熱量`, { min: 0 }),
    proteinG: parseStrictFiniteNumber(ing.proteinG, `${prefix}[${idx + 1}] 蛋白質`, { min: 0 }),
    fatG: parseStrictFiniteNumber(ing.fatG, `${prefix}[${idx + 1}] 脂肪`, { min: 0 }),
    carbsG: parseStrictFiniteNumber(ing.carbsG, `${prefix}[${idx + 1}] 碳水`, { min: 0 }),
    fiberG: parseStrictFiniteNumber(ing.fiberG ?? 0, `${prefix}[${idx + 1}] 膳食纖維`, { min: 0 }),
    ...(isValidFiberSource(ing.fiberSource) ? { fiberSource: ing.fiberSource } : {}),
    ...(isValidFiberConfidence(ing.fiberConfidence) ? { fiberConfidence: ing.fiberConfidence } : {}),
    ...(typeof ing.fiberUpdatedAt === 'string' && ing.fiberUpdatedAt.trim()
      ? { fiberUpdatedAt: ing.fiberUpdatedAt }
      : {}),
    sodiumMg: parseStrictFiniteNumber(ing.sodiumMg ?? 0, `${prefix}[${idx + 1}] 鈉`, { min: 0 }),
    oilAddedG: parseStrictFiniteNumber(ing.oilAddedG ?? 0, `${prefix}[${idx + 1}] 額外用油`, {
      min: 0,
    }),
    seasonings: typeof ing.seasonings === 'string' ? ing.seasonings.trim() : '',
    riskTags: Array.isArray(ing.riskTags)
      ? ing.riskTags.filter((t) => RISK_TAG_OPTIONS.includes(t))
      : [],
  };
}

/**
 * Validates favoriteMealTemplates on profile load or JSON backup restore.
 * Missing/null/undefined defaults to [] for full v2/v3/v4/v5 backup compatibility.
 */
function normalizeMealTemplatesArray(rawTemplates, now = new Date().toISOString()) {
  if (rawTemplates === undefined || rawTemplates === null) return [];
  if (!Array.isArray(rawTemplates)) {
    throw new Error('備份檔案格式錯誤：profile.favoriteMealTemplates 必須為陣列。');
  }
  const allowedMealTypes = ['breakfast', 'lunch', 'dinner', 'snacks', 'drinks'];
  return rawTemplates.map((tpl, idx) => {
    if (!tpl || typeof tpl !== 'object' || Array.isArray(tpl)) {
      throw new Error(`favoriteMealTemplates 第 ${idx + 1} 筆資料格式無效。`);
    }
    if (typeof tpl.name !== 'string' || !tpl.name.trim()) {
      throw new Error(`favoriteMealTemplates 第 ${idx + 1} 筆缺少餐單名稱。`);
    }
    if (!Array.isArray(tpl.ingredients) || tpl.ingredients.length === 0) {
      throw new Error(`favoriteMealTemplates「${tpl.name}」至少需要包含 1 項食材。`);
    }
    return {
      id: typeof tpl.id === 'string' && tpl.id.trim() ? tpl.id.trim() : generateId('meal_tpl'),
      name: tpl.name.trim(),
      defaultMealType: allowedMealTypes.includes(tpl.defaultMealType)
        ? tpl.defaultMealType
        : 'breakfast',
      ingredients: tpl.ingredients.map((ing, i) =>
        normalizeMealTemplateIngredient(ing, i, `餐單「${tpl.name.trim()}」食材`)
      ),
      createdAt: tpl.createdAt || now,
      updatedAt: tpl.updatedAt || now,
    };
  });
}

/**
 * Sums nutritional totals of a meal template using the exact same rounding rules
 * as IndexedDBRepository._buildRecalculatedSummary.
 */
function computeMealTemplateTotals(ingredients) {
  const totals = (ingredients || []).reduce(
    (acc, item) => {
      const isUnknownFiber = item?.fiberSource === 'unknown';
      return {
        calories: acc.calories + (Number(item.calories) || 0),
        protein: acc.protein + (Number(item.proteinG) || 0),
        fat: acc.fat + (Number(item.fatG) || 0),
        carbs: acc.carbs + (Number(item.carbsG) || 0),
        fiber: acc.fiber + (isUnknownFiber ? 0 : Number(item.fiberG) || 0),
        unknownFiberCount: acc.unknownFiberCount + (isUnknownFiber ? 1 : 0),
        sodium: acc.sodium + (Number(item.sodiumMg) || 0),
      };
    },
    { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, unknownFiberCount: 0, sodium: 0 }
  );
  return {
    calories: Math.round(totals.calories),
    proteinG: Math.round(totals.protein * 10) / 10,
    fatG: Math.round(totals.fat * 10) / 10,
    carbsG: Math.round(totals.carbs * 10) / 10,
    fiberG: Math.round(totals.fiber * 10) / 10,
    unknownFiberCount: totals.unknownFiberCount,
    sodiumMg: Math.round(totals.sodium),
  };
}
const RISK_TAG_OPTIONS = ['高鈉', '高油', '醃漬', '產氣', '高糖'];

const WORKOUT_TYPES = [
  'Treadmill Walking',
  'Outdoor Walking',
  'Running',
  'Dumbbell Training',
  'Strength Training',
  'Fitness Class',
  'Other',
];

const IOS_SHORTCUT_SYNC_ENDPOINT = '/api/apple-health/sync';

/**
 * Reliable RFC-4180 CSV parser supporting quoted fields, escaped quotes (""),
 * commas inside quotes, newlines inside quotes, and both CRLF and LF.
 * Throws a clear error on unclosed quotes instead of silently misparsing.
 */
function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let afterClosingQuote = false;
  let currentLine = 1;
  let rowStartLine = 1;
  let rowHasStarted = false;
  let expectedColCount = null;

  const markRowStarted = () => {
    if (!rowHasStarted) {
      rowStartLine = currentLine;
      rowHasStarted = true;
    }
  };

  const commitRow = () => {
    row.push(field.trim());
    const hasContent = row.some((cell) => cell.length > 0);
    if (hasContent) {
      if (expectedColCount === null) {
        expectedColCount = row.length;
      } else if (row.length !== expectedColCount) {
        throw new Error(
          `CSV 格式錯誤（第 ${rowStartLine} 行）：欄位數與標題列不一致（預期 ${expectedColCount} 欄，實際 ${row.length} 欄）。請檢查是否缺少欄位、多出逗號或引號格式有誤。`
        );
      }
      rows.push(row);
    }
    row = [];
    field = '';
    afterClosingQuote = false;
    rowHasStarted = false;
  };

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          afterClosingQuote = true;
        }
      } else if (ch === '\r') {
        if (csvText[i + 1] === '\n') {
          field += '\n';
          i += 1;
        } else {
          field += '\r';
        }
        currentLine += 1;
      } else if (ch === '\n') {
        field += '\n';
        currentLine += 1;
      } else {
        field += ch;
      }
    } else if (afterClosingQuote) {
      if (ch === ',') {
        row.push(field.trim());
        field = '';
        afterClosingQuote = false;
      } else if (ch === '\r') {
        if (csvText[i + 1] === '\n') i += 1;
        commitRow();
        currentLine += 1;
      } else if (ch === '\n') {
        commitRow();
        currentLine += 1;
      } else if (ch === ' ' || ch === '\t') {
        // Allow trailing horizontal whitespace after closing quote
      } else {
        throw new Error(
          `CSV 格式錯誤（第 ${currentLine} 行）：關閉引號後出現不合法字元「${ch}」（關閉引號後僅允許逗號、換行或空白）。`
        );
      }
    } else {
      if (ch === '"') {
        markRowStarted();
        if (field.trim().length > 0) {
          throw new Error(`CSV 格式錯誤（第 ${currentLine} 行）：引號出現在欄位中間。`);
        }
        field = '';
        inQuotes = true;
      } else if (ch === ',') {
        markRowStarted();
        row.push(field.trim());
        field = '';
      } else if (ch === '\r') {
        if (csvText[i + 1] === '\n') i += 1;
        commitRow();
        currentLine += 1;
      } else if (ch === '\n') {
        commitRow();
        currentLine += 1;
      } else {
        if (ch !== ' ' && ch !== '\t') markRowStarted();
        field += ch;
      }
    }
  }

  if (inQuotes) {
    throw new Error(`CSV 格式錯誤（第 ${rowStartLine} 行）：偵測到未閉合的雙引號 (unclosed quote)。`);
  }
  if (field.length > 0 || row.length > 0 || afterClosingQuote) {
    commitRow();
  }
  return rows;
}

/**
 * Extracts a validated YYYY-MM-DD date from Apple Health / CSV date strings.
 */
function extractCsvDateStr(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const candidate = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    return isValidCalendarDate(candidate) ? candidate : null;
  }
  const slashMatch = trimmed.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (slashMatch) {
    const candidate = `${slashMatch[1]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[3].padStart(2, '0')}`;
    return isValidCalendarDate(candidate) ? candidate : null;
  }
  return null;
}

/**
 * Parses and validates an Apple Health CSV export without assuming a single fixed schema.
 * Supports:
 * 1) Wide daily summary CSV (Date, Steps, Resting Energy, Active Energy, Total Energy Burned, Exercise Minutes)
 * 2) Long Apple Health record CSV (type, startDate, value, unit, sourceName, ...)
 * - Blank cells stay null (NEVER converted to 0); real 0 is preserved.
 * - Long format tracks sourceName / recordId, skips exact duplicates, avoids blindly summing
 *   conflicting multi-source records, and warns honestly when full deduplication cannot be guaranteed.
 * - Wide format merges complementary metrics on the same date and flags conflicts when the same
 *   metric has different values on the same date (never silently overwrites).
 */
function parseAppleHealthCsv(csvText) {
  if (!csvText || typeof csvText !== 'string') {
    throw new Error('CSV 檔案內容為空。');
  }
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const parsedRows = parseCsvRows(cleanText);
  if (parsedRows.length < 2) {
    throw new Error('CSV 檔案至少需要包含標題列 (header) 與一筆資料列。');
  }

  const headers = parsedRows[0];
  const lowerHeaders = headers.map((h) => h.toLowerCase());

  const findCol = (patterns) =>
    lowerHeaders.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

  // Detect Long Format (Apple Health XML-to-CSV exports: type, startDate, value, unit, sourceName)
  const typeCol = findCol(['type', 'recordtype', 'metric']);
  const startDateCol = findCol(['startdate', 'date', 'creationdate']);
  const endDateCol = findCol(['enddate']);
  const valueCol = findCol(['value', 'quantity']);
  const unitCol = findCol(['unit']);
  const sourceCol = findCol(['sourcename', 'source', 'device']);
  const recordIdCol = findCol(['recordid', 'uuid', 'id']);

  const isLongFormat = typeCol !== -1 && startDateCol !== -1 && valueCol !== -1;

  // Detect Wide Format
  const dateCol = findCol(['date', 'day', '日期']);
  const stepsCol = findCol(['step', '步數']);
  const restingCol = findCol(['resting', 'basal', '靜息']);
  const activeCol = findCol(['active energy', 'active_energy', 'active calories', 'active_kcal', '活動能量']);
  const totalCol = findCol(['total energy', 'total_energy', 'total burned', '總消耗']);
  const exerciseCol = findCol(['exercise', 'workout min', '運動時間']);

  const isWideFormat =
    !isLongFormat &&
    dateCol !== -1 &&
    (stepsCol !== -1 ||
      restingCol !== -1 ||
      activeCol !== -1 ||
      totalCol !== -1 ||
      exerciseCol !== -1);

  if (!isLongFormat && !isWideFormat) {
    throw new Error(
      `無法辨識此 CSV 欄位格式（偵測到的標題：${headers.slice(0, 6).join(', ')}）。請確認包含 Date 與 Steps / Resting Energy / Active Energy / Total Energy Burned / Exercise Minutes，或 Apple Health 標準 type, startDate, value, unit 欄位。`
    );
  }

  const byDate: Record<string, any> = {};
  const detectedMetrics = new Set();
  const warnings = [];
  const conflicts = [];
  let invalidRowCount = 0;
  let skippedEmptyCount = 0;
  let duplicateRowCount = 0;

  const ensureDateBucket = (d) => {
    if (!byDate[d]) {
      byDate[d] = {
        date: d,
        steps: null,
        restingEnergyKcal: null,
        activeEnergyKcal: null,
        totalEnergyBurnedKcal: null,
        exerciseMinutes: null,
        source: 'apple_health_csv',
        sourceDetails: [],
      };
    }
    return byDate[d];
  };

  const toKcal = (val, unitStr = '') => {
    const u = String(unitStr || '').toLowerCase();
    if (u.includes('kj')) return val / 4.184;
    return val;
  };

  if (isLongFormat) {
    if (sourceCol === -1 && recordIdCol === -1) {
      warnings.push(
        '此 Long CSV 缺少 sourceName / recordId 欄位，無法保證跨裝置（如 iPhone 與 Apple Watch）重疊紀錄已完全去重，匯入後請核對每日總數。'
      );
    }

    const seenKeys = new Set();
    // Group sums by date -> metric -> sourceName to avoid blindly summing duplicate sources
    const perDateMetricSource: Record<string, Record<string, Record<string, number>>> = {};
    const multiSourceWarned = new Set();

    for (let i = 1; i < parsedRows.length; i++) {
      const cols = parsedRows[i];
      const dateStr = extractCsvDateStr(cols[startDateCol]);
      const rawValStr = cols[valueCol] == null ? '' : String(cols[valueCol]).trim();
      const rawType = String(cols[typeCol] || '').toLowerCase();
      const unitStr = unitCol !== -1 ? cols[unitCol] || '' : '';
      const sourceName = sourceCol !== -1 && cols[sourceCol] ? String(cols[sourceCol]).trim() : 'unknown_source';
      const recId = recordIdCol !== -1 && cols[recordIdCol] ? String(cols[recordIdCol]).trim() : '';
      const startRaw = cols[startDateCol] || '';
      const endRaw = endDateCol !== -1 ? cols[endDateCol] || '' : '';

      if (!dateStr) {
        invalidRowCount += 1;
        continue;
      }
      // Blank value must NOT become 0
      if (rawValStr === '') {
        skippedEmptyCount += 1;
        continue;
      }
      const rawVal = Number(rawValStr);
      if (!Number.isFinite(rawVal) || rawVal < 0) {
        invalidRowCount += 1;
        continue;
      }

      // Exact duplicate row detection
      const dedupKey = recId
        ? `id:${recId}|${rawType}`
        : `${rawType}|${startRaw}|${endRaw}|${rawValStr}|${unitStr}|${sourceName}`;
      if (seenKeys.has(dedupKey)) {
        duplicateRowCount += 1;
        continue;
      }
      seenKeys.add(dedupKey);

      let metricKey = null;
      let normalizedVal = rawVal;
      if (rawType.includes('step')) {
        metricKey = 'steps';
        detectedMetrics.add('Steps');
      } else if (rawType.includes('basal') || rawType.includes('resting')) {
        metricKey = 'restingEnergyKcal';
        normalizedVal = toKcal(rawVal, unitStr);
        detectedMetrics.add('Resting Energy');
      } else if (
        rawType.includes('activeenergy') ||
        rawType.includes('active_energy') ||
        rawType.includes('active calories')
      ) {
        metricKey = 'activeEnergyKcal';
        normalizedVal = toKcal(rawVal, unitStr);
        detectedMetrics.add('Active Energy');
      } else if (rawType.includes('totalenergy') || rawType.includes('total_energy')) {
        metricKey = 'totalEnergyBurnedKcal';
        normalizedVal = toKcal(rawVal, unitStr);
        detectedMetrics.add('Total Energy Burned');
      } else if (rawType.includes('exercisetime') || rawType.includes('exercise_min')) {
        metricKey = 'exerciseMinutes';
        detectedMetrics.add('Exercise Minutes');
      } else {
        continue;
      }

      if (!perDateMetricSource[dateStr]) perDateMetricSource[dateStr] = {};
      if (!perDateMetricSource[dateStr][metricKey]) perDateMetricSource[dateStr][metricKey] = {};
      const srcMap = perDateMetricSource[dateStr][metricKey];
      srcMap[sourceName] = (srcMap[sourceName] || 0) + normalizedVal;
    }

    for (const [dateStr, metricMap] of Object.entries(perDateMetricSource)) {
      const bucket = ensureDateBucket(dateStr);
      const dateSources = new Set();
      const sourceBreakdown = {};

      for (const [metricKey, srcMap] of Object.entries(metricMap)) {
        const sources = Object.keys(srcMap);
        sources.forEach((s) => dateSources.add(s));
        const roundedBySource = {};
        for (const s of sources) {
          roundedBySource[s] = Math.round(srcMap[s]);
        }

        if (sources.length === 1) {
          const onlySource = sources[0];
          bucket[metricKey] = roundedBySource[onlySource];
          sourceBreakdown[metricKey] = {
            selectedSource: onlySource,
            selectedValue: roundedBySource[onlySource],
            allSources: roundedBySource,
            isUnknownSource: onlySource === 'unknown_source',
          };
        } else if (sources.length > 1) {
          // Avoid blindly summing overlapping sources; preserve ALL sources in sourceBreakdown (never silently discard)
          const watchSource = sources.find((s) => s.toLowerCase().includes('watch'));
          const preferred = watchSource || sources[0];
          bucket[metricKey] = roundedBySource[preferred];
          sourceBreakdown[metricKey] = {
            selectedSource: preferred,
            selectedValue: roundedBySource[preferred],
            allSources: roundedBySource,
            isUnknownSource: preferred === 'unknown_source',
          };
          const warnKey = `${dateStr}:${metricKey}`;
          if (!multiSourceWarned.has(warnKey)) {
            multiSourceWarned.add(warnKey);
            const detailStr = sources.map((s) => `${s}: ${roundedBySource[s]}`).join(' / ');
            warnings.push(
              `${dateStr} 的 ${metricKey} 存在多個來源（${detailStr}）。為避免重複加總，目前採用「${preferred}」並於紀錄中完整保留其他來源數值；注意：Apple Watch 來源不保證必然是完整每日總量（例如未佩戴時段由 iPhone 記錄），請依實際狀況核對。`
            );
          }
        }
      }
      bucket.sourceDetails = Array.from(dateSources);
      bucket.sourceBreakdown = sourceBreakdown;
    }
  } else {
    const metricDefs = [
      { col: stepsCol, key: 'steps', label: 'Steps', isEnergy: false },
      { col: restingCol, key: 'restingEnergyKcal', label: 'Resting Energy', isEnergy: true },
      { col: activeCol, key: 'activeEnergyKcal', label: 'Active Energy', isEnergy: true },
      { col: totalCol, key: 'totalEnergyBurnedKcal', label: 'Total Energy Burned', isEnergy: true },
      { col: exerciseCol, key: 'exerciseMinutes', label: 'Exercise Minutes', isEnergy: false },
    ];

    for (let i = 1; i < parsedRows.length; i++) {
      const cols = parsedRows[i];
      const dateStr = extractCsvDateStr(cols[dateCol]);
      if (!dateStr) {
        invalidRowCount += 1;
        continue;
      }

      const rowValues = {};
      let hasInvalidCell = false;
      let hasAnyValue = false;

      for (const def of metricDefs) {
        if (def.col === -1) continue;
        const raw = cols[def.col] == null ? '' : String(cols[def.col]).trim();
        if (raw === '') continue; // Blank stays null; real '0' is parsed below
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0) {
          hasInvalidCell = true;
          break;
        }
        const finalNum =
          def.isEnergy && lowerHeaders[def.col].includes('kj') ? num / 4.184 : num;
        rowValues[def.key] = Math.round(finalNum);
        hasAnyValue = true;
      }

      if (hasInvalidCell) {
        invalidRowCount += 1;
        continue;
      }
      if (!hasAnyValue) {
        skippedEmptyCount += 1;
        continue;
      }

      const bucket = ensureDateBucket(dateStr);
      for (const def of metricDefs) {
        if (rowValues[def.key] === undefined) continue;
        const incoming = rowValues[def.key];
        const existing = bucket[def.key];
        if (existing === null) {
          bucket[def.key] = incoming;
          detectedMetrics.add(def.label);
        } else if (existing === incoming) {
          duplicateRowCount += 1;
        } else {
          // Do NOT silently overwrite conflicting values on the same date
          conflicts.push(
            `${dateStr} 的 ${def.label} 出現多個不同數值（保留 ${existing}，忽略衝突值 ${incoming}）`
          );
        }
      }
    }
  }

  const records = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));

  if (records.length === 0) {
    throw new Error('CSV 檔案中沒有找到任何有效的日期與活動數值可供匯入。');
  }

  return {
    format: isLongFormat ? 'Apple Health 明細格式 (Long CSV)' : '每日活動彙總格式 (Wide CSV)',
    records,
    detectedMetrics: Array.from(detectedMetrics),
    dateRange: { start: records[0].date, end: records[records.length - 1].date },
    invalidRowCount,
    skippedEmptyCount,
    duplicateRowCount,
    warnings,
    conflicts,
  };
}

// ============================================================================
// 4C. PHASE 4 — MENSTRUAL CYCLE & BLOATING CORRELATION ENGINE (NO 28-DAY ASSUMPTION)
// ============================================================================
const FLOW_INTENSITY_OPTIONS = [
  { id: 'Light', label: '少量 Light' },
  { id: 'Medium', label: '適中 Medium' },
  { id: 'Heavy', label: '較多 Heavy' },
];

const SYMPTOM_FIELDS = [
  { key: 'bloating', label: '腹脹', en: 'Bloating' },
  { key: 'waterRetention', label: '水腫', en: 'Water Retention' },
  { key: 'constipation', label: '便秘', en: 'Constipation' },
  { key: 'breastTenderness', label: '胸脹', en: 'Breast Tenderness' },
  { key: 'fatigue', label: '疲倦', en: 'Fatigue' },
  { key: 'mood', label: '情緒波動', en: 'Mood' },
];

/**
 * Computes actual cycle lengths and average cycle length strictly from recorded periods.
 * - Never assumes a 28-day cycle.
 * - Returns avgCycleLengthDays = null until at least 2 period start dates exist.
 * - Handles irregular and incomplete cycles gracefully.
 */
function computeCycleAnalytics(cycleRecords) {
  const validRecords = [...(cycleRecords || [])]
    .filter((c) => c && isValidCalendarDate(c.startDate))
    .sort((a, b) => {
      const cmp = a.startDate.localeCompare(b.startDate);
      if (cmp !== 0) return cmp;
      return (a.updatedAt || a.createdAt || '').localeCompare(b.updatedAt || b.createdAt || '');
    });

  // Defensive deduplication by startDate so duplicates cannot inflate interval counts or averages
  const byStartDate = new Map();
  const duplicateStartDateSet = new Set();
  for (const rec of validRecords) {
    if (byStartDate.has(rec.startDate)) {
      duplicateStartDateSet.add(rec.startDate);
      const prev = byStartDate.get(rec.startDate);
      // Prefer a record that has an endDate; otherwise keep the more recently updated one
      if (!prev.endDate && rec.endDate) {
        byStartDate.set(rec.startDate, rec);
      } else if (Boolean(prev.endDate) === Boolean(rec.endDate)) {
        byStartDate.set(rec.startDate, rec);
      }
    } else {
      byStartDate.set(rec.startDate, rec);
    }
  }

  const uniqueSortedAsc = Array.from(byStartDate.values()).sort((a, b) =>
    a.startDate.localeCompare(b.startDate)
  );
  const duplicateStartDates = Array.from(duplicateStartDateSet).sort();

  const lengths = [];
  for (let i = 1; i < uniqueSortedAsc.length; i++) {
    const diff = daysBetweenDateStr(uniqueSortedAsc[i - 1].startDate, uniqueSortedAsc[i].startDate);
    if (diff > 0) {
      lengths.push({
        fromStartDate: uniqueSortedAsc[i - 1].startDate,
        toStartDate: uniqueSortedAsc[i].startDate,
        days: diff,
      });
    }
  }

  const avgCycleLengthDays =
    lengths.length > 0
      ? Math.round((lengths.reduce((acc, item) => acc + item.days, 0) / lengths.length) * 10) / 10
      : null;

  const minLength = lengths.length > 0 ? Math.min(...lengths.map((l) => l.days)) : null;
  const maxLength = lengths.length > 0 ? Math.max(...lengths.map((l) => l.days)) : null;
  const hasNotableVariation = lengths.length >= 2 && maxLength - minLength >= 7;

  return {
    sortedAsc: uniqueSortedAsc,
    lengths,
    intervalCount: lengths.length,
    avgCycleLengthDays,
    minLength,
    maxLength,
    hasNotableVariation,
    duplicateStartDates,
    latestCycle: uniqueSortedAsc.length > 0 ? uniqueSortedAsc[uniqueSortedAsc.length - 1] : null,
  };
}

/**
 * Resolves effective [startDate, effectiveEnd] intervals for actual recorded periods.
 * Rules:
 * 1. Completed period (valid endDate >= startDate): uses actual [startDate, endDate].
 * 2. Incomplete period (endDate === null):
 *    - If a later actual period startDate exists, caps at min(todayStr, nextStartDate - 1 day)
 *      so it NEVER extends into or overlaps the next recorded period.
 *    - If no later actual period exists, classifies [startDate, todayStr] as an ongoing period.
 * 3. Future dates (> todayStr) are NEVER classified as actual period days.
 */
function resolveEffectivePeriodIntervals(cycleRecords, todayStr = getTorontoDateStr()) {
  const validSorted = [...(cycleRecords || [])]
    .filter((c) => c && isValidCalendarDate(c.startDate))
    .sort((a, b) => {
      const cmp = a.startDate.localeCompare(b.startDate);
      if (cmp !== 0) return cmp;
      return (a.id || '').localeCompare(b.id || '');
    });

  const intervals = [];
  for (let i = 0; i < validSorted.length; i++) {
    const cyc = validSorted[i];
    // Find the first strictly later actual period startDate
    let nextLaterStart = null;
    for (let j = i + 1; j < validSorted.length; j++) {
      if (validSorted[j].startDate > cyc.startDate) {
        nextLaterStart = validSorted[j].startDate;
        break;
      }
    }

    const hasActualEnd =
      cyc.endDate && isValidCalendarDate(cyc.endDate) && cyc.endDate >= cyc.startDate;

    if (hasActualEnd) {
      intervals.push({
        id: cyc.id,
        startDate: cyc.startDate,
        actualEndDate: cyc.endDate,
        effectiveEnd: cyc.endDate,
        isOngoing: false,
      });
    } else {
      // Incomplete / ongoing period: never extend into future (> todayStr) or into next recorded period
      if (cyc.startDate > todayStr) {
        continue;
      }
      if (nextLaterStart) {
        const dayBeforeNext = shiftDateStr(nextLaterStart, -1);
        const cappedEnd = dayBeforeNext < todayStr ? dayBeforeNext : todayStr;
        if (cappedEnd >= cyc.startDate) {
          intervals.push({
            id: cyc.id,
            startDate: cyc.startDate,
            actualEndDate: null,
            effectiveEnd: cappedEnd,
            isOngoing: false,
          });
        }
      } else {
        intervals.push({
          id: cyc.id,
          startDate: cyc.startDate,
          actualEndDate: null,
          effectiveEnd: todayStr,
          isOngoing: true,
        });
      }
    }
  }
  return intervals;
}

/**
 * Classifies a given date against ACTUAL recorded menstrual periods only.
 * - Never classifies future dates (> todayStr) as actual period days.
 * - Handles ongoing periods (endDate: null) consistently across calendar, status, and analytics.
 * - Never generates predicted period dates.
 */
function getRecordedCyclePhaseForDate(dateStr, cycleRecords, todayStr = getTorontoDateStr()) {
  if (!isValidCalendarDate(dateStr) || !Array.isArray(cycleRecords) || cycleRecords.length === 0) {
    return { phase: 'unrecorded', label: '尚未建立週期紀錄', periodDay: null, isOngoing: false };
  }

  const intervals = resolveEffectivePeriodIntervals(cycleRecords, todayStr);

  // 1. Check actual period days (strictly <= todayStr)
  if (dateStr <= todayStr) {
    // If overlapping records exist, prefer the period with the latest startDate
    let matched = null;
    for (const iv of intervals) {
      if (dateStr >= iv.startDate && dateStr <= iv.effectiveEnd) {
        if (!matched || iv.startDate >= matched.startDate) {
          matched = iv;
        }
      }
    }
    if (matched) {
      const dayNum = daysBetweenDateStr(matched.startDate, dateStr) + 1;
      return {
        phase: 'period',
        label: matched.isOngoing
          ? `經期第 ${dayNum} 天（進行中）`
          : `經期第 ${dayNum} 天（實際紀錄）`,
        periodDay: dayNum,
        isOngoing: matched.isOngoing,
      };
    }
  }

  // 2. Pre-period (1–7 days before an actual recorded startDate)
  for (const iv of intervals) {
    const daysBeforeStart = daysBetweenDateStr(dateStr, iv.startDate);
    if (daysBeforeStart >= 1 && daysBeforeStart <= 7) {
      return {
        phase: 'pre',
        label: `經前 ${daysBeforeStart} 天（實際對照）`,
        periodDay: null,
        isOngoing: false,
      };
    }
  }

  // 3. Post-period (1–7 days after an ACTUAL recorded endDate only; never after an ongoing period)
  for (const iv of intervals) {
    if (!iv.actualEndDate) continue;
    const daysAfterEnd = daysBetweenDateStr(iv.actualEndDate, dateStr);
    if (daysAfterEnd >= 1 && daysAfterEnd <= 7) {
      return {
        phase: 'post',
        label: `經後 ${daysAfterEnd} 天（實際對照）`,
        periodDay: null,
        isOngoing: false,
      };
    }
  }

  return { phase: 'other', label: '一般日（非已記錄經期前後）', periodDay: null, isOngoing: false };
}

/**
 * Computes observational associations between weight, bloating/water retention,
 * recorded cycle phases, and lifestyle factors (sleep, sodium, water, exercise).
 * Never makes causal or medical claims; explicitly reports valid sample counts and insufficient data.
 */
function computeWeightBloatingCorrelation({
  weightRecords,
  dailySymptomsMap,
  cycleRecords,
  dailySummariesMap,
  allFoodItems,
  todayStr = getTorontoDateStr(),
}: {
  weightRecords: WeightRecord[];
  dailySymptomsMap: Record<string, DailySymptom>;
  cycleRecords: CycleRecord[];
  dailySummariesMap: Record<string, DailySummary>;
  allFoodItems: FoodItem[];
  todayStr?: string;
}) {
  const foodsByDate = {};
  for (const fi of allFoodItems || []) {
    if (fi.isIncluded === false) continue;
    if (!foodsByDate[fi.date]) foodsByDate[fi.date] = { count: 0, sodiumMg: 0, carbsG: 0 };
    foodsByDate[fi.date].count += 1;
    foodsByDate[fi.date].sodiumMg += Number(fi.sodiumMg) || 0;
    foodsByDate[fi.date].carbsG += Number(fi.carbsG) || 0;
  }

  const weightsByDate = {};
  for (const w of weightRecords || []) {
    weightsByDate[w.date] = w;
  }

  // 1. Phase-based Weight & Bloating comparison (Pre / Period / Post / Other)
  const phaseBuckets = {
    pre: { label: '經前 (前1–7天)', weights: [], bloating: [], waterRet: [] },
    period: { label: '經期 (實際紀錄)', weights: [], bloating: [], waterRet: [] },
    post: { label: '經後 (後1–7天)', weights: [], bloating: [], waterRet: [] },
    other: { label: '其他一般日', weights: [], bloating: [], waterRet: [] },
  };

  const allDates = Array.from(
    new Set([...Object.keys(weightsByDate), ...Object.keys(dailySymptomsMap || {})])
  ).sort();

  for (const d of allDates) {
    const info = getRecordedCyclePhaseForDate(d, cycleRecords, todayStr);
    const key = phaseBuckets[info.phase] ? info.phase : 'other';
    if (weightsByDate[d]) phaseBuckets[key].weights.push(weightsByDate[d].weightKg);
    const sym = dailySymptomsMap?.[d];
    if (sym?.bloating != null) phaseBuckets[key].bloating.push(sym.bloating);
    if (sym?.waterRetention != null) phaseBuckets[key].waterRet.push(sym.waterRetention);
  }

  const avgOrNull = (arr, decimals = 1) =>
    arr.length > 0
      ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(decimals))
      : null;

  const phaseComparison = Object.entries(phaseBuckets).map(([key, b]) => ({
    key,
    label: b.label,
    avgWeight: avgOrNull(b.weights, 2),
    weightSamples: b.weights.length,
    avgBloating: avgOrNull(b.bloating, 1),
    bloatingSamples: b.bloating.length,
    avgWaterRetention: avgOrNull(b.waterRet, 1),
  }));

  // 2. Co-occurrence of bloating/water-retention (>= 3) with short-term weight spikes (>= +0.3 kg vs previous recorded weight)
  const sortedWeightsAsc = [...(weightRecords || [])].sort((a, b) => a.date.localeCompare(b.date));
  let spikeDaysWithSymptomLog = 0;
  let spikeDaysWithHighBloating = 0;
  for (let i = 1; i < sortedWeightsAsc.length; i++) {
    const prev = sortedWeightsAsc[i - 1];
    const curr = sortedWeightsAsc[i];
    if (curr.weightKg - prev.weightKg >= 0.3) {
      const sym = dailySymptomsMap?.[curr.date];
      if (sym && (sym.bloating != null || sym.waterRetention != null)) {
        spikeDaysWithSymptomLog += 1;
        if ((sym.bloating ?? 0) >= 3 || (sym.waterRetention ?? 0) >= 3) {
          spikeDaysWithHighBloating += 1;
        }
      }
    }
  }

  // 3. Observational Lifestyle Factors vs High Bloating/Water-Retention (>= 3)
  // Missing values remain null (never treated as 0)
  const highDays = [];
  const lowDays = [];
  for (const [d, sym] of Object.entries(dailySymptomsMap || {})) {
    if (sym.bloating == null && sym.waterRetention == null) continue;
    const maxScore = Math.max(sym.bloating ?? 0, sym.waterRetention ?? 0);
    const prevDate = shiftDateStr(d, -1);
    const prevFood = foodsByDate[prevDate];
    const sum = dailySummariesMap?.[d];
    const entry = {
      date: d,
      sleepHours: sym.sleepHours ?? null,
      prevSodiumMg: prevFood && prevFood.count > 0 ? Math.round(prevFood.sodiumMg) : null,
      prevCarbsG: prevFood && prevFood.count > 0 ? Math.round(prevFood.carbsG * 10) / 10 : null,
      waterMl: sum && sum.waterMl > 0 ? sum.waterMl : null,
      exerciseMinutes: sum?.exerciseMinutes != null ? sum.exerciseMinutes : null,
    };
    if (maxScore >= 3) highDays.push(entry);
    else lowDays.push(entry);
  }

  const analyzeFactor = (label, field, unit) => {
    const highVals = highDays.map((x) => x[field]).filter((v) => v != null);
    const lowVals = lowDays.map((x) => x[field]).filter((v) => v != null);
    const validSampleCount = highVals.length + lowVals.length;
    if (highVals.length < 2 || lowVals.length < 2) {
      return {
        label,
        status: '資料不足',
        validSampleCount,
        highSampleCount: highVals.length,
        lowSampleCount: lowVals.length,
        detail: `有效樣本共 ${validSampleCount} 筆（高症狀日 ${highVals.length} 筆、低症狀日 ${lowVals.length} 筆；各需至少 2 筆才可進行觀察性對照）`,
      };
    }
    const hAvg = avgOrNull(highVals, 1);
    const lAvg = avgOrNull(lowVals, 1);
    const hasDiff = Math.abs(hAvg - lAvg) >= 0.1;
    return {
      label,
      status: hasDiff ? '觀察到數值差異（非因果）' : '兩組平均相近',
      validSampleCount,
      highSampleCount: highVals.length,
      lowSampleCount: lowVals.length,
      detail: `有效樣本 ${validSampleCount} 筆（高症狀日 ${highVals.length} 筆平均 ${hAvg}${unit} vs 低症狀日 ${lowVals.length} 筆平均 ${lAvg}${unit}）`,
    };
  };

  const lifestyleAssociations = [
    analyzeFactor('睡眠時數', 'sleepHours', ' 小時'),
    analyzeFactor('前一日鈉攝取', 'prevSodiumMg', ' mg'),
    analyzeFactor('前一日碳水攝取', 'prevCarbsG', ' g'),
    analyzeFactor('當日飲水量', 'waterMl', ' ml'),
    analyzeFactor('當日運動時間', 'exerciseMinutes', ' 分鐘'),
  ];

  // 4. Waist trend (latest vs earliest recorded waist)
  const waistList = sortedWeightsAsc.filter((w) => w.waistCm != null);
  const waistSummary =
    waistList.length >= 2
      ? {
          latest: waistList[waistList.length - 1].waistCm,
          earliest: waistList[0].waistCm,
          diff: Number((waistList[waistList.length - 1].waistCm - waistList[0].waistCm).toFixed(1)),
          count: waistList.length,
        }
      : waistList.length === 1
      ? { latest: waistList[0].waistCm, earliest: waistList[0].waistCm, diff: null, count: 1 }
      : null;

  return {
    phaseComparison,
    spikeDaysWithSymptomLog,
    spikeDaysWithHighBloating,
    lifestyleAssociations,
    waistSummary,
  };
}

// ============================================================================
// 4D. PHASE 5 — WEIGHT, BODY FAT & LONG-TERM PROGRESS ANALYTICS ENGINE
// ============================================================================
/**
 * Computes long-term weight, body-fat, body-measurement, and target-progress analytics
 * strictly from actual recorded weight_records.
 * - Never fabricates missing dates or interpolates missing measurements as actual data.
 * - Never converts missing body-fat, waist, or hip values to 0.
 * - Uses 7-calendar-day windows for moving averages (not 7 records).
 * - Produces strictly neutral, descriptive insights without causal or medical claims.
 */
function computeLongTermProgressAnalytics({ weightRecords, profile, range = '30d' }) {
  const toStrictOptionalNumber = (val) => {
    if (val === null || val === undefined || typeof val === 'boolean') return null;
    if (typeof val === 'string' && val.trim() === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  };

  const validAsc = [...(weightRecords || [])]
    .map((r) => {
      if (!r || !isValidCalendarDate(r.date)) return null;
      const w = toStrictOptionalNumber(r.weightKg);
      if (w === null || w <= 0) return null;
      return {
        ...r,
        weightKg: w,
        bodyFatPct: toStrictOptionalNumber(r.bodyFatPct),
        waistCm: toStrictOptionalNumber(r.waistCm),
        hipCm: toStrictOptionalNumber(r.hipCm),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalRecords = validAsc.length;
  const latestRec = totalRecords > 0 ? validAsc[totalRecords - 1] : null;
  const prevRec = totalRecords >= 2 ? validAsc[totalRecords - 2] : null;
  const earliestRec = totalRecords > 0 ? validAsc[0] : null;
  const latestDate = latestRec ? latestRec.date : null;

  const weightDeltaFromPrev =
    latestRec && prevRec
      ? Number((latestRec.weightKg - prevRec.weightKg).toFixed(2))
      : null;

  const overallWeightDelta =
    latestRec && earliestRec && totalRecords >= 2
      ? Number((latestRec.weightKg - earliestRec.weightKg).toFixed(2))
      : null;
  const overallSpanDays =
    latestRec && earliestRec && totalRecords >= 2
      ? daysBetweenDateStr(earliestRec.date, latestRec.date)
      : null;

  // Compute 7-calendar-day moving average for each actual recorded date (never fabricating dates)
  const fullWeightSeries = validAsc.map((rec) => {
    const winStart = shiftDateStr(rec.date, -6);
    const inWindow = validAsc.filter((x) => x.date >= winStart && x.date <= rec.date);
    const avg7 =
      inWindow.length > 0
        ? Number((inWindow.reduce((acc, x) => acc + x.weightKg, 0) / inWindow.length).toFixed(2))
        : null;
    return {
      date: rec.date,
      name: rec.date.slice(5),
      actualWeightKg: Number(rec.weightKg.toFixed(2)),
      movingAvg7d: avg7,
      movingAvg7dSamples: inWindow.length,
    };
  });

  const latestMovingAvgPoint =
    fullWeightSeries.length > 0 ? fullWeightSeries[fullWeightSeries.length - 1] : null;

  // Filter series by selected range anchored to latest recorded date
  const rangeDaysMap = { '7d': 7, '30d': 30, '90d': 90 };
  const rangeWindowStart =
    latestDate && rangeDaysMap[range]
      ? shiftDateStr(latestDate, -(rangeDaysMap[range] - 1))
      : null;

  const filterByRange = (arr) =>
    rangeWindowStart ? arr.filter((item) => item.date >= rangeWindowStart) : arr;

  const weightChartData = filterByRange(fullWeightSeries);

  // Recent 7-calendar-day fluctuation (anchored to latestDate)
  const recent7Start = latestDate ? shiftDateStr(latestDate, -6) : null;
  const recent7Records = recent7Start
    ? validAsc.filter((r) => r.date >= recent7Start && r.date <= latestDate)
    : [];
  const recentFluctuation =
    recent7Records.length >= 2
      ? (() => {
          const vals = recent7Records.map((r) => r.weightKg);
          const minVal = Math.min(...vals);
          const maxVal = Math.max(...vals);
          return {
            sampleCount: recent7Records.length,
            minKg: Number(minVal.toFixed(2)),
            maxKg: Number(maxVal.toFixed(2)),
            spreadKg: Number((maxVal - minVal).toFixed(2)),
          };
        })()
      : {
          sampleCount: recent7Records.length,
          minKg: null,
          maxKg: null,
          spreadKg: null,
        };

  // Helper for independent optional metric trends (Body Fat, Waist, Hip)
  const buildOptionalMetricTrend = (fieldKey, decimals = 1) => {
    const allValid = validAsc
      .filter((r) => r[fieldKey] !== null)
      .map((r) => ({
        date: r.date,
        name: r.date.slice(5),
        value: Number(r[fieldKey].toFixed(decimals)),
      }));
    const count = allValid.length;
    const latest = count > 0 ? allValid[count - 1] : null;
    const prev = count >= 2 ? allValid[count - 2] : null;
    const earliest = count > 0 ? allValid[0] : null;
    const deltaFromPrev =
      latest && prev ? Number((latest.value - prev.value).toFixed(decimals)) : null;
    const overallDelta =
      latest && earliest && count >= 2
        ? Number((latest.value - earliest.value).toFixed(decimals))
        : null;
    const ranged = filterByRange(allValid);
    return {
      sampleCount: count,
      rangedSampleCount: ranged.length,
      latestValue: latest ? latest.value : null,
      latestDate: latest ? latest.date : null,
      prevValue: prev ? prev.value : null,
      prevDate: prev ? prev.date : null,
      earliestValue: earliest ? earliest.value : null,
      earliestDate: earliest ? earliest.date : null,
      deltaFromPrev,
      overallDelta,
      chartData: ranged,
      allData: allValid,
    };
  };

  const bodyFat = buildOptionalMetricTrend('bodyFatPct', 1);
  const waist = buildOptionalMetricTrend('waistCm', 1);
  const hip = buildOptionalMetricTrend('hipCm', 1);

  // Combined waist + hip chart data (only dates where at least one actual measurement exists; missing stays null)
  const measurementsChartData = filterByRange(
    validAsc
      .filter((r) => r.waistCm !== null || r.hipCm !== null)
      .map((r) => ({
        date: r.date,
        name: r.date.slice(5),
        waistCm: r.waistCm !== null ? Number(r.waistCm.toFixed(1)) : null,
        hipCm: r.hipCm !== null ? Number(r.hipCm.toFixed(1)) : null,
      }))
  );

  // Progress vs Target (using existing profile fields)
  const targetWeightKg = profile?.targetWeightKg != null ? Number(profile.targetWeightKg) : null;
  const referenceWeightKg =
    profile?.referenceWeightKg != null ? Number(profile.referenceWeightKg) : null;
  const maintenanceMinKg =
    profile?.maintenanceMinKg != null ? Number(profile.maintenanceMinKg) : null;
  const maintenanceMaxKg =
    profile?.maintenanceMaxKg != null ? Number(profile.maintenanceMaxKg) : null;
  const targetDate = profile?.targetDate || null;

  const remainingToTargetKg =
    latestRec && targetWeightKg != null
      ? Number((latestRec.weightKg - targetWeightKg).toFixed(2))
      : null;

  let progressStatus = '尚未建立體重紀錄';
  let progressPct = null;
  if (latestRec && targetWeightKg != null) {
    const inMaintenance =
      maintenanceMinKg != null &&
      maintenanceMaxKg != null &&
      latestRec.weightKg >= maintenanceMinKg &&
      latestRec.weightKg <= maintenanceMaxKg;
    if (latestRec.weightKg <= targetWeightKg) {
      progressStatus = '已達或低於目標體重';
    } else if (inMaintenance) {
      progressStatus = '目前位於維持體重區間內';
    } else if (referenceWeightKg != null && referenceWeightKg > targetWeightKg) {
      const totalToLose = referenceWeightKg - targetWeightKg;
      const lostSoFar = referenceWeightKg - latestRec.weightKg;
      progressPct = Math.max(0, Math.min(100, Math.round((lostSoFar / totalToLose) * 100)));
      progressStatus =
        lostSoFar > 0
          ? '已呈現朝目標方向移動的紀錄'
          : '目前高於參考起始體重（請結合多日平均觀察）';
    } else {
      progressStatus = '持續追蹤中';
    }
  }

  // Neutral, descriptive long-term insights
  const describeDelta = (delta, unit, sampleCount, threshold = 0.2) => {
    if (sampleCount < 2 || delta === null) {
      return `資料不足（目前有效紀錄 ${sampleCount} 筆，需至少 2 筆才可描述趨勢）`;
    }
    const sign = delta > 0 ? '+' : '';
    if (Math.abs(delta) < threshold) {
      return `整體維持平穩（${sign}${delta} ${unit}，共 ${sampleCount} 筆紀錄）`;
    }
    return delta < 0
      ? `整體呈現下降趨勢（${delta} ${unit}，共 ${sampleCount} 筆紀錄）`
      : `整體呈現上升趨勢（+${delta} ${unit}，共 ${sampleCount} 筆紀錄）`;
  };

  const insights = {
    overallWeightText:
      totalRecords >= 2
        ? `${describeDelta(overallWeightDelta, 'kg', totalRecords, 0.2)}，紀錄區間 ${earliestRec.date} ～ ${latestRec.date}（共 ${overallSpanDays} 天）`
        : `資料不足（目前體重紀錄 ${totalRecords} 筆，需至少 2 筆不同日期紀錄才可描述整體趨勢）`,
    recentFluctuationText:
      recentFluctuation.sampleCount >= 2
        ? `最近 7 個日曆日內有 ${recentFluctuation.sampleCount} 筆紀錄，區間為 ${recentFluctuation.minKg}–${recentFluctuation.maxKg} kg（波動幅度 ${recentFluctuation.spreadKg} kg）。短期波動常受水分、鹽分、腸胃與生理週期影響，不代表脂肪增減。`
        : `最近 7 個日曆日內僅有 ${recentFluctuation.sampleCount} 筆紀錄，尚不足以觀察短期波動幅度。`,
    bodyFatText: describeDelta(bodyFat.overallDelta, '%', bodyFat.sampleCount, 0.2),
    waistText: describeDelta(waist.overallDelta, 'cm', waist.sampleCount, 0.3),
    totalRecords,
    lastRecordedDate: latestDate,
  };

  return {
    totalRecords,
    latestRec,
    prevRec,
    earliestRec,
    latestDate,
    weightDeltaFromPrev,
    overallWeightDelta,
    overallSpanDays,
    latestMovingAvg7d: latestMovingAvgPoint ? latestMovingAvgPoint.movingAvg7d : null,
    latestMovingAvg7dSamples: latestMovingAvgPoint ? latestMovingAvgPoint.movingAvg7dSamples : 0,
    weightChartData,
    weightRangedSampleCount: weightChartData.length,
    recentFluctuation,
    bodyFat,
    waist,
    hip,
    measurementsChartData,
    targetProgress: {
      currentWeightKg: latestRec ? latestRec.weightKg : null,
      referenceWeightKg,
      targetWeightKg,
      remainingToTargetKg,
      maintenanceMinKg,
      maintenanceMaxKg,
      targetDate,
      progressStatus,
      progressPct,
    },
    insights,
  };
}

// ============================================================================
// 4E. PHASE 6 — WEEKLY LIFESTYLE REVIEW & COACHING ENGINE (Mon–Sun, Toronto)
// ============================================================================
const WEEKLY_CHECKIN_FIELDS = [
  { key: 'hunger', label: '飢餓感', en: 'Hunger', hint: '1 = 幾乎不餓 · 5 = 常感飢餓' },
  { key: 'fullness', label: '飽足感', en: 'Fullness', hint: '1 = 吃不飽 · 5 = 穩定飽足' },
  { key: 'cravings', label: '零食渴望', en: 'Cravings', hint: '1 = 幾乎沒有 · 5 = 非常強烈' },
  { key: 'sleep', label: '睡眠品質', en: 'Sleep', hint: '1 = 偏淺不足 · 5 = 充裕安穩' },
  { key: 'mood', label: '情緒狀態', en: 'Mood', hint: '1 = 偏低緊繃 · 5 = 平穩愉快' },
  { key: 'energy', label: '精神活力', en: 'Energy', hint: '1 = 容易疲倦 · 5 = 精神飽滿' },
];

const ACTION_GOAL_CATEGORIES = ['飲食與蛋白', '飲水與鈉', '運動與活動', '睡眠與恢復', '生活習慣'];
const ACTION_GOAL_STATUSES = ['Pending', 'In Progress', 'Completed', 'Not Completed'];

const SUGGESTED_WEEKLY_GOALS = [
  { title: '至少 5 天達到每日蛋白質目標', category: '飲食與蛋白' },
  { title: '每日飲水達到目標水量（至少 5 天）', category: '飲水與鈉' },
  { title: '完成 2–3 次阻力／啞鈴訓練', category: '運動與活動' },
  { title: '記錄每晚睡眠時數並維持規律作息', category: '睡眠與恢復' },
  { title: '外食後隔天多補充水分與原型蔬果', category: '飲水與鈉' },
  { title: '每週記錄至少 3 次晨起體重', category: '生活習慣' },
];

/**
 * Computes a real-data-only weekly summary snapshot for [weekStartDate (Mon), weekEndDate (Sun)].
 * - For an ongoing week, only includes dates up to todayStr (America/Toronto).
 * - Never treats missing records as 0.
 * - Never computes weekly weight change when fewer than 2 weight records exist in the week.
 */
function computeWeeklyReviewSnapshot({
  weekStartDate,
  todayStr = getTorontoDateStr(),
  dailySummariesMap,
  allFoodItems,
  allActivityRecords,
  weightRecords,
  cycleRecords,
  dailySymptomsMap,
  cycleTrackingConfirmedComplete = false,
}) {
  const monday = getMondayOfWeek(weekStartDate);
  const sunday = getSundayOfWeek(monday);
  const isOngoingWeek = todayStr >= monday && todayStr <= sunday;
  const effectiveEnd = isOngoingWeek ? todayStr : sunday;

  const all7Dates = getWeekDates(monday);
  const elapsedDates = all7Dates.filter((d) => d <= effectiveEnd);
  const elapsedDaysCount = elapsedDates.length;
  const elapsedSet = new Set(elapsedDates);

  const avgOrNull = (arr, decimals = 1) =>
    arr.length > 0
      ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(decimals))
      : null;

  // 1. Food Diary (only days with at least one included food item)
  const foodByDate: Record<string, { kcal: number; p: number; f: number; c: number; sodium: number }> = {};
  for (const fi of allFoodItems || []) {
    if (fi.isIncluded === false || !elapsedSet.has(fi.date)) continue;
    if (!foodByDate[fi.date]) {
      foodByDate[fi.date] = { kcal: 0, p: 0, f: 0, c: 0, sodium: 0 };
    }
    foodByDate[fi.date].kcal += Number(fi.calories) || 0;
    foodByDate[fi.date].p += Number(fi.proteinG) || 0;
    foodByDate[fi.date].f += Number(fi.fatG) || 0;
    foodByDate[fi.date].c += Number(fi.carbsG) || 0;
    foodByDate[fi.date].sodium += Number(fi.sodiumMg) || 0;
  }
  const foodDays = Object.values(foodByDate);
  const foodCoverageDays = foodDays.length;

  // 2. Water & Activity from dailySummariesMap + allActivityRecords
  const waterVals = [];
  const stepsVals = [];
  const burnedVals = [];
  const exerciseMinVals = [];
  const activityDateSet = new Set();
  for (const d of elapsedDates) {
    const sum = dailySummariesMap?.[d];
    if (!sum) continue;
    if (sum.waterMl > 0) waterVals.push(sum.waterMl);
    if (sum.steps != null) {
      stepsVals.push(sum.steps);
      activityDateSet.add(d);
    }
    if (sum.totalEnergyBurnedKcal != null) burnedVals.push(sum.totalEnergyBurnedKcal);
    if (sum.exerciseMinutes != null) exerciseMinVals.push(sum.exerciseMinutes);
  }
  const weekWorkouts = (allActivityRecords || []).filter((a) => elapsedSet.has(a.date));
  for (const w of weekWorkouts) {
    activityDateSet.add(w.date);
  }
  const totalWorkoutMinutes = weekWorkouts.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0);

  // 3. Weight, Body Fat, Waist & Hip (only real records in elapsedDates)
  const weekWeightsAsc = (weightRecords || [])
    .filter((w) => w && elapsedSet.has(w.date) && w.weightKg != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weightCount = weekWeightsAsc.length;
  const avgWeightKg = avgOrNull(weekWeightsAsc.map((w) => Number(w.weightKg)), 2);
  const weightChangeKg =
    weightCount >= 2
      ? Number(
          (
            Number(weekWeightsAsc[weightCount - 1].weightKg) - Number(weekWeightsAsc[0].weightKg)
          ).toFixed(2)
        )
      : null;

  const bfVals = weekWeightsAsc.map((w) => w.bodyFatPct).filter((v) => v != null);
  const waistVals = weekWeightsAsc.map((w) => w.waistCm).filter((v) => v != null);
  const hipVals = weekWeightsAsc.map((w) => w.hipCm).filter((v) => v != null);

  // 4. Cycle & Bloating
  // Strictly distinguish 4 states without assuming old historical records prove current-week completeness:
  // (1) no_cycle_records: no valid cycle records exist -> periodDaysCount = null
  // (2) recorded_period: >= 1 actual recorded period day in this week -> periodDaysCount = count
  // (3) confirmed_no_period: 0 recorded period days AND user explicitly confirmed this week is complete -> periodDaysCount = 0
  // (4) completeness_unknown: historical cycle records exist, 0 period days in this week, completeness not confirmed -> periodDaysCount = null
  const hasAnyCycleRecords =
    Array.isArray(cycleRecords) &&
    cycleRecords.some((c) => c && isValidCalendarDate(c.startDate));
  let recordedPeriodDaysInWeek = 0;
  const bloatingVals = [];
  const waterRetVals = [];
  const sleepVals = [];
  let symptomDaysLogged = 0;
  for (const d of elapsedDates) {
    if (hasAnyCycleRecords) {
      const ph = getRecordedCyclePhaseForDate(d, cycleRecords, todayStr);
      if (ph.phase === 'period') recordedPeriodDaysInWeek += 1;
    }
    const sym = dailySymptomsMap?.[d];
    if (sym) {
      symptomDaysLogged += 1;
      if (sym.bloating != null) bloatingVals.push(sym.bloating);
      if (sym.waterRetention != null) waterRetVals.push(sym.waterRetention);
      if (sym.sleepHours != null) sleepVals.push(sym.sleepHours);
    }
  }

  let cycleStatus = 'no_cycle_records';
  let periodDaysCount = null;
  if (recordedPeriodDaysInWeek > 0) {
    cycleStatus = 'recorded_period';
    periodDaysCount = recordedPeriodDaysInWeek;
  } else if (cycleTrackingConfirmedComplete) {
    cycleStatus = 'confirmed_no_period';
    periodDaysCount = 0;
  } else if (hasAnyCycleRecords) {
    cycleStatus = 'completeness_unknown';
    periodDaysCount = null;
  }

  return {
    weekStartDate: monday,
    weekEndDate: sunday,
    effectiveEndDate: effectiveEnd,
    isOngoingWeek,
    elapsedDaysCount,
    coverage: {
      foodDays: foodCoverageDays,
      waterDays: waterVals.length,
      activityDays: activityDateSet.size,
      weightDays: weightCount,
      symptomDays: symptomDaysLogged,
    },
    nutrition: {
      avgCaloriesIn: avgOrNull(foodDays.map((x) => x.kcal), 0),
      avgProteinG: avgOrNull(foodDays.map((x) => x.p), 1),
      avgFatG: avgOrNull(foodDays.map((x) => x.f), 1),
      avgCarbsG: avgOrNull(foodDays.map((x) => x.c), 1),
      avgSodiumMg: avgOrNull(foodDays.map((x) => x.sodium), 0),
      avgWaterMl: avgOrNull(waterVals, 0),
    },
    activity: {
      workoutCount: weekWorkouts.length,
      totalWorkoutMinutes: weekWorkouts.length > 0 ? Math.round(totalWorkoutMinutes) : null,
      avgSteps: avgOrNull(stepsVals, 0),
      avgBurnedKcal: avgOrNull(burnedVals, 0),
      avgExerciseMinutes: avgOrNull(exerciseMinVals, 0),
    },
    body: {
      weightSamples: weightCount,
      avgWeightKg,
      firstWeightKg: weightCount > 0 ? Number(weekWeightsAsc[0].weightKg) : null,
      lastWeightKg: weightCount > 0 ? Number(weekWeightsAsc[weightCount - 1].weightKg) : null,
      weightChangeKg,
      avgBodyFatPct: avgOrNull(bfVals, 1),
      bodyFatSamples: bfVals.length,
      avgWaistCm: avgOrNull(waistVals, 1),
      waistSamples: waistVals.length,
      avgHipCm: avgOrNull(hipVals, 1),
      hipSamples: hipVals.length,
    },
    cycleAndBloating: {
      cycleStatus,
      periodDaysCount,
      avgBloating: avgOrNull(bloatingVals, 1),
      bloatingSamples: bloatingVals.length,
      avgWaterRetention: avgOrNull(waterRetVals, 1),
      waterRetentionSamples: waterRetVals.length,
      avgSleepHours: avgOrNull(sleepVals, 1),
      sleepSamples: sleepVals.length,
    },
  };
}

/**
 * Deterministic signature of a weekly summary snapshot's derived source-data metrics.
 * Used to detect when underlying source records for a saved week's report have changed
 * without modifying or overwriting the immutable saved snapshot.
 */
function computeWeeklySnapshotSignature(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  return JSON.stringify({
    weekStartDate: snapshot.weekStartDate ?? null,
    weekEndDate: snapshot.weekEndDate ?? null,
    effectiveEndDate: snapshot.effectiveEndDate ?? null,
    isOngoingWeek: Boolean(snapshot.isOngoingWeek),
    elapsedDaysCount: snapshot.elapsedDaysCount ?? null,
    coverage: snapshot.coverage ?? null,
    nutrition: snapshot.nutrition ?? null,
    activity: snapshot.activity ?? null,
    body: snapshot.body ?? null,
    cycleAndBloating: snapshot.cycleAndBloating ?? null,
  });
}

/**
 * Deterministic local rule-based Lifestyle Insights for Weekly Review.
 * - Uses ONLY real records and saved Weekly Check-in ratings (never fabricates or fills missing data with 0).
 * - Enforces minimum data thresholds before comparing variables.
 * - Clearly separates descriptive observations from gentle optional suggestions.
 * - Never implies causation or makes medical conclusions.
 */
function computeWeeklyLifestyleInsights({
  snapshot,
  checkIn,
  prevWeekReview,
}) {
  const insights = [];
  if (!snapshot) {
    return {
      insights: [],
      insufficientReason: '需要更多紀錄：請先產生本週摘要並填寫每週檢視評分，系統才會根據實際資料整理生活觀察。',
    };
  }

  // 1. Hunger & Sleep pattern (requires both checkIn.hunger AND (checkIn.sleep OR >=2 sleepHours logs))
  const hasHunger = checkIn?.hunger != null;
  const hasSleepRating = checkIn?.sleep != null;
  const hasSleepHours = (snapshot.cycleAndBloating?.sleepSamples || 0) >= 2 && snapshot.cycleAndBloating?.avgSleepHours != null;
  if (hasHunger && (hasSleepRating || hasSleepHours)) {
    const sleepEvidence = [
      hasSleepRating ? `睡眠評分 ${checkIn.sleep}/5` : null,
      hasSleepHours
        ? `平均睡眠 ${snapshot.cycleAndBloating.avgSleepHours} 小時（${snapshot.cycleAndBloating.sleepSamples} 天紀錄）`
        : null,
    ]
      .filter(Boolean)
      .join('、');
    const isLowSleep =
      (hasSleepRating && checkIn.sleep <= 2) ||
      (hasSleepHours && snapshot.cycleAndBloating.avgSleepHours < 6.5);
    const isHighHunger = checkIn.hunger >= 4;

    insights.push({
      id: 'hunger_sleep',
      title: '飢餓感與睡眠觀察',
      evidence: `依據 1 份本週檢視（飢餓感 ${checkIn.hunger}/5）與 ${sleepEvidence}`,
      observation:
        isLowSleep && isHighHunger
          ? '本週紀錄同時出現較明顯的飢餓感與偏少／偏淺的睡眠狀態（此為同步觀察，不代表單一因果）。'
          : !isLowSleep && !isHighHunger
          ? '本週睡眠紀錄相對平穩，且主觀飢餓感維持在中低程度。'
          : '本週已同時記錄飢餓感與睡眠狀態，兩者呈現各自獨立的波動表現。',
      suggestion:
        isLowSleep && isHighHunger
          ? '可考慮在下週行動計畫中優先穩定就寢時間，並於正餐補足蛋白質與膳食纖維。'
          : null,
    });
  }

  // 2. Cravings & Fullness pattern (requires both checkIn.cravings and checkIn.fullness)
  if (checkIn?.cravings != null && checkIn?.fullness != null) {
    const highCravingsLowFullness = checkIn.cravings >= 4 && checkIn.fullness <= 2;
    const stableSatiety = checkIn.cravings <= 2 && checkIn.fullness >= 4;
    insights.push({
      id: 'cravings_fullness',
      title: '零食渴望與飽足感觀察',
      evidence: `依據 1 份本週檢視（零食渴望 ${checkIn.cravings}/5、飽足感 ${checkIn.fullness}/5）`,
      observation: highCravingsLowFullness
        ? '本週紀錄中，較高的零食渴望與偏低的餐後飽足感同時出現。'
        : stableSatiety
        ? '本週餐後飽足感評分較高，且零食渴望維持在偏低水準。'
        : '本週飽足感與零食渴望評分處於中間區間，未見極端落差。',
      suggestion: highCravingsLowFullness
        ? '可檢視午餐與晚餐的蛋白質及原型碳水份量，避免長時間空腹後才進食。'
        : null,
    });
  }

  // 3. Activity days & Weekly Hunger descriptive facts (no daily paired hunger data -> do NOT imply association)
  if ((snapshot.coverage?.activityDays || 0) >= 2 && hasHunger) {
    const actDays = snapshot.coverage.activityDays;
    const workouts = snapshot.activity?.workoutCount || 0;
    insights.push({
      id: 'activity_hunger',
      title: '本週活動天數與主觀飢餓感紀錄',
      evidence: `依據本週 ${actDays} 天活動紀錄（含 ${workouts} 次手動運動）與 1 份本週整體飢餓感評分（${checkIn.hunger}/5）`,
      observation: `本週共記錄 ${actDays} 天活動日（含 ${workouts} 次手動運動）；另於本週整體檢視中填寫飢餓感評分為 ${checkIn.hunger}/5。由於目前僅有每週單次飢餓感評分，缺乏每日配對資料，無法判斷飢餓感是否發生於活動日。`,
      suggestion: null,
    });
  }

  // 4. Co-existing Cycle, Bloating & Weight Records Summary (descriptive summary only; not a correlation claim)
  const bloatSamples = snapshot.cycleAndBloating?.bloatingSamples || 0;
  const weightSamples = snapshot.body?.weightSamples || 0;
  const periodDays = snapshot.cycleAndBloating?.periodDaysCount;
  if (
    (bloatSamples >= 2 && weightSamples >= 2) ||
    (periodDays !== null && periodDays > 0 && (bloatSamples >= 2 || weightSamples >= 2))
  ) {
    const evParts = [];
    if (periodDays !== null && periodDays > 0) {
      evParts.push(`實際經期 ${periodDays} 天`);
    } else if (snapshot.cycleAndBloating?.cycleStatus === 'confirmed_no_period') {
      evParts.push('已確認本週無經期（0 天）');
    }
    if (bloatSamples >= 2) {
      evParts.push(`腹脹平均 ${snapshot.cycleAndBloating.avgBloating}/5（${bloatSamples} 天）`);
    }
    if (weightSamples >= 2) {
      const sign = snapshot.body.weightChangeKg > 0 ? '+' : '';
      evParts.push(`體重 ${weightSamples} 筆（區間變化 ${sign}${snapshot.body.weightChangeKg} kg）`);
    }
    insights.push({
      id: 'cycle_bloating_weight',
      title: '本週週期、腹脹與體重紀錄摘要',
      evidence: `依據本週已記錄資料：${evParts.join('、')}`,
      observation:
        '此項僅彙整本週同時存在的體重、腹脹症狀與經期紀錄，不代表彼此之間存在因果關係或經期導致體重／腹脹變化，亦不構成醫學判斷。',
      suggestion: null,
    });
  }

  // 5. Consecutive Saved Weekly Reviews Comparison (requires prevWeekReview with snapshot or checkIn)
  if (prevWeekReview) {
    const compParts = [];
    const obsParts = [];

    if (
      snapshot.body?.avgWeightKg != null &&
      prevWeekReview.snapshot?.body?.avgWeightKg != null
    ) {
      const diff = Number(
        (snapshot.body.avgWeightKg - prevWeekReview.snapshot.body.avgWeightKg).toFixed(2)
      );
      const sign = diff > 0 ? '+' : '';
      compParts.push(`週均體重（上週 ${prevWeekReview.snapshot.body.avgWeightKg} kg → 本週 ${snapshot.body.avgWeightKg} kg）`);
      obsParts.push(`週平均體重較上週 ${sign}${diff} kg`);
    }
    if (
      snapshot.nutrition?.avgProteinG != null &&
      prevWeekReview.snapshot?.nutrition?.avgProteinG != null
    ) {
      const diff = Number(
        (snapshot.nutrition.avgProteinG - prevWeekReview.snapshot.nutrition.avgProteinG).toFixed(1)
      );
      const sign = diff > 0 ? '+' : '';
      compParts.push(`平均蛋白（${prevWeekReview.snapshot.nutrition.avgProteinG}g → ${snapshot.nutrition.avgProteinG}g）`);
      obsParts.push(`平均蛋白質較上週 ${sign}${diff} g`);
    }
    if (checkIn?.sleep != null && prevWeekReview.checkIn?.sleep != null) {
      const diff = checkIn.sleep - prevWeekReview.checkIn.sleep;
      const sign = diff > 0 ? '+' : '';
      compParts.push(`睡眠評分（${prevWeekReview.checkIn.sleep}/5 → ${checkIn.sleep}/5）`);
      obsParts.push(`主觀睡眠評分較上週 ${sign}${diff} 分`);
    }

    if (compParts.length > 0) {
      insights.push({
        id: 'consecutive_weeks',
        title: '連續兩週紀錄對照',
        evidence: `依據連續 2 週紀錄（${prevWeekReview.weekStartDate} 與 ${snapshot.weekStartDate}）：${compParts.join('；')}`,
        observation: `${obsParts.join('；')}。此為兩週實際紀錄的客觀對照，建議持續累積多週再評估長期趨勢。`,
        suggestion: null,
      });
    }
  }

  return {
    insights,
    insufficientReason:
      insights.length === 0
        ? '需要更多紀錄：目前本週可配對的有效紀錄或每週檢視評分尚不足（例如填寫飢餓感與睡眠評分，或累積至少 2 天症狀／體重紀錄後即可顯示觀察）。'
        : null,
  };
}

// ============================================================================
// 5. CENTRAL STATE CONTEXT (Single Source of Truth)
// ============================================================================
interface DashboardContextValue {
  todayStr: string;
  selectedDate: string;
  setSelectedDate: React.Dispatch<React.SetStateAction<string>>;
  profile: UserProfile | null;
  dailySummariesMap: Record<string, DailySummary>;
  currentSummary: DailySummary;
  weightRecords: WeightRecord[];
  currentWeightRecord: WeightRecord | null;
  allFoodItems: FoodItem[];
  currentFoodItems: FoodItem[];
  allActivityRecords: ActivityRecord[];
  currentActivityRecords: ActivityRecord[];
  appleHealthDailyMap: Record<string, AppleHealthDaily>;
  currentAppleHealthDaily: AppleHealthDaily | null;
  cycleRecords: CycleRecord[];
  cycleAnalytics: ReturnType<typeof computeCycleAnalytics>;
  dailySymptomsMap: Record<string, DailySymptom>;
  currentDailySymptom: DailySymptom | null;
  weeklyReviewsMap: Record<string, WeeklyReview>;
  bowelMovements: BowelMovement[];
  currentBowelMovements: BowelMovement[];
  loading: boolean;
  toast: { message: string; type: string; id: number } | null;
  showToast: (message: string, type?: string) => void;
  updateProfile: (newProfile: UserProfile) => Promise<UserProfile>;
  currentWaterLogs: WaterLog[];
  adjustWater: (deltaMl: number) => Promise<void>;
  removeWaterLog: (id: string) => Promise<void>;
  saveWeight: (record: Partial<WeightRecord> & { date: string; weightKg: number }) => Promise<void>;
  removeWeight: (dateStr: string) => Promise<void>;
  saveFoodItem: (itemData: Partial<FoodItem>) => Promise<FoodItem>;
  toggleFoodItem: (item: FoodItem) => Promise<void>;
  removeFoodItem: (item: FoodItem) => Promise<void>;
  saveMealTemplates: (nextTemplates: MealTemplate[], toastMsg?: string) => Promise<UserProfile | undefined>;
  logMealTemplate: (template: MealTemplate, mealType: string, targetDate?: string) => Promise<void>;
  saveActivityRecord: (recordData: Partial<ActivityRecord>) => Promise<ActivityRecord>;
  removeActivityRecord: (record: ActivityRecord) => Promise<void>;
  saveAppleHealthDaily: (dailyData: Partial<AppleHealthDaily>) => Promise<AppleHealthDaily>;
  importAppleHealthCsvRecords: (
    records: Array<Partial<AppleHealthDaily>>
  ) => Promise<{ importedCount: number; skippedDuplicateCount: number }>;
  saveCycleRecord: (recordData: Partial<CycleRecord>) => Promise<CycleRecord>;
  removeCycleRecord: (id: string) => Promise<void>;
  saveDailySymptom: (symptomData: Partial<DailySymptom>) => Promise<DailySymptom>;
  removeDailySymptom: (dateStr: string) => Promise<void>;
  saveWeeklyReview: (reviewData: Partial<WeeklyReview>, toastMsg?: string) => Promise<WeeklyReview>;
  removeWeeklyReview: (weekStartDate: string) => Promise<void>;
  saveBowelMovement: (
    recordData: Partial<BowelMovement> & { date: string; time: string }
  ) => Promise<BowelMovement>;
  removeBowelMovement: (id: string) => Promise<void>;
  exportBackup: () => Promise<void>;
  importBackup: (file: File) => Promise<void>;
  resetDatabase: () => Promise<void>;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

function DashboardProvider({ children }) {
  const [todayStr, setTodayStr] = useState(() => getTorontoDateStr());
  const [selectedDate, setSelectedDate] = useState(() => getTorontoDateStr());

  // Keep todayStr accurate across America/Toronto midnight without overwriting user's selectedDate
  useEffect(() => {
    const syncTorontoToday = () => {
      const latest = getTorontoDateStr();
      setTodayStr((prev) => (prev === latest ? prev : latest));
    };
    const intervalId = setInterval(syncTorontoToday, 30000);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncTorontoToday();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', syncTorontoToday);
    }
    return () => {
      clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', syncTorontoToday);
      }
    };
  }, []);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dailySummariesMap, setDailySummariesMap] = useState<Record<string, DailySummary>>({});
  const [weightRecords, setWeightRecords] = useState<WeightRecord[]>([]);
  const [allFoodItems, setAllFoodItems] = useState<FoodItem[]>([]);
  const [allActivityRecords, setAllActivityRecords] = useState<ActivityRecord[]>([]);
  const [appleHealthDailyMap, setAppleHealthDailyMap] = useState<Record<string, AppleHealthDaily>>({});
  const [cycleRecords, setCycleRecords] = useState<CycleRecord[]>([]);
  const [dailySymptomsMap, setDailySymptomsMap] = useState<Record<string, DailySymptom>>({});
  const [weeklyReviewsMap, setWeeklyReviewsMap] = useState<Record<string, WeeklyReview>>({});
  const [bowelMovements, setBowelMovements] = useState<BowelMovement[]>([]);
  const [allWaterLogs, setAllWaterLogs] = useState<WaterLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [toast, setToast] = useState<{ message: string; type: string; id: number } | null>(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [
        prof,
        summaries,
        weights,
        foods,
        activities,
        ahDailyList,
        cycles,
        symptoms,
        weeklyReviews,
        bowels,
        waterLogsList,
      ] = await Promise.all([
        dataRepo.getProfile(),
        dataRepo.getAllDailySummaries(),
        dataRepo.getWeightRecords(),
        dataRepo.getAllFoodItems(),
        dataRepo.getAllActivityRecords(),
        dataRepo.getAllAppleHealthDaily(),
        dataRepo.getAllCycleRecords(),
        dataRepo.getAllDailySymptoms(),
        dataRepo.getAllWeeklyReviews(),
        dataRepo.getAllBowelMovements(),
        dataRepo.getAllWaterLogs(),
      ]);
      setProfile({
        ...createDefaultProfile(),
        ...prof,
        favoriteFoods: Array.isArray(prof.favoriteFoods)
          ? prof.favoriteFoods
          : createDefaultProfile().favoriteFoods,
        favoriteMealTemplates: Array.isArray(prof.favoriteMealTemplates)
          ? prof.favoriteMealTemplates
          : [],
      });
      const map = {};
      for (const s of summaries) {
        map[s.date] = s;
      }
      setDailySummariesMap(map);
      setWeightRecords(weights);
      setAllFoodItems(foods);
      setAllActivityRecords(activities);
      const ahMap = {};
      for (const ah of ahDailyList) {
        ahMap[ah.date] = ah;
      }
      setAppleHealthDailyMap(ahMap);
      setCycleRecords(cycles);
      const symMap = {};
      for (const sym of symptoms) {
        symMap[sym.date] = sym;
      }
      setDailySymptomsMap(symMap);
      const revMap = {};
      for (const rev of weeklyReviews) {
        revMap[rev.weekStartDate] = rev;
      }
      setWeeklyReviewsMap(revMap);
      setBowelMovements(bowels);
      setAllWaterLogs(waterLogsList);
    } catch (err) {
      console.error('Failed to load IndexedDB:', err);
      showToast('讀取本地資料庫失敗，請檢查瀏覽器權限', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const currentSummary = useMemo(() => {
    return dailySummariesMap[selectedDate] || createEmptyDailySummary(selectedDate);
  }, [dailySummariesMap, selectedDate]);

  const currentWeightRecord = useMemo(() => {
    return weightRecords.find((w) => w.date === selectedDate) || null;
  }, [weightRecords, selectedDate]);

  const currentFoodItems = useMemo(() => {
    return allFoodItems.filter((f) => f.date === selectedDate);
  }, [allFoodItems, selectedDate]);

  const currentActivityRecords = useMemo(() => {
    return allActivityRecords.filter((a) => a.date === selectedDate);
  }, [allActivityRecords, selectedDate]);

  const currentAppleHealthDaily = useMemo(() => {
    return appleHealthDailyMap[selectedDate] || null;
  }, [appleHealthDailyMap, selectedDate]);

  const currentDailySymptom = useMemo(() => {
    return dailySymptomsMap[selectedDate] || null;
  }, [dailySymptomsMap, selectedDate]);

  const currentBowelMovements = useMemo(() => {
    return bowelMovements
      .filter((b) => b.date === selectedDate)
      .sort((a, b) => a.time.localeCompare(b.time) || (a.createdAt || '').localeCompare(b.createdAt || ''));
  }, [bowelMovements, selectedDate]);

  const currentWaterLogs = useMemo(() => {
    return allWaterLogs
      .filter((w) => w.date === selectedDate && w.amountMl > 0)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [allWaterLogs, selectedDate]);

  const cycleAnalytics = useMemo(() => computeCycleAnalytics(cycleRecords), [cycleRecords]);

  const updateProfile = async (newProfile) => {
    const saved = await dataRepo.saveProfile(newProfile);
    setProfile(saved);
    showToast('個人資料與營養目標已儲存');
    return saved;
  };

  const adjustWater = async (deltaMl: number) => {
    const { log, summary } = await dataRepo.addWaterLog({
      date: selectedDate,
      amountMl: deltaMl,
    });
    if (log) {
      setAllWaterLogs((prev) => [...prev, log]);
    }
    setDailySummariesMap((prev) => ({ ...prev, [selectedDate]: summary }));
    showToast(deltaMl > 0 ? `已記錄飲水 +${deltaMl} ml` : `已調整飲水 ${deltaMl} ml`);
  };

  const removeWaterLog = async (id: string) => {
    const { summary } = await dataRepo.deleteWaterLog(id, selectedDate);
    setAllWaterLogs((prev) => prev.filter((w) => w.id !== id));
    setDailySummariesMap((prev) => ({ ...prev, [selectedDate]: summary }));
    showToast('已撤銷該筆飲水紀錄');
  };

  const saveWeight = async (record) => {
    await dataRepo.upsertWeightRecord(record);
    const updatedWeights = await dataRepo.getWeightRecords();
    setWeightRecords(updatedWeights);
    showToast(`已儲存 ${record.date} 體重紀錄`);
  };

  const removeWeight = async (dateStr) => {
    await dataRepo.deleteWeightRecord(dateStr);
    const updatedWeights = await dataRepo.getWeightRecords();
    setWeightRecords(updatedWeights);
    showToast(`已刪除 ${dateStr} 體重紀錄`);
  };

  // --- Phase 2 Food Actions (Central Recalculation Pipeline) ---
  const saveFoodItem = async (itemData) => {
    const { item, summary } = await dataRepo.upsertFoodItem({
      ...itemData,
      date: itemData.date || selectedDate,
    });
    setAllFoodItems((prev) => {
      const exists = prev.some((f) => f.id === item.id);
      return exists ? prev.map((f) => (f.id === item.id ? item : f)) : [...prev, item];
    });
    setDailySummariesMap((prev) => ({ ...prev, [item.date]: summary }));
    showToast(`已儲存「${item.name}」並即時更新全站數據`);
    return item;
  };

  const toggleFoodItem = async (item) => {
    const { item: updated, summary } = await dataRepo.upsertFoodItem({
      ...item,
      isIncluded: item.isIncluded === false ? true : false,
    });
    setAllFoodItems((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    setDailySummariesMap((prev) => ({ ...prev, [updated.date]: summary }));
  };

  const removeFoodItem = async (item) => {
    const { summary } = await dataRepo.deleteFoodItem(item.id, item.date);
    setAllFoodItems((prev) => prev.filter((f) => f.id !== item.id));
    setDailySummariesMap((prev) => ({ ...prev, [item.date]: summary }));
    showToast(`已刪除「${item.name}」並重新計算`);
  };

  // --- Custom Meal Templates Actions (Stored in profile.favoriteMealTemplates; DB_VERSION stays 6) ---
  const saveMealTemplates = async (nextTemplates, toastMsg) => {
    if (!profile) return;
    const normalized = normalizeMealTemplatesArray(nextTemplates);
    const saved = await dataRepo.saveProfile({
      ...profile,
      favoriteMealTemplates: normalized,
    });
    setProfile(saved);
    showToast(toastMsg || '已更新常用餐單');
    return saved;
  };

  const logMealTemplate = async (template, mealType, targetDate = selectedDate) => {
    if (!template || !Array.isArray(template.ingredients) || template.ingredients.length === 0) {
      return;
    }
    const nowIso = new Date().toISOString();
    const itemsToInsert = template.ingredients.map((ing) => {
      const hasValidMeta = isValidFiberSource(ing.fiberSource);
      let resolvedFiberG = ing.fiberG ?? 0;
      let resolvedFiberSource: FiberSource;
      let resolvedFiberConfidence: FiberConfidence;
      let resolvedFiberUpdatedAt =
        typeof ing.fiberUpdatedAt === 'string' ? ing.fiberUpdatedAt : nowIso;

      if (hasValidMeta) {
        resolvedFiberSource = ing.fiberSource as FiberSource;
        resolvedFiberConfidence = isValidFiberConfidence(ing.fiberConfidence)
          ? ing.fiberConfidence
          : resolvedFiberSource === 'unknown'
          ? 'low'
          : 'high';
        if (resolvedFiberSource === 'unknown') {
          resolvedFiberG = 0;
        }
      } else {
        // Old template without Fibre metadata: treat generated food log entry as a new record
        const explicitCookingMethod =
          typeof ing.cookingMethod === 'string' && COOKING_METHODS.includes(ing.cookingMethod)
            ? ing.cookingMethod
            : undefined;
        const est = estimateFibreFromReference({
          name: ing.name,
          portionValue: Number(ing.portionValue),
          portionUnit: ing.portionUnit || 'g',
          cookingMethod: explicitCookingMethod,
        });
        if (est.matched && est.fiberG !== null) {
          resolvedFiberG = est.fiberG;
          resolvedFiberSource = 'database';
          resolvedFiberConfidence = est.fiberConfidence;
        } else {
          resolvedFiberG = 0;
          resolvedFiberSource = 'unknown';
          resolvedFiberConfidence = 'low';
        }
        resolvedFiberUpdatedAt = nowIso;
      }

      return {
        mealType,
        name: ing.name,
        brand: ing.brand || '',
        portionValue: ing.portionValue,
        portionUnit: ing.portionUnit || 'g',
        cookingMethod:
          typeof ing.cookingMethod === 'string' && COOKING_METHODS.includes(ing.cookingMethod)
            ? ing.cookingMethod
            : '',
        oilAddedG: ing.oilAddedG ?? 0,
        seasonings: ing.seasonings || '',
        calories: ing.calories,
        proteinG: ing.proteinG,
        fatG: ing.fatG,
        carbsG: ing.carbsG,
        fiberG: resolvedFiberG,
        fiberSource: resolvedFiberSource,
        fiberConfidence: resolvedFiberConfidence,
        fiberUpdatedAt: resolvedFiberUpdatedAt,
        sodiumMg: ing.sodiumMg ?? 0,
        riskTags: Array.isArray(ing.riskTags) ? [...ing.riskTags] : [],
        photoDataUrl: null,
        isEstimated: false,
        uncertaintyNote: '',
      };
    });

    try {
      const { items: addedItems, summary: updatedSummary } =
        await dataRepo.bulkInsertFoodItemsAndRecalculate(itemsToInsert, targetDate);

      // Update React state ONLY after the single atomic IndexedDB transaction commits
      setAllFoodItems((prev) => [...prev, ...addedItems]);
      if (updatedSummary) {
        setDailySummariesMap((prev) => ({ ...prev, [targetDate]: updatedSummary }));
      }
      const totals = computeMealTemplateTotals(addedItems);
      showToast(
        `已加入「${template.name}」（${addedItems.length} 項食材 · ${totals.calories} kcal · P ${totals.proteinG}g / F ${totals.fatG}g / C ${totals.carbsG}g）`
      );
    } catch (err) {
      console.error('Atomic bulk meal template insert failed:', err);
      showToast(
        err?.message || '批次加入餐單失敗，交易已自動取消，未寫入任何食材紀錄。',
        'error'
      );
      throw err;
    }
  };

  // --- Phase 3 Activity & Apple Health Actions ---
  const saveActivityRecord = async (recordData) => {
    const { record, updatedSummaries } = await dataRepo.upsertActivityRecord({
      ...recordData,
      date: recordData.date || selectedDate,
    });
    setAllActivityRecords((prev) => {
      const exists = prev.some((a) => a.id === record.id);
      const next = exists ? prev.map((a) => (a.id === record.id ? record : a)) : [...prev, record];
      return next.sort((a, b) => {
        const dc = b.date.localeCompare(a.date);
        return dc !== 0 ? dc : (a.startTime || a.createdAt || '').localeCompare(b.startTime || b.createdAt || '');
      });
    });
    setDailySummariesMap((prev) => ({ ...prev, ...updatedSummaries }));
    showToast(`已儲存「${record.workoutType}」並同步更新能量平衡`);
    return record;
  };

  const removeActivityRecord = async (record) => {
    const { summary } = await dataRepo.deleteActivityRecord(record.id, record.date);
    setAllActivityRecords((prev) => prev.filter((a) => a.id !== record.id));
    setDailySummariesMap((prev) => ({ ...prev, [record.date]: summary }));
    showToast(`已刪除「${record.workoutType}」並重新計算`);
  };

  const saveAppleHealthDaily = async (dailyData) => {
    const { record, summary } = await dataRepo.upsertAppleHealthDaily({
      ...dailyData,
      date: dailyData.date || selectedDate,
    });
    setAppleHealthDailyMap((prev) => ({ ...prev, [record.date]: record }));
    setDailySummariesMap((prev) => ({ ...prev, [record.date]: summary }));
    showToast(`已更新 ${record.date} Apple Health 活動數據`);
    return record;
  };

  const importAppleHealthCsvRecords = async (records) => {
    const { importedCount, skippedDuplicateCount } = await dataRepo.importAppleHealthDailyBatch(
      records
    );
    await loadAll();
    showToast(
      `CSV 匯入完成：新增/更新 ${importedCount} 天` +
        (skippedDuplicateCount > 0 ? `，略過 ${skippedDuplicateCount} 筆重複資料` : '')
    );
    return { importedCount, skippedDuplicateCount };
  };

  // --- Phase 4 Menstrual Cycle & Daily Symptom Actions ---
  const saveCycleRecord = async (recordData) => {
    const saved = await dataRepo.upsertCycleRecord(recordData);
    setCycleRecords((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      const next = exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved];
      return next.sort((a, b) => b.startDate.localeCompare(a.startDate));
    });
    showToast(`已儲存生理週期紀錄（${saved.startDate}）`);
    return saved;
  };

  const removeCycleRecord = async (id) => {
    await dataRepo.deleteCycleRecord(id);
    setCycleRecords((prev) => prev.filter((c) => c.id !== id));
    showToast('已刪除該筆生理週期紀錄');
  };

  const saveDailySymptom = async (symptomData) => {
    const saved = await dataRepo.upsertDailySymptom({
      ...symptomData,
      date: symptomData.date || selectedDate,
    });
    setDailySymptomsMap((prev) => ({ ...prev, [saved.date]: saved }));
    showToast(`已儲存 ${saved.date} 症狀與睡眠紀錄`);
    return saved;
  };

  const removeDailySymptom = async (dateStr) => {
    await dataRepo.deleteDailySymptom(dateStr);
    setDailySymptomsMap((prev) => {
      const next = { ...prev };
      delete next[dateStr];
      return next;
    });
    showToast(`已清除 ${dateStr} 症狀紀錄`);
  };

  // --- Phase 6 Weekly Lifestyle Review & Check-in Actions ---
  const saveWeeklyReview = async (reviewData, toastMsg) => {
    const saved = await dataRepo.upsertWeeklyReview(reviewData);
    setWeeklyReviewsMap((prev) => ({ ...prev, [saved.weekStartDate]: saved }));
    showToast(toastMsg || `已儲存 ${saved.weekStartDate} 週報紀錄`);
    return saved;
  };

  const removeWeeklyReview = async (weekStartDate) => {
    const monday = getMondayOfWeek(weekStartDate);
    await dataRepo.deleteWeeklyReview(monday);
    setWeeklyReviewsMap((prev) => {
      const next = { ...prev };
      delete next[monday];
      return next;
    });
    showToast(`已刪除 ${monday} 週報紀錄`);
  };

  // --- Bowel Movement Tracker Actions ---
  const saveBowelMovement = async (
    recordData: Partial<BowelMovement> & { date: string; time: string }
  ): Promise<BowelMovement> => {
    const record = await dataRepo.upsertBowelMovement(recordData);
    setBowelMovements((prev) => {
      const exists = prev.some((b) => b.id === record.id);
      const next = exists ? prev.map((b) => (b.id === record.id ? record : b)) : [...prev, record];
      return next.sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.time.localeCompare(b.time) ||
          (a.createdAt || '').localeCompare(b.createdAt || '')
      );
    });
    showToast(`已儲存 ${record.date} ${record.time} 排便紀錄`);
    return record;
  };

  const removeBowelMovement = async (id: string): Promise<void> => {
    await dataRepo.deleteBowelMovement(id);
    setBowelMovements((prev) => prev.filter((b) => b.id !== id));
    showToast('已刪除該筆排便紀錄');
  };

  const exportBackup = async () => {
    const payload = await dataRepo.exportAllData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fat-loss-dashboard-backup-${getTorontoDateStr()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('JSON 備份檔已下載');
  };

  const importBackup = async (file) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await dataRepo.importAllData(parsed);
      await loadAll();
      if (res?.duplicateCycleStartDates?.length > 0) {
        showToast(
          `備份已還原，但偵測到重複的經期開始日期（${res.duplicateCycleStartDates.join('、')}），已保留原始紀錄，請至「週期」分頁確認。`,
          'error'
        );
      } else {
        showToast('備份資料已成功還原');
      }
    } catch (err) {
      console.error(err);
      showToast(err.message || '還原失敗：請確認檔案為有效 JSON 備份', 'error');
    }
  };

  const resetDatabase = async () => {
    await dataRepo.resetAllData();
    await loadAll();
    showToast('已重設為初始設定');
  };

  const value = {
    todayStr,
    selectedDate,
    setSelectedDate,
    profile,
    dailySummariesMap,
    currentSummary,
    weightRecords,
    currentWeightRecord,
    allFoodItems,
    currentFoodItems,
    allActivityRecords,
    currentActivityRecords,
    appleHealthDailyMap,
    currentAppleHealthDaily,
    cycleRecords,
    cycleAnalytics,
    dailySymptomsMap,
    currentDailySymptom,
    weeklyReviewsMap,
    bowelMovements,
    currentBowelMovements,
    loading,
    toast,
    showToast,
    updateProfile,
    currentWaterLogs,
    adjustWater,
    removeWaterLog,
    saveWeight,
    removeWeight,
    saveFoodItem,
    toggleFoodItem,
    removeFoodItem,
    saveMealTemplates,
    logMealTemplate,
    saveActivityRecord,
    removeActivityRecord,
    saveAppleHealthDaily,
    importAppleHealthCsvRecords,
    saveCycleRecord,
    removeCycleRecord,
    saveDailySymptom,
    removeDailySymptom,
    saveWeeklyReview,
    removeWeeklyReview,
    saveBowelMovement,
    removeBowelMovement,
    exportBackup,
    importBackup,
    resetDatabase,
  };

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

function useDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}

// ============================================================================
// 6. REUSABLE UI COMPONENTS (ProgressBar)
// ============================================================================
function ProgressBar({ value = 0, max = 100, colorClass = 'bg-[#8FA893]' }) {
  const safeVal = Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const safeMax = Number.isFinite(Number(max)) && Number(max) > 0 ? Number(max) : 0;
  const pct = safeMax > 0 ? Math.min(100, Math.round((safeVal / safeMax) * 100)) : 0;

  return (
    <div
      className="w-full h-2 rounded-full bg-[#F3ECE4] overflow-hidden"
      role="progressbar"
      aria-valuenow={Math.round(safeVal)}
      aria-valuemin={0}
      aria-valuemax={Math.round(safeMax)}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

// ============================================================================
// 7. HOME TAB (Today Overview, Energy Balance, Macros, Water, Recharts Chart)
// ============================================================================
function HomeTab({ onOpenSettings }) {
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    profile,
    currentSummary,
    currentFoodItems,
    dailySummariesMap,
    currentWeightRecord,
    cycleRecords,
    cycleAnalytics,
    currentWaterLogs,
    adjustWater,
    removeWaterLog,
    saveWeight,
    showToast,
  } = useDashboard();

  const [chartRange, setChartRange] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [showWeightQuickModal, setShowWeightQuickModal] = useState(false);
  const [quickWeightInput, setQuickWeightInput] = useState('');
  const [showSummaryCardModal, setShowSummaryCardModal] = useState(false);
  const [showCustomWater, setShowCustomWater] = useState(false);
  const [customWaterInput, setCustomWaterInput] = useState('');

  if (!profile) return null;

  const weightTargetStatus = useMemo(() => {
    if (!currentWeightRecord || !profile.targetWeightKg) {
      return { label: '--', isAchieved: false };
    }
    const diff = Number((currentWeightRecord.weightKg - profile.targetWeightKg).toFixed(1));
    const isLossGoal = (profile.referenceWeightKg ?? currentWeightRecord.weightKg) >= profile.targetWeightKg;
    if (Math.abs(diff) < 0.05) {
      return { label: '已達成目標', isAchieved: true };
    }
    if (isLossGoal) {
      return diff > 0
        ? { label: `尚需減 ${diff.toFixed(1)} kg`, isAchieved: false }
        : { label: `已低於目標 ${Math.abs(diff).toFixed(1)} kg`, isAchieved: true };
    }
    return diff < 0
      ? { label: `尚需增 ${Math.abs(diff).toFixed(1)} kg`, isAchieved: false }
      : { label: `已超出目標 ${diff.toFixed(1)} kg`, isAchieved: true };
  }, [currentWeightRecord, profile.targetWeightKg, profile.referenceWeightKg]);

  const macros = [
    {
      key: 'calories',
      label: '熱量 Calories',
      actual: currentSummary.totalCaloriesIn,
      target: profile.targetCalories,
      unit: 'kcal',
      barColor: 'bg-[#8FA893]',
    },
    {
      key: 'protein',
      label: '蛋白質 Protein',
      actual: currentSummary.totalProteinG,
      target: profile.targetProteinG,
      unit: 'g',
      barColor: 'bg-[#7A9A8B]',
    },
    {
      key: 'fat',
      label: '脂肪 Fat',
      actual: currentSummary.totalFatG,
      target: profile.targetFatG,
      unit: 'g',
      barColor: 'bg-[#D4A373]',
    },
    {
      key: 'carbs',
      label: '碳水 Carbs',
      actual: currentSummary.totalCarbsG,
      target: profile.targetCarbsG,
      unit: 'g',
      barColor: 'bg-[#C8B6A6]',
    },
  ];

  const handleQuickWeightSubmit = async (e) => {
    e.preventDefault();
    const torontoToday = getTorontoDateStr();
    if (selectedDate > torontoToday) {
      showToast(`體重紀錄日期不可晚於今日 (${torontoToday})`, 'error');
      return;
    }
    try {
      const validated = validateWeightMeasurementFields({
        weightKg: quickWeightInput,
        bodyFatPct: currentWeightRecord?.bodyFatPct ?? null,
        waistCm: currentWeightRecord?.waistCm ?? null,
        hipCm: currentWeightRecord?.hipCm ?? null,
      });
      await saveWeight({
        date: selectedDate,
        ...validated,
        notes: currentWeightRecord?.notes ?? '',
      });
      setShowWeightQuickModal(false);
      setQuickWeightInput('');
    } catch (err) {
      showToast(err?.message || '儲存體重失敗', 'error');
    }
  };

  // Build real chart series from IndexedDB
  const chartData = useMemo(() => {
    if (chartRange === 'daily') {
      return [
        {
          label: '蛋白質',
          actual: currentSummary.totalProteinG,
          target: profile.targetProteinG,
          unit: 'g',
        },
        {
          label: '脂肪',
          actual: currentSummary.totalFatG,
          target: profile.targetFatG,
          unit: 'g',
        },
        {
          label: '碳水',
          actual: currentSummary.totalCarbsG,
          target: profile.targetCarbsG,
          unit: 'g',
        },
      ];
    }
    const daysCount = chartRange === 'weekly' ? 7 : 14;
    const series = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = shiftDateStr(selectedDate, -i);
      const sum = dailySummariesMap[d];
      series.push({
        date: d,
        label: d.slice(5),
        actual: sum ? sum.totalCaloriesIn : 0,
        target: profile.targetCalories,
        unit: 'kcal',
      });
    }
    return series;
  }, [chartRange, selectedDate, currentSummary, dailySummariesMap, profile]);

  // Build real Recharts series from IndexedDB
  const mealBarData = useMemo(() => {
    const map = { breakfast: 0, lunch: 0, dinner: 0, snacks: 0, drinks: 0 };
    currentFoodItems
      .filter((f) => f.isIncluded !== false)
      .forEach((f) => {
        if (map[f.mealType] !== undefined) map[f.mealType] += Number(f.calories) || 0;
      });
    return [
      { name: '早餐', kcal: Math.round(map.breakfast), color: '#8FA893' },
      { name: '午餐', kcal: Math.round(map.lunch), color: '#7A9A8B' },
      { name: '晚餐', kcal: Math.round(map.dinner), color: '#A3B8A6' },
      { name: '點心', kcal: Math.round(map.snacks), color: '#D4A373' },
      { name: '飲品', kcal: Math.round(map.drinks), color: '#C8B6A6' },
    ];
  }, [currentFoodItems]);

  const trendBarData = useMemo(() => {
    const daysCount = chartRange === 'weekly' ? 7 : 14;
    const arr = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = shiftDateStr(selectedDate, -i);
      const sum = dailySummariesMap[d];
      arr.push({
        date: d,
        name: d.slice(5),
        kcal: sum ? sum.totalCaloriesIn : 0,
      });
    }
    return arr;
  }, [chartRange, selectedDate, dailySummariesMap]);

  const macroPieData = useMemo(() => {
    const pKcal = Math.round((currentSummary.totalProteinG || 0) * 4);
    const fKcal = Math.round((currentSummary.totalFatG || 0) * 9);
    const cKcal = Math.round((currentSummary.totalCarbsG || 0) * 4);
    const total = pKcal + fKcal + cKcal;
    if (total === 0) return [];
    return [
      { name: '蛋白質', value: pKcal, grams: currentSummary.totalProteinG, pct: Math.round((pKcal / total) * 100), color: '#7A9A8B' },
      { name: '脂肪', value: fKcal, grams: currentSummary.totalFatG, pct: Math.round((fKcal / total) * 100), color: '#D4A373' },
      { name: '碳水', value: cKcal, grams: currentSummary.totalCarbsG, pct: Math.round((cKcal / total) * 100), color: '#C8B6A6' },
    ];
  }, [currentSummary]);

  return (
    <div className="space-y-4">
      {/* Deep Warm Cocoa Header Card */}
      <div className="bg-[#5C4D42] text-[#FAF7F2] rounded-3xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition"
              aria-label="前一天"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium tracking-wide px-1">
              {formatDisplayDate(selectedDate)}
            </span>
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition"
              aria-label="後一天"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {selectedDate !== todayStr && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="ml-1 text-[11px] px-2 py-0.5 rounded-full bg-[#E8B4B8]/25 text-[#FBF0F1] hover:bg-[#E8B4B8]/40 transition"
              >
                回到今天
              </button>
            )}
          </div>
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition"
            aria-label="個人設定"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Weight & Target Row */}
        <div className="grid grid-cols-3 gap-2.5 bg-white/10 rounded-2xl p-3">
          <div>
            <p className="text-[11px] text-[#FAF7F2]/70 mb-0.5">今日體重</p>
            {currentWeightRecord ? (
              <button
                onClick={() => {
                  setQuickWeightInput(String(currentWeightRecord.weightKg));
                  setShowWeightQuickModal(true);
                }}
                className="text-left group"
              >
                <span className="text-lg font-semibold">{currentWeightRecord.weightKg.toFixed(1)}</span>
                <span className="text-xs ml-0.5 text-[#FAF7F2]/80">kg</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setQuickWeightInput('');
                  setShowWeightQuickModal(true);
                }}
                className="mt-0.5 inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-[#8FA893] text-white font-medium active:scale-95 transition"
              >
                <Plus className="w-3 h-3" /> 記錄體重
              </button>
            )}
          </div>

          <div className="border-l border-white/15 pl-2.5">
            <p className="text-[11px] text-[#FAF7F2]/70 mb-0.5">目標體重</p>
            <p className="text-lg font-semibold">
              {profile.targetWeightKg}
              <span className="text-xs ml-0.5 font-normal text-[#FAF7F2]/80">kg</span>
            </p>
          </div>

          <div className="border-l border-white/15 pl-2.5 min-w-0">
            <p className="text-[11px] text-[#FAF7F2]/70 mb-0.5 whitespace-nowrap">目標進度</p>
            <p
              className={`text-xs font-semibold mt-1 whitespace-nowrap ${
                weightTargetStatus.isAchieved ? 'text-[#B8D4BE]' : 'text-[#FAF7F2]'
              }`}
            >
              {weightTargetStatus.label}
            </p>
          </div>
        </div>

        {/* Cycle & Timezone Pill */}
        <div className="mt-3 flex items-center justify-between text-[11px] text-[#FAF7F2]/80">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E8B4B8]/20 text-[#FBF0F1]">
            <Heart className="w-3 h-3 text-[#E8B4B8]" />
            {(() => {
              const phaseInfo = getRecordedCyclePhaseForDate(selectedDate, cycleRecords, todayStr);
              if (phaseInfo.phase === 'period') return phaseInfo.label;
              if (cycleAnalytics.avgCycleLengthDays != null) {
                return `平均週期 ${cycleAnalytics.avgCycleLengthDays} 天`;
              }
              return cycleRecords.length > 0 ? `已記錄 ${cycleRecords.length} 次經期` : '週期：尚未建立紀錄';
            })()}
          </span>
          <span className="opacity-70">America/Toronto</span>
        </div>
      </div>

      {/* Today's Energy Balance Card */}
      <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#3D352E] flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-[#8FA893]" />
            今日能量平衡
          </h2>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F3ECE4] text-[#7D7066]">
            {currentSummary.appleHealthSource === 'apple_health_csv'
              ? '來源：Apple Health CSV'
              : currentSummary.appleHealthSource === 'manual_apple_health'
              ? '來源：手動 Apple Health'
              : currentSummary.appleHealthSource === 'manual_workout'
              ? '來源：手動運動紀錄'
              : '尚未記錄'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-[#FAF7F2] rounded-2xl p-3">
            <p className="text-[11px] text-[#7D7066] flex items-center gap-1">
              <Footprints className="w-3.5 h-3.5 text-[#8FA893]" /> 今日步數
            </p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {currentSummary.steps != null ? currentSummary.steps.toLocaleString() : '尚未記錄'}
            </p>
          </div>
          <div className="bg-[#FAF7F2] rounded-2xl p-3">
            <p className="text-[11px] text-[#7D7066]">總消耗 (靜息＋活動)</p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {currentSummary.totalEnergyBurnedKcal != null
                ? `${currentSummary.totalEnergyBurnedKcal} kcal`
                : '尚未記錄'}
            </p>
          </div>
          <div className="bg-[#FAF7F2] rounded-2xl p-3">
            <p className="text-[11px] text-[#7D7066]">今日攝取熱量</p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {currentSummary.totalCaloriesIn}{' '}
              <span className="text-xs font-normal text-[#7D7066]">kcal</span>
            </p>
          </div>
          <div className="bg-[#E9F0EA]/60 rounded-2xl p-3">
            <p className="text-[11px] text-[#5C6E5F]">今日能量平衡</p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {currentSummary.energyBalanceKcal != null
                ? `${currentSummary.energyBalanceKcal > 0 ? '+' : ''}${currentSummary.energyBalanceKcal} kcal`
                : '尚未記錄'}
            </p>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-[#EFE9E0] flex flex-col gap-1 text-[11px] text-[#7D7066]">
          <div className="flex justify-between">
            <span>
              基礎及日常消耗 (Resting)：
              {currentSummary.restingEnergyKcal != null ? `${currentSummary.restingEnergyKcal} kcal` : '尚未記錄'}
            </span>
            <span>
              運動及活動 (Active)：
              {currentSummary.activeEnergyKcal != null ? `${currentSummary.activeEnergyKcal} kcal` : '尚未記錄'}
            </span>
          </div>
          {currentSummary.appleHealthSyncedAt && (
            <p className="text-[10px] text-[#8FA893] mt-0.5">
              最後更新：{new Date(currentSummary.appleHealthSyncedAt).toLocaleString('zh-TW', { timeZone: APP_TIMEZONE })}
            </p>
          )}
        </div>
      </div>

      {/* 4 Main Macros Real-Time Progress Card */}
      <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#3D352E]">四大營養素即時進度</h2>
          <span className="text-[11px] text-[#7D7066]">
            建議範圍 {profile.calorieRangeMin}–{profile.calorieRangeMax} kcal
          </span>
        </div>

        <div className="space-y-3.5">
          {macros.map((m) => {
            const remaining = m.target - m.actual;
            const pct = m.target > 0 ? Math.round((m.actual / m.target) * 100) : 0;
            const isOver = remaining < 0;
            return (
              <div key={m.key}>
                <div className="flex items-baseline justify-between text-xs mb-1">
                  <span className="font-medium text-[#3D352E]">{m.label}</span>
                  <div className="flex items-baseline gap-2">
                    <span className="font-semibold text-[#3D352E]">
                      {m.actual} / {m.target} {m.unit}
                    </span>
                    <span className="text-[11px] text-[#7D7066]">{pct}%</span>
                  </div>
                </div>
                <ProgressBar
                  value={m.actual}
                  max={m.target}
                  colorClass={isOver ? 'bg-[#E3A869]' : m.barColor}
                />
                <div className="flex justify-between text-[11px] mt-1">
                  <span className={isOver ? 'text-[#B57B45]' : 'text-[#7D7066]'}>
                    {isOver
                      ? `溫和提醒：略超出 ${Math.abs(Math.round(remaining * 10) / 10)} ${m.unit}，下一餐微調即可，不必自責`
                      : `剩餘 ${Math.round(remaining * 10) / 10} ${m.unit}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Auxiliary Row: Fiber, Sodium & Interactive Water Tracker */}
        <div className="mt-4 pt-3.5 border-t border-[#EFE9E0] grid grid-cols-3 gap-2">
          <div className="bg-[#FAF7F2] rounded-2xl p-2.5 text-center">
            {(() => {
              const unknownFiberCount = currentFoodItems.filter(
                (f) => f.isIncluded !== false && f.fiberSource === 'unknown'
              ).length;
              return (
                <>
                  <p className="text-[11px] text-[#7D7066]">
                    {unknownFiberCount > 0 ? '已知膳食纖維' : '膳食纖維'}
                  </p>
                  <p className="text-xs font-semibold text-[#3D352E] mt-0.5">
                    {currentSummary.totalFiberG} / {profile.targetFiberG}g
                  </p>
                  {unknownFiberCount > 0 && (
                    <p className="text-[9px] text-[#B57B45] mt-0.5">
                      {unknownFiberCount} 項未知
                    </p>
                  )}
                </>
              );
            })()}
          </div>
          <div className="bg-[#FAF7F2] rounded-2xl p-2.5 text-center">
            <p className="text-[11px] text-[#7D7066]">鈉攝取</p>
            <p className="text-xs font-semibold text-[#3D352E] mt-0.5">
              {currentSummary.totalSodiumMg} / {profile.targetSodiumMg}mg
            </p>
          </div>
          <div className="bg-[#E9F0EA]/60 rounded-2xl p-2.5 text-center">
            <p className="text-[11px] text-[#5C6E5F] flex items-center justify-center gap-0.5">
              <Droplets className="w-3 h-3" /> 飲水量
            </p>
            <p className="text-xs font-semibold text-[#3D352E] mt-0.5">
              {currentSummary.waterMl} / {profile.targetWaterMl}ml
            </p>
          </div>
        </div>

        {/* Redesigned Flexible Water Intake Section (Owala 710ml + Custom + History) */}
        <div className="mt-3 bg-[#FAF7F2] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#3D352E] flex items-center gap-1.5 whitespace-nowrap">
              <Droplets className="w-3.5 h-3.5 text-[#8FA893]" /> 每日飲水追蹤
            </span>
            <span className="text-[11px] font-medium text-[#5C6E5F] whitespace-nowrap">
              {currentSummary.waterMl >= profile.targetWaterMl
                ? '已達成今日目標'
                : `還差 ${Math.max(0, profile.targetWaterMl - currentSummary.waterMl)} ml`}
            </span>
          </div>

          <ProgressBar
            value={currentSummary.waterMl}
            max={profile.targetWaterMl}
            colorClass="bg-[#7A9A8B]"
          />

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => adjustWater(710)}
              className="py-2 px-2.5 rounded-xl bg-[#8FA893] text-white text-[11px] font-semibold active:scale-95 transition whitespace-nowrap"
            >
              Full Owala +710ml
            </button>
            <button
              type="button"
              onClick={() => adjustWater(355)}
              className="py-2 px-2.5 rounded-xl bg-[#E9F0EA] text-[#4A5D4E] text-[11px] font-semibold active:scale-95 transition whitespace-nowrap"
            >
              Half Owala +355ml
            </button>
            <button
              type="button"
              onClick={() => adjustWater(250)}
              className="py-2 px-2.5 rounded-xl bg-white border border-[#EFE9E0] text-[#5C4D42] text-[11px] font-medium active:scale-95 transition whitespace-nowrap"
            >
              Small Glass +250ml
            </button>
            <button
              type="button"
              onClick={() => setShowCustomWater((v) => !v)}
              className="py-2 px-2.5 rounded-xl bg-white border border-[#EFE9E0] text-[#5C4D42] text-[11px] font-medium active:scale-95 transition whitespace-nowrap"
            >
              {showCustomWater ? '收起自訂' : '+ 自訂 ml'}
            </button>
          </div>

          {showCustomWater && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const ml = Math.round(Number(customWaterInput));
                if (!Number.isFinite(ml) || ml <= 0 || ml > 5000) {
                  showToast('請輸入 1 至 5000 之間的有效飲水量 (ml)', 'error');
                  return;
                }
                adjustWater(ml);
                setCustomWaterInput('');
                setShowCustomWater(false);
              }}
              className="flex gap-1.5 pt-1"
            >
              <input
                type="number"
                step="1"
                min="1"
                max="5000"
                required
                placeholder="輸入 ml（例如 180、500）"
                value={customWaterInput}
                onChange={(e) => setCustomWaterInput(e.target.value)}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white border border-[#EFE9E0] text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-[#5C4D42] text-[#FAF7F2] text-xs font-semibold whitespace-nowrap"
              >
                加入
              </button>
            </form>
          )}

          {currentWaterLogs.length > 0 && (
            <div className="pt-1.5 border-t border-[#EFE9E0] space-y-1">
              <p className="text-[10px] text-[#7D7066]">今日飲水紀錄（點擊可撤銷）</p>
              <div className="flex flex-wrap gap-1.5">
                {currentWaterLogs.slice(0, 8).map((wl) => {
                  const timeStr = wl.createdAt
                    ? new Date(wl.createdAt).toLocaleTimeString('zh-TW', {
                        timeZone: APP_TIMEZONE,
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })
                    : '';
                  return (
                    <button
                      key={wl.id}
                      type="button"
                      onClick={() => removeWaterLog(wl.id)}
                      title="點擊刪除此筆飲水紀錄"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#EFE9E0] text-[10px] text-[#5C4D42] hover:border-red-300 hover:text-red-600 transition whitespace-nowrap"
                    >
                      <span>
                        {timeStr ? `${timeStr} ` : ''}+{wl.amountMl}ml
                      </span>
                      <X className="w-2.5 h-2.5 opacity-60" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Daily Summary Chart Card (Recharts) */}
      <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#3D352E]">今日結算圖表</h2>
          <div className="flex bg-[#FAF7F2] p-0.5 rounded-xl border border-[#EFE9E0]">
            {[
              { id: 'daily', label: '餐別分布' },
              { id: 'weekly', label: '7日' },
              { id: 'monthly', label: '14日' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setChartRange(tab.id)}
                className={`px-2.5 py-1 text-[11px] rounded-lg font-medium transition ${
                  chartRange === tab.id
                    ? 'bg-white text-[#3D352E] shadow-xs'
                    : 'text-[#7D7066]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="w-full h-44">
          <ResponsiveContainer width="100%" height="100%">
            {chartRange === 'daily' ? (
              <BarChart data={mealBarData} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#7D7066' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#9A8E84' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#FAF7F2' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #EFE9E0', fontSize: 11 }}
                  formatter={(v) => [`${v} kcal`, '熱量']}
                />
                <Bar dataKey="kcal" radius={[8, 8, 0, 0]} maxBarSize={34}>
                  {mealBarData.map((entry, index) => (
                    <Cell key={index} fill={entry.kcal > 0 ? entry.color : '#EFE9E0'} />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              <BarChart data={trendBarData} margin={{ top: 12, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#7D7066' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#9A8E84' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#FAF7F2' }}
                  contentStyle={{ borderRadius: 12, border: '1px solid #EFE9E0', fontSize: 11 }}
                  formatter={(v) => [`${v} kcal`, '總攝取']}
                />
                <ReferenceLine
                  y={profile.targetCalories}
                  stroke="#E8B4B8"
                  strokeDasharray="4 4"
                  label={{ value: `目標 ${profile.targetCalories}`, position: 'insideTopRight', fontSize: 10, fill: '#C48B90' }}
                />
                <Bar dataKey="kcal" radius={[6, 6, 0, 0]} maxBarSize={26}>
                  {trendBarData.map((entry, index) => (
                    <Cell
                      key={index}
                      fill={
                        entry.kcal === 0
                          ? '#EFE9E0'
                          : entry.kcal > profile.calorieRangeMax
                          ? '#E3A869'
                          : '#8FA893'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Macro Ratio Donut Breakdown when data exists */}
        {macroPieData.length > 0 ? (
          <div className="mt-3 pt-3 border-t border-[#EFE9E0] flex items-center gap-3">
            <div className="w-20 h-20 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={macroPieData}
                    dataKey="value"
                    innerRadius={22}
                    outerRadius={36}
                    paddingAngle={3}
                  >
                    {macroPieData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 grid grid-cols-3 gap-1.5 text-center">
              {macroPieData.map((m) => (
                <div key={m.name} className="bg-[#FAF7F2] rounded-xl py-1.5 px-1">
                  <div className="flex items-center justify-center gap-1 text-[10px] text-[#7D7066]">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.color }} />
                    {m.name}
                  </div>
                  <p className="text-xs font-semibold text-[#3D352E] mt-0.5">{m.pct}%</p>
                  <p className="text-[10px] text-[#7D7066]">{m.grams}g</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[#7D7066] text-center bg-[#FAF7F2] rounded-xl py-2 px-3 mt-1">
            今日尚未記錄飲食，前往「飲食」分頁新增第一餐後將即時繪製圖表。
          </p>
        )}

        <button
          onClick={() => setShowSummaryCardModal(true)}
          className="mt-3 w-full py-2.5 rounded-2xl bg-[#5C4D42] text-[#FAF7F2] text-xs font-medium flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
        >
          <Share2 className="w-3.5 h-3.5" /> 今日結算卡預覽
        </button>
      </div>

      {/* Quick Weight Input Modal */}
      {showWeightQuickModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-[#3D352E]">記錄今日體重</h3>
              <button
                onClick={() => setShowWeightQuickModal(false)}
                className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7D7066]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#7D7066] mb-3">日期：{formatDisplayDate(selectedDate)}</p>
            <form onSubmit={handleQuickWeightSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#3D352E] mb-1">體重 (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min="30"
                  max="150"
                  required
                  placeholder="例如：49.5"
                  value={quickWeightInput}
                  onChange={(e) => setQuickWeightInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#EFE9E0] text-sm text-[#3D352E] focus:outline-none focus:border-[#8FA893]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-2xl bg-[#8FA893] text-white text-sm font-medium active:scale-[0.99] transition"
              >
                儲存並同步至趨勢圖
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Shareable Daily Summary Card Modal */}
      {showSummaryCardModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FAF7F2] w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-[#EFE9E0]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold tracking-wider text-[#8FA893] uppercase">
                Daily Fat Loss Journal
              </span>
              <button
                onClick={() => setShowSummaryCardModal(false)}
                className="p-1.5 rounded-full bg-white text-[#7D7066]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-lg font-bold text-[#3D352E] mb-1">
              {formatDisplayDate(selectedDate)}
            </h3>
            <p className="text-xs text-[#7D7066] mb-4">個人溫和減脂與生活紀錄結算</p>

            <div className="bg-white rounded-2xl p-4 space-y-2.5 border border-[#EFE9E0] text-xs">
              <div className="flex justify-between">
                <span className="text-[#7D7066]">當日體重</span>
                <span className="font-semibold text-[#3D352E]">
                  {currentWeightRecord ? `${currentWeightRecord.weightKg.toFixed(1)} kg` : '未紀錄'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7D7066]">熱量攝取 / 目標</span>
                <span className="font-semibold text-[#3D352E]">
                  {currentSummary.totalCaloriesIn} / {profile.targetCalories} kcal
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7D7066]">三大營養素 (P / F / C)</span>
                <span className="font-semibold text-[#3D352E]">
                  {currentSummary.totalProteinG}g / {currentSummary.totalFatG}g / {currentSummary.totalCarbsG}g
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7D7066]">今日飲水量</span>
                <span className="font-semibold text-[#8FA893]">
                  {currentSummary.waterMl} / {profile.targetWaterMl} ml
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#7D7066] text-center mt-4">
              可直接截圖保存或分享；所有數值均來自本地真實紀錄。
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 8. FOOD TAB (Phase 2 — Daily Food Diary, AI Photo Flow & Satiety Coach)
// ============================================================================
function FoodModal({ open, onClose, initialMealType, editingItem, selectedDate, onSave }) {
  const [mealType, setMealType] = useState(initialMealType || 'lunch');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [portionValue, setPortionValue] = useState('100');
  const [portionUnit, setPortionUnit] = useState('g');
  const [cookingMethod, setCookingMethod] = useState('水煮');
  const [oilAddedG, setOilAddedG] = useState('0');
  const [seasonings, setSeasonings] = useState('');
  const [calories, setCalories] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [fatG, setFatG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fiberG, setFiberG] = useState('');
  const [fiberSource, setFiberSource] = useState<FiberSource | undefined>(undefined);
  const [fiberConfidence, setFiberConfidence] = useState<FiberConfidence | undefined>(undefined);
  const [fiberAutoEnabled, setFiberAutoEnabled] = useState<boolean>(true);
  const [fiberTouched, setFiberTouched] = useState<boolean>(false);
  const [fiberNote, setFiberNote] = useState<string>('');
  const [sodiumMg, setSodiumMg] = useState('0');
  const [riskTags, setRiskTags] = useState([]);
  const [photoDataUrl, setPhotoDataUrl] = useState(null);
  const [isEstimated, setIsEstimated] = useState(false);
  const [uncertaintyNote, setUncertaintyNote] = useState('');
  const [aiHint, setAiHint] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showQuickLibrary, setShowQuickLibrary] = useState(false);
  const photoInputRef = useRef(null);
  const baseNutritionRef = useRef<{
    portionValue: number;
    calories: number;
    proteinG: number;
    fatG: number;
    carbsG: number;
    fiberG: number;
    sodiumMg: number;
  } | null>(null);

  const captureBaseNutrition = (
    pVal: number,
    cal: number,
    pro: number,
    fat: number,
    carb: number,
    fib: number,
    sod: number
  ) => {
    if (Number.isFinite(pVal) && pVal > 0) {
      baseNutritionRef.current = {
        portionValue: pVal,
        calories: Number.isFinite(cal) ? cal : 0,
        proteinG: Number.isFinite(pro) ? pro : 0,
        fatG: Number.isFinite(fat) ? fat : 0,
        carbsG: Number.isFinite(carb) ? carb : 0,
        fiberG: Number.isFinite(fib) ? fib : 0,
        sodiumMg: Number.isFinite(sod) ? sod : 0,
      };
    } else {
      baseNutritionRef.current = null;
    }
  };

  const handlePortionValueChange = (rawVal: string) => {
    setPortionValue(rawVal);
    const nextPortion = parseFloat(rawVal);
    const base = baseNutritionRef.current;
    if (!base || base.portionValue <= 0 || !Number.isFinite(nextPortion) || nextPortion <= 0) {
      return;
    }
    const ratio = nextPortion / base.portionValue;
    const round1 = (v: number) => Math.round(v * 10) / 10;
    setCalories(String(round1(base.calories * ratio)));
    setProteinG(String(round1(base.proteinG * ratio)));
    setFatG(String(round1(base.fatG * ratio)));
    setCarbsG(String(round1(base.carbsG * ratio)));
    if (fiberSource === 'database' || fiberSource === 'label' || fiberSource === 'ai_estimated') {
      setFiberG(String(round1(base.fiberG * ratio)));
    }
    setSodiumMg(String(Math.round(base.sodiumMg * ratio)));
  };

  const handleManualMacroEdit = (
    field: 'calories' | 'proteinG' | 'fatG' | 'carbsG' | 'fiberG' | 'sodiumMg',
    rawVal: string
  ) => {
    if (field === 'calories') setCalories(rawVal);
    if (field === 'proteinG') setProteinG(rawVal);
    if (field === 'fatG') setFatG(rawVal);
    if (field === 'carbsG') setCarbsG(rawVal);
    if (field === 'fiberG') {
      setFiberG(rawVal);
      setFiberTouched(true);
      setFiberAutoEnabled(false);
      if (rawVal.trim() === '') {
        setFiberSource('unknown');
        setFiberConfidence('low');
        setFiberNote('已明確標記為 Unknown（不會自動重新覆寫）。');
      } else {
        setFiberSource('manual');
        setFiberConfidence('high');
        setFiberNote('手動輸入值（調整份量時不會自動覆寫）。');
      }
    }
    if (field === 'sodiumMg') setSodiumMg(rawVal);

    const pVal = parseFloat(portionValue);
    if (!Number.isFinite(pVal) || pVal <= 0) return;
    const nextNum = parseFloat(rawVal);
    const valOrZero = Number.isFinite(nextNum) && nextNum >= 0 ? nextNum : 0;
    captureBaseNutrition(
      pVal,
      field === 'calories' ? valOrZero : parseFloat(calories) || 0,
      field === 'proteinG' ? valOrZero : parseFloat(proteinG) || 0,
      field === 'fatG' ? valOrZero : parseFloat(fatG) || 0,
      field === 'carbsG' ? valOrZero : parseFloat(carbsG) || 0,
      field === 'fiberG' ? valOrZero : parseFloat(fiberG) || 0,
      field === 'sodiumMg' ? valOrZero : parseFloat(sodiumMg) || 0
    );
  };

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setMealType(editingItem.mealType || 'lunch');
      setName(editingItem.name || '');
      setBrand(editingItem.brand || '');
      setPortionValue(String(editingItem.portionValue ?? '1'));
      setPortionUnit(editingItem.portionUnit || '份');
      setCookingMethod(editingItem.cookingMethod || '水煮');
      setOilAddedG(String(editingItem.oilAddedG ?? '0'));
      setSeasonings(editingItem.seasonings || '');
      setCalories(String(editingItem.calories ?? ''));
      setProteinG(String(editingItem.proteinG ?? ''));
      setFatG(String(editingItem.fatG ?? ''));
      setCarbsG(String(editingItem.carbsG ?? ''));
      const hasLegacyMeta = isValidFiberSource(editingItem.fiberSource);
      setFiberG(
        editingItem.fiberSource === 'unknown' ? '' : String(editingItem.fiberG ?? '0')
      );
      setFiberSource(hasLegacyMeta ? editingItem.fiberSource : undefined);
      setFiberConfidence(
        hasLegacyMeta && isValidFiberConfidence(editingItem.fiberConfidence)
          ? editingItem.fiberConfidence
          : undefined
      );
      setFiberAutoEnabled(false);
      setFiberTouched(false);
      setFiberNote('');
      setSodiumMg(String(editingItem.sodiumMg ?? '0'));
      setRiskTags(editingItem.riskTags || []);
      setPhotoDataUrl(editingItem.photoDataUrl || null);
      setIsEstimated(Boolean(editingItem.isEstimated));
      setUncertaintyNote(editingItem.uncertaintyNote || '');
      captureBaseNutrition(
        Number(editingItem.portionValue),
        Number(editingItem.calories) || 0,
        Number(editingItem.proteinG) || 0,
        Number(editingItem.fatG) || 0,
        Number(editingItem.carbsG) || 0,
        Number(editingItem.fiberG) || 0,
        Number(editingItem.sodiumMg) || 0
      );
    } else {
      baseNutritionRef.current = null;
      setMealType(initialMealType || 'lunch');
      setName('');
      setBrand('');
      setPortionValue('100');
      setPortionUnit('g');
      setCookingMethod('水煮');
      setOilAddedG('0');
      setSeasonings('');
      setCalories('');
      setProteinG('');
      setFatG('');
      setCarbsG('');
      setFiberG('');
      setFiberSource('unknown');
      setFiberConfidence('low');
      setFiberAutoEnabled(true);
      setFiberTouched(false);
      setFiberNote('');
      setSodiumMg('0');
      setRiskTags([]);
      setPhotoDataUrl(null);
      setIsEstimated(false);
      setUncertaintyNote('');
    }
    setAiHint('');
    setAiError('');
    setFormError('');
    setShowQuickLibrary(false);
    setIsSubmitting(false);
  }, [open, editingItem, initialMealType]);

  // Phase 3.1 (Round 2): Local Fibre Auto Estimation for new records only when auto-estimation is enabled.
  // Never overrides manual, label, ai_estimated, or an explicit user Unknown selection.
  useEffect(() => {
    if (!open || editingItem || !fiberAutoEnabled) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setFiberG('');
      setFiberSource('unknown');
      setFiberConfidence('low');
      setFiberNote('');
      return;
    }
    const pVal = parseFloat(portionValue);
    const est = estimateFibreFromReference({
      name: trimmed,
      portionValue: pVal,
      portionUnit,
      cookingMethod,
    });
    if (est.matched && est.fiberG !== null) {
      setFiberG(String(est.fiberG));
      setFiberSource('database');
      setFiberConfidence(est.fiberConfidence);
      setFiberNote(est.reason);
      if (baseNutritionRef.current && Number.isFinite(pVal) && pVal > 0) {
        baseNutritionRef.current.fiberG = est.fiberG;
      }
    } else {
      setFiberG('');
      setFiberSource('unknown');
      setFiberConfidence('low');
      setFiberNote(est.reason);
    }
  }, [open, editingItem, fiberAutoEnabled, name, portionValue, portionUnit, cookingMethod]);

  if (!open) return null;

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file);
      setPhotoDataUrl(compressed);
      setAiError('');
    } catch {
      setAiError('圖片讀取失敗，請重試。');
    }
    e.target.value = '';
  };

  const handleAnalyzePhoto = async () => {
    if (!photoDataUrl || analyzing) return;
    setAnalyzing(true);
    setAiError('');
    try {
      const res = await analyzeFoodPhotoWithGemini(photoDataUrl, aiHint);
      setName(res.name || '');
      if (res.portionValue != null) setPortionValue(String(res.portionValue));
      const resolvedUnit = res.unit || res.portionUnit;
      if (resolvedUnit && PORTION_UNITS.includes(resolvedUnit)) setPortionUnit(resolvedUnit);
      if (res.cookingMethod && COOKING_METHODS.includes(res.cookingMethod)) setCookingMethod(res.cookingMethod);
      if (res.estimatedOilG != null) setOilAddedG(String(res.estimatedOilG));
      if (res.seasonings) setSeasonings(res.seasonings);
      const resolvedCalories = res.caloriesKcal ?? res.calories ?? 0;
      setCalories(String(Math.round(resolvedCalories)));
      setProteinG(String(Math.round((res.proteinG || 0) * 10) / 10));
      setFatG(String(Math.round((res.fatG || 0) * 10) / 10));
      setCarbsG(String(Math.round((res.carbsG || 0) * 10) / 10));
      setFiberAutoEnabled(false);
      setFiberTouched(true);
      if (res.fiberG != null && Number.isFinite(Number(res.fiberG)) && Number(res.fiberG) >= 0) {
        setFiberG(String(Math.round(Number(res.fiberG) * 10) / 10));
        setFiberSource('ai_estimated');
        setFiberConfidence('low');
        setFiberNote('由食物照片 AI 估算，請確認數值。');
      } else {
        setFiberG('');
        setFiberSource('unknown');
        setFiberConfidence('low');
        setFiberNote('AI 未提供可靠的膳食纖維數值，已標記為 Unknown。');
      }
      setSodiumMg(String(Math.round(res.sodiumMg || 0)));
      setRiskTags(Array.isArray(res.riskTags) ? res.riskTags.filter((t) => RISK_TAG_OPTIONS.includes(t)) : []);
      setIsEstimated(true);
      setUncertaintyNote(
        res.uncertaintyNote || 'AI 無法從 2D 照片得知精準克數與隱藏用油，請依實際份量確認後再儲存。'
      );
    } catch (err) {
      setAiError(err.message || 'AI 辨識失敗，請直接手動填寫下方欄位。');
    } finally {
      setAnalyzing(false);
    }
  };

  const applyQuickFood = (food) => {
    setName(food.name);
    setPortionValue(String(food.portionValue));
    setPortionUnit(food.portionUnit);
    setCookingMethod(food.cookingMethod);
    setCalories(String(food.calories));
    setProteinG(String(food.proteinG));
    setFatG(String(food.fatG));
    setCarbsG(String(food.carbsG));
    setFiberG(String(food.fiberG));
    setSodiumMg(String(food.sodiumMg));
    setRiskTags(food.riskTags || []);
    setIsEstimated(false);
    setUncertaintyNote('');
    setShowQuickLibrary(false);
    captureBaseNutrition(
      Number(food.portionValue),
      Number(food.calories) || 0,
      Number(food.proteinG) || 0,
      Number(food.fatG) || 0,
      Number(food.carbsG) || 0,
      Number(food.fiberG) || 0,
      Number(food.sodiumMg) || 0
    );
  };

  const applyOilToMacros = () => {
    const g = parseFloat(oilAddedG) || 0;
    if (g <= 0) return;
    setCalories(String(Math.round((parseFloat(calories) || 0) + g * 9)));
    setFatG(String(Math.round(((parseFloat(fatG) || 0) + g) * 10) / 10));
  };

  const toggleRiskTag = (tag) => {
    setRiskTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('請輸入食物名稱。');
      return;
    }

    let parsedFields;
    try {
      parsedFields = {
        portionValue: parseStrictFiniteNumber(portionValue, '份量數值', { min: 0, allowZero: false }),
        calories: parseStrictFiniteNumber(calories, '熱量 (kcal)', { min: 0 }),
        proteinG: parseStrictFiniteNumber(proteinG, '蛋白質 (g)', { min: 0 }),
        fatG: parseStrictFiniteNumber(fatG, '脂肪 (g)', { min: 0 }),
        carbsG: parseStrictFiniteNumber(carbsG, '碳水化合物 (g)', { min: 0 }),
        fiberG: parseStrictFiniteNumber(fiberG === '' ? 0 : fiberG, '膳食纖維 (g)', { min: 0 }),
        sodiumMg: parseStrictFiniteNumber(sodiumMg === '' ? 0 : sodiumMg, '鈉 (mg)', { min: 0 }),
        oilAddedG: parseStrictFiniteNumber(oilAddedG === '' ? 0 : oilAddedG, '額外用油 (g)', { min: 0 }),
      };
    } catch (validationErr) {
      setFormError(validationErr.message || '請確認所有數值欄位皆為有效的非負數字。');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        ...(editingItem || {}),
        date: editingItem?.date || selectedDate,
        mealType,
        name: trimmedName,
        brand: brand.trim(),
        portionUnit,
        cookingMethod,
        seasonings: seasonings.trim(),
        ...parsedFields,
        fiberG: fiberSource === 'unknown' ? 0 : parsedFields.fiberG,
        ...(editingItem && !fiberTouched && !isValidFiberSource(editingItem.fiberSource)
          ? {}
          : {
              ...(fiberSource ? { fiberSource } : {}),
              ...(fiberConfidence ? { fiberConfidence } : {}),
              fiberUpdatedAt:
                editingItem && !fiberTouched && editingItem.fiberUpdatedAt
                  ? editingItem.fiberUpdatedAt
                  : new Date().toISOString(),
            }),
        riskTags,
        photoDataUrl,
        isEstimated,
        uncertaintyNote,
      });
      onClose();
    } catch (saveErr) {
      setFormError(saveErr?.message || '儲存食物紀錄失敗，請稍後再試。');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#FAF7F2] overflow-y-auto">
      <div className="max-w-md mx-auto min-h-screen pb-10 px-4 pt-4">
        <div className="flex items-center justify-between mb-3 sticky top-0 bg-[#FAF7F2]/95 backdrop-blur-xs py-2 z-10">
          <h2 className="text-base font-bold text-[#3D352E]">
            {editingItem ? '編輯食物紀錄' : '新增飲食紀錄'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-full bg-white border border-[#EFE9E0] text-[#7D7066]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick-Add Whole Foods Library Toggle */}
        {!editingItem && (
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setShowQuickLibrary((v) => !v)}
              className="w-full py-2.5 px-3.5 rounded-2xl bg-[#E9F0EA] text-[#4A5D4E] text-xs font-semibold flex items-center justify-between"
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> 常用原型食物快選（點擊一鍵帶入）
              </span>
              <span>{showQuickLibrary ? '收起' : '展開'}</span>
            </button>
            {showQuickLibrary && (
              <div className="mt-2 grid grid-cols-2 gap-2 bg-white p-3 rounded-2xl border border-[#EFE9E0]">
                {QUICK_WHOLE_FOODS.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    onClick={() => applyQuickFood(f)}
                    className="text-left p-2.5 rounded-xl bg-[#FAF7F2] hover:bg-[#E9F0EA]/60 transition border border-[#EFE9E0]"
                  >
                    <p className="text-xs font-semibold text-[#3D352E] truncate">{f.name}</p>
                    <p className="text-[10px] text-[#7D7066] mt-0.5">
                      {f.portionValue}{f.portionUnit} · {f.calories} kcal · P {f.proteinG}g
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Photo Upload & AI Recognition Box */}
        <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] mb-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#3D352E] flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-[#8FA893]" /> 食物照片與 AI 辨識
            </span>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="text-xs px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-[#5C4D42] font-medium"
            >
              {photoDataUrl ? '更換照片' : '上傳 / 拍照'}
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoChange}
            />
          </div>

          {photoDataUrl && (
            <div className="space-y-2.5">
              <div className="relative rounded-2xl overflow-hidden border border-[#EFE9E0]">
                <img src={photoDataUrl} alt="食物照片" className="w-full h-40 object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(null)}
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-black/50 text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                placeholder="補充說明給 AI（例如：半碗飯、少油、無糖豆漿）"
                value={aiHint}
                onChange={(e) => setAiHint(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
              <button
                type="button"
                onClick={handleAnalyzePhoto}
                disabled={analyzing}
                className="w-full py-2.5 rounded-2xl bg-[#5C4D42] text-[#FAF7F2] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> AI 辨識中，請稍候...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#E8B4B8]" /> 使用 Gemini AI 辨識食物
                  </>
                )}
              </button>
            </div>
          )}

          {aiError && (
            <p className="text-[11px] text-[#B57B45] bg-[#FDF4EB] rounded-xl px-3 py-2">{aiError}</p>
          )}
        </div>

        {/* AI Honesty Confirmation Banner */}
        {isEstimated && (
          <div className="mb-4 bg-[#FDF4EB] border border-[#E3A869]/40 rounded-2xl p-3 flex items-start gap-2">
            <Info className="w-4 h-4 text-[#B57B45] shrink-0 mt-0.5" />
            <div className="text-[11px] text-[#7A522B]">
              <p className="font-semibold">AI 估算值（請確認份量與用油）</p>
              <p className="mt-0.5">{uncertaintyNote}</p>
            </div>
          </div>
        )}

        {/* Main Confirmation Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            {/* Meal Type Selector */}
            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">餐別</label>
              <div className="grid grid-cols-5 gap-1">
                {MEAL_CONFIG.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMealType(m.id)}
                    className={`py-1.5 rounded-xl text-[11px] font-medium transition ${
                      mealType === m.id
                        ? 'bg-[#5C4D42] text-[#FAF7F2]'
                        : 'bg-[#FAF7F2] text-[#7D7066]'
                    }`}
                  >
                    {m.title.split(' ')[1]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">食物名稱 *</label>
              <input
                type="text"
                required
                placeholder="例如：香煎雞胸肉佐花椰菜"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">
                品牌（選填，品牌食品建議優先參照包裝營養標籤）
              </label>
              <input
                type="text"
                placeholder="例如：Kirkland、義美、Subway"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1 whitespace-nowrap">份量數值 *</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={portionValue}
                  onChange={(e) => handlePortionValueChange(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">單位</label>
                <select
                  value={portionUnit}
                  onChange={(e) => setPortionUnit(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                >
                  {PORTION_UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">烹調方式</label>
                <select
                  value={cookingMethod}
                  onChange={(e) => setCookingMethod(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                >
                  {COOKING_METHODS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Oil & Seasonings */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">額外用油 (g)</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={oilAddedG}
                    onChange={(e) => setOilAddedG(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                  />
                  <button
                    type="button"
                    onClick={applyOilToMacros}
                    title="將用油熱量(+9kcal/g)與脂肪(+1g/g)加進下方營養素"
                    className="px-2 rounded-xl bg-[#E9F0EA] text-[#4A5D4E] text-[10px] font-medium shrink-0"
                  >
                    +計入
                  </button>
                </div>
                <p className="text-[10px] text-[#9A8E84] mt-0.5">每 1g 油 ≈ 9 kcal / 1g 脂肪</p>
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">調味料 / 醬汁</label>
                <input
                  type="text"
                  placeholder="例如：少許鹽、和風醬1匙"
                  value={seasonings}
                  onChange={(e) => setSeasonings(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>
          </div>

          {/* Nutrition Numbers */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            <h3 className="text-xs font-semibold text-[#3D352E]">營養素明細（請確認數值）</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">熱量 (kcal) *</label>
                <input
                  type="number"
                  step="1"
                  required
                  value={calories}
                  onChange={(e) => handleManualMacroEdit('calories', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">蛋白質 (g) *</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={proteinG}
                  onChange={(e) => handleManualMacroEdit('proteinG', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">脂肪 (g) *</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={fatG}
                  onChange={(e) => handleManualMacroEdit('fatG', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">碳水化合物 (g) *</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={carbsG}
                  onChange={(e) => handleManualMacroEdit('carbsG', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label className="block text-[11px] text-[#7D7066] whitespace-nowrap">
                    膳食纖維 (g)
                  </label>
                  {fiberSource && (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-full whitespace-nowrap ${
                        fiberSource === 'database' || fiberSource === 'label'
                          ? 'bg-[#E9F0EA] text-[#4A5D4E]'
                          : fiberSource === 'manual'
                          ? 'bg-[#F3ECE4] text-[#5C4D42]'
                          : 'bg-[#FDF4EB] text-[#B57B45]'
                      }`}
                    >
                      {FIBER_SOURCE_LABELS[fiberSource]}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  placeholder={fiberSource === 'unknown' ? 'Unknown' : '0'}
                  value={fiberG}
                  onChange={(e) => handleManualMacroEdit('fiberG', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
                <div className="flex items-center gap-1 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (fiberG.trim() !== '') {
                        setFiberTouched(true);
                        setFiberAutoEnabled(false);
                        setFiberSource('label');
                        setFiberConfidence('high');
                        setFiberNote('來源：包裝營養標籤。');
                      }
                    }}
                    className="text-[9px] px-1.5 py-0.5 rounded bg-[#FAF7F2] border border-[#EFE9E0] text-[#5C4D42]"
                  >
                    標記為標籤
                  </button>
                  {!editingItem && (
                    <button
                      type="button"
                      onClick={() => {
                        setFiberAutoEnabled(true);
                        setFiberTouched(false);
                      }}
                      className="text-[9px] px-1.5 py-0.5 rounded bg-[#FAF7F2] border border-[#EFE9E0] text-[#7D7066]"
                    >
                      重新自動比對
                    </button>
                  )}
                </div>
                {fiberNote && (
                  <p className="text-[9px] text-[#7D7066] mt-0.5 leading-snug">{fiberNote}</p>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">鈉 (mg)</label>
                <input
                  type="number"
                  step="1"
                  value={sodiumMg}
                  onChange={(e) => handleManualMacroEdit('sodiumMg', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>

            {/* Risk Tags */}
            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1.5">風險標籤（供水腫與肚脹歸因分析）</label>
              <div className="flex flex-wrap gap-1.5">
                {RISK_TAG_OPTIONS.map((tag) => {
                  const active = riskTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleRiskTag(tag)}
                      className={`px-2.5 py-1 rounded-full text-[11px] transition ${
                        active
                          ? 'bg-[#FDF4EB] text-[#B57B45] border border-[#E3A869]'
                          : 'bg-[#FAF7F2] text-[#7D7066] border border-[#EFE9E0]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {formError && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 rounded-2xl bg-[#8FA893] text-white text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50 shadow-xs"
          >
            {isSubmitting ? '儲存中...' : editingItem ? '確認修改並重新計算' : '確認加入今日飲食'}
          </button>
        </form>
      </div>
    </div>
  );
}

function NextMealRecommendationCard({ profile, summary }) {
  const remKcal = Math.round(profile.targetCalories - summary.totalCaloriesIn);
  const remP = Math.round((profile.targetProteinG - summary.totalProteinG) * 10) / 10;
  const remF = Math.round((profile.targetFatG - summary.totalFatG) * 10) / 10;
  const remC = Math.round((profile.targetCarbsG - summary.totalCarbsG) * 10) / 10;
  const favs = profile.favoriteFoods || [];

  const rec = useMemo(() => {
    if (remKcal <= 120) {
      return {
        title: '今日熱量已接近理想範圍，以輕盈收尾為主',
        reason:
          remP > 15
            ? `今日熱量已足夠，但蛋白質還差約 ${remP}g。如果不餓不用勉強，若微餓可補一點純蛋白或無糖希臘乳酪，穩定夜間食慾。`
            : '今日整體攝取非常均衡！多喝溫水、好好休息，不需要刻意節食或過度限制。',
        suggestions: ['無糖低脂希臘乳酪 100g', '水煮蛋白 2 顆', '溫熱無糖豆漿 200ml'],
      };
    }

    if (remP >= 25 && remF <= 12) {
      return {
        title: '高蛋白、低脂飽足感組合',
        reason: `目前蛋白質還差 ${remP}g，但脂肪額度已接近目標（剩 ${Math.max(0, remF)}g）。優先選擇低脂高蛋白原型食物，搭配足量蔬菜讓你吃得飽又不超標。`,
        suggestions: ['舒肥雞胸肉 / 雞柳', '清蒸白身魚（鱈魚/鯛魚）', '川燙蝦仁 / 干貝', '低脂希臘乳酪', '水煮蛋白'],
      };
    }

    if (remP >= 25 && remC >= 40) {
      const favPick = favs.slice(0, 3).join('、');
      return {
        title: '完整均衡正餐（穩定食慾、降低零食慾望）',
        reason: `你還有 ${remKcal} kcal、蛋白質 ${remP}g 與碳水 ${remC}g 的充裕額度。正餐吃足優質蛋白＋原型澱粉＋蔬菜，能讓血糖平穩、自然減少想吃零食的衝動。`,
        suggestions: [
          `主菜（蛋白）：${favPick || '雞胸肉、鮭魚、蝦仁'} 120–150g`,
          '優質碳水：地瓜 120g 或 糙米飯 150g',
          '高纖蔬菜：2 拳頭份量（如花椰菜、深綠葉菜）',
        ],
      };
    }

    return {
      title: '溫和原型食物搭配建議',
      reason: `目前剩餘約 ${remKcal} kcal（P ${Math.max(0, remP)}g / F ${Math.max(0, remF)}g / C ${Math.max(0, remC)}g）。挑 1 份你喜歡的優質蛋白搭配清爽蔬菜與適量原型碳水即可。`,
      suggestions: ['毛豆仁 / 嫩豆腐＋煎蛋', '無糖希臘乳酪＋莓果與少量燕麥', '清燉雞湯或鮮魚湯＋燙青菜'],
    };
  }, [remKcal, remP, remF, remC, favs]);

  return (
    <div className="bg-[#E9F0EA]/70 border border-[#8FA893]/35 rounded-3xl p-4 space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-full bg-[#8FA893] text-white flex items-center justify-center shrink-0">
          <ChefHat className="w-4 h-4" />
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5C6E5F]">
            下一餐飽足感建議
          </p>
          <h3 className="text-sm font-bold text-[#3D352E]">{rec.title}</h3>
        </div>
      </div>
      <p className="text-xs text-[#4A5D4E] leading-relaxed">{rec.reason}</p>
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {rec.suggestions.map((s) => (
          <span
            key={s}
            className="text-[11px] px-2.5 py-1 rounded-xl bg-white/90 text-[#3D352E] border border-[#8FA893]/25"
          >
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

function createEmptyIngredientRow() {
  return {
    _key: generateId('ing'),
    name: '',
    brand: '',
    portionValue: '100',
    portionUnit: 'g',
    cookingMethod: '生食',
    calories: '',
    proteinG: '',
    fatG: '',
    carbsG: '',
    fiberG: '0',
    sodiumMg: '0',
    oilAddedG: '0',
    seasonings: '',
    riskTags: [],
  };
}

function MealTemplateModal({ open, onClose, editingTemplate, onSaveTemplate }) {
  const [templateName, setTemplateName] = useState('');
  const [defaultMealType, setDefaultMealType] = useState('breakfast');
  const [rows, setRows] = useState([createEmptyIngredientRow()]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTemplate) {
      setTemplateName(editingTemplate.name || '');
      setDefaultMealType(editingTemplate.defaultMealType || 'breakfast');
      setRows(
        (editingTemplate.ingredients || []).map((ing) => ({
          _key: generateId('ing'),
          name: ing.name || '',
          brand: ing.brand || '',
          portionValue: String(ing.portionValue ?? '1'),
          portionUnit: ing.portionUnit || 'g',
          cookingMethod:
            typeof ing.cookingMethod === 'string' && COOKING_METHODS.includes(ing.cookingMethod)
              ? ing.cookingMethod
              : '',
          calories: String(ing.calories ?? ''),
          proteinG: String(ing.proteinG ?? ''),
          fatG: String(ing.fatG ?? ''),
          carbsG: String(ing.carbsG ?? ''),
          fiberG: String(ing.fiberG ?? '0'),
          sodiumMg: String(ing.sodiumMg ?? '0'),
          oilAddedG: String(ing.oilAddedG ?? '0'),
          seasonings: ing.seasonings || '',
          riskTags: Array.isArray(ing.riskTags) ? [...ing.riskTags] : [],
        }))
      );
    } else {
      setTemplateName('');
      setDefaultMealType('breakfast');
      setRows([createEmptyIngredientRow()]);
    }
    setFormError('');
    setSubmitting(false);
  }, [open, editingTemplate]);

  if (!open) return null;

  const liveTotals = computeMealTemplateTotals(rows);

  const updateRow = (key, field, value) => {
    setRows((prev) => prev.map((r) => (r._key === key ? { ...r, [field]: value } : r)));
  };

  const toggleRowRiskTag = (key, tag) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r._key !== key) return r;
        const exists = r.riskTags.includes(tag);
        return {
          ...r,
          riskTags: exists ? r.riskTags.filter((t) => t !== tag) : [...r.riskTags, tag],
        };
      })
    );
  };

  const removeRow = (key) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r._key !== key) : prev));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    if (!templateName.trim()) {
      setFormError('請輸入餐單名稱。');
      return;
    }
    if (rows.length === 0) {
      setFormError('請至少加入 1 項食材。');
      return;
    }

    let normalizedIngredients;
    try {
      normalizedIngredients = rows.map((r, idx) =>
        normalizeMealTemplateIngredient(
          {
            ...r,
            fiberG: r.fiberG === '' ? 0 : r.fiberG,
            sodiumMg: r.sodiumMg === '' ? 0 : r.sodiumMg,
            oilAddedG: r.oilAddedG === '' ? 0 : r.oilAddedG,
          },
          idx,
          '食材'
        )
      );
    } catch (err) {
      setFormError(err.message || '請確認所有食材名稱與數值欄位格式正確。');
      return;
    }

    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      await onSaveTemplate({
        id: editingTemplate?.id || generateId('meal_template'),
        name: templateName.trim(),
        defaultMealType,
        ingredients: normalizedIngredients,
        createdAt: editingTemplate?.createdAt || now,
        updatedAt: now,
      });
      onClose();
    } catch (err) {
      setFormError(err?.message || '儲存常用餐單失敗。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#FAF7F2] overflow-y-auto">
      <div className="max-w-md mx-auto min-h-screen pb-12 px-4 pt-4">
        <div className="flex items-center justify-between mb-3 sticky top-0 bg-[#FAF7F2]/95 backdrop-blur-xs py-2 z-10">
          <h2 className="text-base font-bold text-[#3D352E]">
            {editingTemplate ? '編輯常用餐單' : '新增常用餐單'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white border border-[#EFE9E0] text-[#7D7066]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Template Metadata */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">餐單名稱 *</label>
              <input
                type="text"
                required
                placeholder="例如：Katheryne's Yogurt Bowl"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">預設餐別</label>
              <div className="grid grid-cols-5 gap-1">
                {MEAL_CONFIG.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDefaultMealType(m.id)}
                    className={`py-1.5 rounded-xl text-[11px] font-medium transition ${
                      defaultMealType === m.id
                        ? 'bg-[#5C4D42] text-[#FAF7F2]'
                        : 'bg-[#FAF7F2] text-[#7D7066]'
                    }`}
                  >
                    {m.title.split(' ')[1]}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Summed Totals Preview */}
            <div className="bg-[#E9F0EA]/70 rounded-2xl p-3 text-[11px] text-[#4A5D4E] flex flex-col gap-0.5">
              <div className="flex justify-between font-semibold">
                <span>餐單合計（{rows.length} 項食材）</span>
                <span>{liveTotals.calories} kcal</span>
              </div>
              <div className="flex justify-between text-[10px]">
                <span>
                  P {liveTotals.proteinG}g · F {liveTotals.fatG}g · C {liveTotals.carbsG}g
                </span>
                <span>
                  {liveTotals.unknownFiberCount > 0
                    ? `已知纖 ${liveTotals.fiberG}g（${liveTotals.unknownFiberCount} 項未知）`
                    : `纖 ${liveTotals.fiberG}g`}{' '}
                  · 鈉 {liveTotals.sodiumMg}mg
                </span>
              </div>
            </div>
          </div>

          {/* Ingredient Rows */}
          <div className="space-y-3">
            {rows.map((row, idx) => (
              <div
                key={row._key}
                className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5C4D42]">食材 #{idx + 1}</span>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(row._key)}
                      className="text-[11px] text-[#9A8E84] hover:text-red-500 flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" /> 移除
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">食材名稱 *</label>
                    <input
                      type="text"
                      required
                      placeholder="例如：Greek Yogurt"
                      value={row.name}
                      onChange={(e) => updateRow(row._key, 'name', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">品牌（選填）</label>
                    <input
                      type="text"
                      placeholder="例如：PC Optimum"
                      value={row.brand}
                      onChange={(e) => updateRow(row._key, 'brand', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">份量 *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={row.portionValue}
                      onChange={(e) => updateRow(row._key, 'portionValue', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">單位</label>
                    <select
                      value={row.portionUnit}
                      onChange={(e) => updateRow(row._key, 'portionUnit', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    >
                      {PORTION_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">烹調</label>
                    <select
                      value={row.cookingMethod}
                      onChange={(e) => updateRow(row._key, 'cookingMethod', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    >
                      <option value="">未指定</option>
                      {COOKING_METHODS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">熱量 *</label>
                    <input
                      type="number"
                      step="1"
                      required
                      placeholder="kcal"
                      value={row.calories}
                      onChange={(e) => updateRow(row._key, 'calories', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">蛋白 *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      placeholder="g"
                      value={row.proteinG}
                      onChange={(e) => updateRow(row._key, 'proteinG', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">脂肪 *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      placeholder="g"
                      value={row.fatG}
                      onChange={(e) => updateRow(row._key, 'fatG', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">碳水 *</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      placeholder="g"
                      value={row.carbsG}
                      onChange={(e) => updateRow(row._key, 'carbsG', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">纖維 (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={row.fiberG}
                      onChange={(e) => updateRow(row._key, 'fiberG', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">鈉 (mg)</label>
                    <input
                      type="number"
                      step="1"
                      value={row.sodiumMg}
                      onChange={(e) => updateRow(row._key, 'sodiumMg', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#7D7066] mb-0.5">用油 (g)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={row.oilAddedG}
                      onChange={(e) => updateRow(row._key, 'oilAddedG', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {RISK_TAG_OPTIONS.map((tag) => {
                    const active = row.riskTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleRowRiskTag(row._key, tag)}
                        className={`px-2 py-0.5 rounded-full text-[10px] transition ${
                          active
                            ? 'bg-[#FDF4EB] text-[#B57B45] border border-[#E3A869]'
                            : 'bg-[#FAF7F2] text-[#7D7066] border border-[#EFE9E0]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, createEmptyIngredientRow()])}
              className="w-full py-2.5 rounded-2xl bg-white border border-dashed border-[#8FA893] text-[#4A5D4E] text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> 新增一項食材
            </button>
          </div>

          {formError && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-2xl bg-[#8FA893] text-white text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
          >
            {submitting ? '儲存中...' : editingTemplate ? '確認更新常用餐單' : '儲存常用餐單'}
          </button>
        </form>
      </div>
    </div>
  );
}

function FoodTab() {
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    profile,
    currentSummary,
    currentFoodItems,
    saveFoodItem,
    toggleFoodItem,
    removeFoodItem,
    saveMealTemplates,
    logMealTemplate,
  } = useDashboard();

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMealType, setModalMealType] = useState('lunch');
  const [editingItem, setEditingItem] = useState(null);

  // Custom Meal Templates UI state
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [quickLogTarget, setQuickLogTarget] = useState(null); // { template, mealType }
  const [loggingTemplateId, setLoggingTemplateId] = useState(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState(null);

  if (!profile) return null;

  const remKcal = Math.round(profile.targetCalories - currentSummary.totalCaloriesIn);
  const remP = Math.round((profile.targetProteinG - currentSummary.totalProteinG) * 10) / 10;
  const remF = Math.round((profile.targetFatG - currentSummary.totalFatG) * 10) / 10;
  const remC = Math.round((profile.targetCarbsG - currentSummary.totalCarbsG) * 10) / 10;

  const openAddModal = (mealId) => {
    setEditingItem(null);
    setModalMealType(mealId);
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setModalMealType(item.mealType);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Sticky Live Remaining Budget Bar + Date Switcher */}
      <div className="sticky top-2 z-20 bg-[#5C4D42] text-[#FAF7F2] rounded-2xl p-3.5 shadow-md">
        <div className="flex items-center justify-between text-[11px] mb-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
              className="p-1 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="前一天"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-medium px-1">{formatDisplayDate(selectedDate)}</span>
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
              className="p-1 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="後一天"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {selectedDate !== todayStr ? (
            <button
              onClick={() => setSelectedDate(todayStr)}
              className="text-[10px] px-2 py-0.5 rounded-full bg-[#E8B4B8]/30 text-[#FBF0F1]"
            >
              回今天
            </button>
          ) : (
            <span className="opacity-75">今日剩餘額度</span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="bg-white/10 rounded-xl py-1.5">
            <p className="text-[10px] opacity-75">剩餘熱量</p>
            <p className={`text-xs font-semibold ${remKcal < 0 ? 'text-[#F6C89F]' : ''}`}>
              {remKcal}
            </p>
          </div>
          <div className="bg-white/10 rounded-xl py-1.5">
            <p className="text-[10px] opacity-75">蛋白質</p>
            <p className="text-xs font-semibold">{remP}g</p>
          </div>
          <div className="bg-white/10 rounded-xl py-1.5">
            <p className="text-[10px] opacity-75">脂肪</p>
            <p className={`text-xs font-semibold ${remF < 0 ? 'text-[#F6C89F]' : ''}`}>{remF}g</p>
          </div>
          <div className="bg-white/10 rounded-xl py-1.5">
            <p className="text-[10px] opacity-75">碳水</p>
            <p className="text-xs font-semibold">{remC}g</p>
          </div>
        </div>
      </div>

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={() => openAddModal('lunch')}
          className="py-3 px-3 rounded-2xl bg-[#8FA893] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.98] transition"
        >
          <Camera className="w-4 h-4" /> 拍照 / AI 辨識食物
        </button>
        <button
          onClick={() => openAddModal('breakfast')}
          className="py-3 px-3 rounded-2xl bg-white border border-[#EFE9E0] text-[#3D352E] text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.98] transition"
        >
          <Plus className="w-4 h-4 text-[#8FA893]" /> 手動 / 常用快選
        </button>
      </div>

      {/* Custom Meal Templates Section (我的常用餐單) */}
      <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#3D352E]">我的常用餐單</h3>
            <p className="text-[10px] text-[#7D7066]">
              建立固定餐點組合，一鍵展開為多筆獨立飲食紀錄
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingTemplate(null);
              setTemplateModalOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[#E9F0EA] text-[#4A5D4E] text-xs font-semibold flex items-center gap-1 active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" /> 新增餐單
          </button>
        </div>

        {(!profile.favoriteMealTemplates || profile.favoriteMealTemplates.length === 0) ? (
          <p className="text-xs text-[#7D7066] text-center py-4 bg-[#FAF7F2] rounded-2xl">
            尚未建立常用餐單。點擊右上角「新增餐單」即可建立你的常吃組合（例如早餐優格碗）。
          </p>
        ) : (
          <div className="space-y-2.5">
            {profile.favoriteMealTemplates.map((tpl) => {
              const totals = computeMealTemplateTotals(tpl.ingredients);
              const isPickerOpen = quickLogTarget?.template?.id === tpl.id;
              const isDeleting = confirmDeleteTplId === tpl.id;
              const isLogging = loggingTemplateId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className="bg-[#FAF7F2] rounded-2xl p-3 border border-[#EFE9E0] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#3D352E] truncate">{tpl.name}</p>
                      <p className="text-[10px] text-[#7D7066] mt-0.5">
                        {tpl.ingredients.length} 項食材 · {totals.calories} kcal · P {totals.proteinG}g / F{' '}
                        {totals.fatG}g / C {totals.carbsG}g
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={Boolean(loggingTemplateId)}
                        onClick={() => {
                          setConfirmDeleteTplId(null);
                          setQuickLogTarget(
                            isPickerOpen
                              ? null
                              : { template: tpl, mealType: tpl.defaultMealType || 'breakfast' }
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#8FA893] text-white text-[11px] font-semibold active:scale-95 transition disabled:opacity-50"
                      >
                        {isLogging ? '加入中...' : '一鍵加入'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTemplate(tpl);
                          setTemplateModalOpen(true);
                        }}
                        className="p-1.5 rounded-xl text-[#8FA893] hover:bg-white transition"
                        aria-label="編輯餐單"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickLogTarget(null);
                          setConfirmDeleteTplId(isDeleting ? null : tpl.id);
                        }}
                        className="p-1.5 rounded-xl text-[#7D7066] hover:text-red-500 hover:bg-white transition"
                        aria-label="刪除餐單"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Meal Category Picker for One-Tap Logging */}
                  {isPickerOpen && (
                    <div className="bg-white rounded-xl p-2.5 border border-[#EFE9E0] space-y-2">
                      <p className="text-[10px] text-[#7D7066]">
                        選擇要加入的餐別（日期：{selectedDate}）：
                      </p>
                      <div className="grid grid-cols-5 gap-1">
                        {MEAL_CONFIG.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setQuickLogTarget((prev) => (prev ? { ...prev, mealType: m.id } : null))
                            }
                            className={`py-1 rounded-lg text-[10px] font-medium transition ${
                              quickLogTarget.mealType === m.id
                                ? 'bg-[#5C4D42] text-[#FAF7F2]'
                                : 'bg-[#FAF7F2] text-[#7D7066]'
                            }`}
                          >
                            {m.title.split(' ')[1]}
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQuickLogTarget(null)}
                          className="px-2.5 py-1 rounded-lg bg-[#FAF7F2] text-[10px] text-[#7D7066]"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(loggingTemplateId)}
                          onClick={async () => {
                            if (loggingTemplateId) return;
                            setLoggingTemplateId(tpl.id);
                            try {
                              await logMealTemplate(tpl, quickLogTarget.mealType, selectedDate);
                              setQuickLogTarget(null);
                            } finally {
                              setLoggingTemplateId(null);
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-[#8FA893] text-white text-[10px] font-semibold disabled:opacity-50"
                        >
                          確認加入 {tpl.ingredients.length} 項食材
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Delete Confirmation */}
                  {isDeleting && (
                    <div className="bg-red-50 border border-red-100 rounded-xl p-2.5 flex items-center justify-between text-[11px]">
                      <span className="text-red-700">刪除餐單？（不影響過去已記錄的飲食）</span>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTplId(null)}
                          className="px-2 py-1 rounded-lg bg-white text-[#7D7066]"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = (profile.favoriteMealTemplates || []).filter(
                              (t) => t.id !== tpl.id
                            );
                            await saveMealTemplates(next, `已刪除餐單「${tpl.name}」`);
                            setConfirmDeleteTplId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-red-500 text-white font-medium"
                        >
                          確認刪除
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5 Meal Cards with Per-Meal Nutrition Analysis Table */}
      <div className="space-y-3.5">
        {MEAL_CONFIG.map((meal) => {
          const Icon = meal.icon;
          const items = currentFoodItems.filter((f) => f.mealType === meal.id);
          const includedItems = items.filter((f) => f.isIncluded !== false);
          const mealTotals = includedItems.reduce(
            (acc, f) => ({
              kcal: acc.kcal + (Number(f.calories) || 0),
              p: acc.p + (Number(f.proteinG) || 0),
              f: acc.f + (Number(f.fatG) || 0),
              c: acc.c + (Number(f.carbsG) || 0),
            }),
            { kcal: 0, p: 0, f: 0, c: 0 }
          );
          const photos = items.filter((f) => f.photoDataUrl).map((f) => f.photoDataUrl);

          return (
            <div
              key={meal.id}
              className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-2xl bg-[#FAF7F2] flex items-center justify-center text-[#8FA893]">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#3D352E]">{meal.title}</h3>
                    <p className="text-[10px] text-[#7D7066]">{meal.hint}</p>
                  </div>
                </div>
                <button
                  onClick={() => openAddModal(meal.id)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#FAF7F2] hover:bg-[#E9F0EA] text-[#5C4D42] text-xs font-medium flex items-center gap-1 transition"
                >
                  <Plus className="w-3.5 h-3.5 text-[#8FA893]" /> 新增
                </button>
              </div>

              {/* Photo Thumbnails */}
              {photos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {photos.map((src, idx) => (
                    <img
                      key={idx}
                      src={src}
                      alt="餐點照片"
                      className="w-16 h-16 rounded-xl object-cover border border-[#EFE9E0] shrink-0"
                    />
                  ))}
                </div>
              )}

              {/* Compact Per-Meal Nutrition Table */}
              {items.length > 0 && (
                <div className="space-y-2.5">
                  <div className="overflow-x-auto -mx-1 px-1">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b border-[#EFE9E0] text-[#7D7066]">
                          <th className="py-1.5 pr-1 font-medium">食物</th>
                          <th className="py-1.5 px-1 font-medium">份量</th>
                          <th className="py-1.5 px-1 text-right font-medium">熱量</th>
                          <th className="py-1.5 px-1 text-right font-medium">P</th>
                          <th className="py-1.5 px-1 text-right font-medium">F</th>
                          <th className="py-1.5 pl-1 text-right font-medium">C</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#FAF7F2]">
                        {items.map((item) => {
                          const included = item.isIncluded !== false;
                          return (
                            <tr key={item.id} className={included ? '' : 'opacity-45'}>
                              <td className="py-2 pr-1">
                                <div className="flex items-start gap-1.5">
                                  <button
                                    onClick={() => toggleFoodItem(item)}
                                    className="mt-0.5 text-[#8FA893] shrink-0"
                                    aria-label="勾選計入"
                                  >
                                    {included ? (
                                      <CheckSquare className="w-3.5 h-3.5" />
                                    ) : (
                                      <Square className="w-3.5 h-3.5 text-[#C8B6A6]" />
                                    )}
                                  </button>
                                  <div>
                                    <p className="font-medium text-[#3D352E] leading-tight">
                                      {item.name}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                      {item.isEstimated && (
                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#FDF4EB] text-[#B57B45]">
                                          AI估算
                                        </span>
                                      )}
                                      {(item.riskTags || []).map((tag) => (
                                        <span
                                          key={tag}
                                          className="text-[9px] px-1.5 py-0.2 rounded bg-[#FBF0F1] text-[#B86E74]"
                                        >
                                          {tag}
                                        </span>
                                      ))}
                                      <button
                                        onClick={() => openEditModal(item)}
                                        className="text-[10px] text-[#8FA893] hover:underline ml-0.5"
                                      >
                                        編輯
                                      </button>
                                      <button
                                        onClick={() => removeFoodItem(item)}
                                        className="text-[10px] text-[#9A8E84] hover:text-red-500 ml-0.5"
                                      >
                                        刪除
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2 px-1 text-[#7D7066] whitespace-nowrap">
                                {item.portionValue}{item.portionUnit}
                              </td>
                              <td className="py-2 px-1 text-right font-semibold text-[#3D352E]">
                                {Math.round(item.calories)}
                              </td>
                              <td className="py-2 px-1 text-right text-[#5C6E5F]">
                                {item.proteinG}
                              </td>
                              <td className="py-2 px-1 text-right text-[#7D7066]">
                                {item.fatG}
                              </td>
                              <td className="py-2 pl-1 text-right text-[#7D7066]">
                                {item.carbsG}
                              </td>
                            </tr>
                          );
                        })}
                        {/* Total Row */}
                        <tr className="bg-[#FAF7F2] font-semibold text-[#3D352E]">
                          <td className="py-1.5 pl-2 rounded-l-lg" colSpan={2}>
                            本餐小計 Total
                          </td>
                          <td className="py-1.5 px-1 text-right">{Math.round(mealTotals.kcal)}</td>
                          <td className="py-1.5 px-1 text-right text-[#5C6E5F]">
                            {Math.round(mealTotals.p * 10) / 10}
                          </td>
                          <td className="py-1.5 px-1 text-right">
                            {Math.round(mealTotals.f * 10) / 10}
                          </td>
                          <td className="py-1.5 pl-1 pr-1 text-right rounded-r-lg">
                            {Math.round(mealTotals.c * 10) / 10}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Cumulative & Remaining Mini Summary */}
                  <div className="bg-[#FAF7F2] rounded-xl px-3 py-2 text-[10px] text-[#7D7066] flex flex-col gap-0.5">
                    <div className="flex justify-between">
                      <span>今日累積：{currentSummary.totalCaloriesIn} kcal</span>
                      <span>
                        P {currentSummary.totalProteinG}g · F {currentSummary.totalFatG}g · C{' '}
                        {currentSummary.totalCarbsG}g
                      </span>
                    </div>
                    <div className="flex justify-between text-[#5C6E5F] font-medium">
                      <span>今日剩餘：{remKcal} kcal</span>
                      <span>
                        P {remP}g · F {remF}g · C {remC}g
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Dynamic Next-Meal Satiety Recommendation Card */}
      <NextMealRecommendationCard profile={profile} summary={currentSummary} />

      {/* Add / Edit Food Modal */}
      <FoodModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialMealType={modalMealType}
        editingItem={editingItem}
        selectedDate={selectedDate}
        onSave={saveFoodItem}
      />

      {/* Create / Edit Custom Meal Template Modal */}
      <MealTemplateModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        editingTemplate={editingTemplate}
        onSaveTemplate={async (tpl) => {
          const existingList = Array.isArray(profile.favoriteMealTemplates)
            ? profile.favoriteMealTemplates
            : [];
          const exists = existingList.some((x) => x.id === tpl.id);
          const nextList = exists
            ? existingList.map((x) => (x.id === tpl.id ? tpl : x))
            : [...existingList, tpl];
          await saveMealTemplates(
            nextList,
            exists ? `已更新常用餐單「${tpl.name}」` : `已儲存常用餐單「${tpl.name}」`
          );
        }}
      />
    </div>
  );
}

// ============================================================================
// 9. ACTIVITY TAB (Phase 3 — Activity Tracking & Apple Health Integration)
// ============================================================================
function WorkoutModal({ open, onClose, editingRecord, selectedDate, onSave }) {
  const [date, setDate] = useState(selectedDate);
  const [startTime, setStartTime] = useState('');
  const [workoutType, setWorkoutType] = useState('Treadmill Walking');
  const [durationMin, setDurationMin] = useState('');
  const [distanceKm, setDistanceKm] = useState('');
  const [inclinePct, setInclinePct] = useState('');
  const [speedMph, setSpeedMph] = useState('');
  const [activeCaloriesKcal, setActiveCaloriesKcal] = useState('');
  const [countedInAppleHealth, setCountedInAppleHealth] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setDate(editingRecord.date || selectedDate);
      setStartTime(editingRecord.startTime || '');
      setWorkoutType(editingRecord.workoutType || 'Treadmill Walking');
      setDurationMin(String(editingRecord.durationMin ?? ''));
      setDistanceKm(editingRecord.distanceKm != null ? String(editingRecord.distanceKm) : '');
      setInclinePct(editingRecord.inclinePct != null ? String(editingRecord.inclinePct) : '');
      setSpeedMph(editingRecord.speedMph != null ? String(editingRecord.speedMph) : '');
      setActiveCaloriesKcal(
        editingRecord.activeCaloriesKcal != null ? String(editingRecord.activeCaloriesKcal) : ''
      );
      setCountedInAppleHealth(editingRecord.countedInAppleHealth !== false);
      setNotes(editingRecord.notes || '');
    } else {
      setDate(selectedDate);
      setStartTime('');
      setWorkoutType('Treadmill Walking');
      setDurationMin('');
      setDistanceKm('');
      setInclinePct('');
      setSpeedMph('');
      setActiveCaloriesKcal('');
      setCountedInAppleHealth(true);
      setNotes('');
    }
    setFormError('');
    setSubmitting(false);
  }, [open, editingRecord, selectedDate]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    if (!isValidCalendarDate(date)) {
      setFormError('請選擇有效的真實日期。');
      return;
    }

    let payload;
    try {
      payload = {
        ...(editingRecord || {}),
        date,
        startTime: startTime.trim(),
        workoutType,
        durationMin: parseStrictFiniteNumber(durationMin, '持續時間 (分鐘)', {
          min: 0,
          allowZero: false,
        }),
        distanceKm: parseOptionalFiniteNumber(distanceKm, '距離 (km)', { min: 0 }),
        inclinePct: parseOptionalFiniteNumber(inclinePct, '坡度 Incline (%)', { min: 0 }),
        speedMph: parseOptionalFiniteNumber(speedMph, '速度 Speed (mph)', { min: 0 }),
        activeCaloriesKcal: parseOptionalFiniteNumber(activeCaloriesKcal, '活動消耗 (kcal)', {
          min: 0,
        }),
        countedInAppleHealth,
        notes: notes.trim(),
      };
    } catch (err) {
      setFormError(err.message || '請檢查輸入數值是否為有效非負數字。');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setFormError(err?.message || '儲存運動紀錄失敗。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#FAF7F2] overflow-y-auto">
      <div className="max-w-md mx-auto min-h-screen pb-10 px-4 pt-4">
        <div className="flex items-center justify-between mb-4 sticky top-0 bg-[#FAF7F2]/95 backdrop-blur-xs py-2 z-10">
          <h2 className="text-base font-bold text-[#3D352E]">
            {editingRecord ? '編輯運動紀錄' : '新增運動紀錄'}
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white border border-[#EFE9E0] text-[#7D7066]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">日期 *</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">開始時間（選填）</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">運動類型 *</label>
              <select
                value={workoutType}
                onChange={(e) => setWorkoutType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              >
                {WORKOUT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">持續時間 (分鐘) *</label>
                <input
                  type="number"
                  step="1"
                  required
                  placeholder="例如：45"
                  value={durationMin}
                  onChange={(e) => setDurationMin(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">Active Calories (選填)</label>
                <input
                  type="number"
                  step="1"
                  placeholder="kcal"
                  value={activeCaloriesKcal}
                  onChange={(e) => setActiveCaloriesKcal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">距離 (km)</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="選填"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">Incline (%)</label>
                <input
                  type="number"
                  step="0.5"
                  placeholder="例如 14"
                  value={inclinePct}
                  onChange={(e) => setInclinePct(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">Speed (mph)</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="例如 2.7"
                  value={speedMph}
                  onChange={(e) => setSpeedMph(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>

            <label className="flex items-start gap-2 bg-[#FAF7F2] rounded-2xl p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={countedInAppleHealth}
                onChange={(e) => setCountedInAppleHealth(e.target.checked)}
                className="mt-0.5 accent-[#8FA893]"
              />
              <span className="text-[11px] text-[#5C4D42] leading-snug">
                <strong className="block mb-0.5">Apple Watch / Apple Health 同步狀態（影響熱量與運動分鐘計算）</strong>
                • <strong>已佩戴 Apple Watch 並且運動已記錄</strong>：保持勾選（系統不會重複加總此筆熱量與運動分鐘）。<br />
                • <strong>未佩戴 Apple Watch 或未被記錄</strong>：取消勾選（系統會將此筆熱量與運動分鐘補充計入當日總覽）。
              </span>
            </label>

            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">備註</label>
              <input
                type="text"
                placeholder="例如：上肢啞鈴課、狀態良好"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>
          </div>

          {formError && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-2xl bg-[#8FA893] text-white text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
          >
            {submitting ? '儲存中...' : editingRecord ? '確認修改運動紀錄' : '儲存運動紀錄'}
          </button>
        </form>
      </div>
    </div>
  );
}

function AppleHealthManualModal({ open, onClose, selectedDate, existingDaily, onSave }) {
  const [steps, setSteps] = useState('');
  const [restingEnergyKcal, setRestingEnergyKcal] = useState('');
  const [activeEnergyKcal, setActiveEnergyKcal] = useState('');
  const [totalEnergyBurnedKcal, setTotalEnergyBurnedKcal] = useState('');
  const [exerciseMinutes, setExerciseMinutes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSteps(existingDaily?.steps != null ? String(existingDaily.steps) : '');
    setRestingEnergyKcal(
      existingDaily?.restingEnergyKcal != null ? String(existingDaily.restingEnergyKcal) : ''
    );
    setActiveEnergyKcal(
      existingDaily?.activeEnergyKcal != null ? String(existingDaily.activeEnergyKcal) : ''
    );
    setTotalEnergyBurnedKcal(
      existingDaily?.totalEnergyBurnedKcal != null
        ? String(existingDaily.totalEnergyBurnedKcal)
        : ''
    );
    setExerciseMinutes(
      existingDaily?.exerciseMinutes != null ? String(existingDaily.exerciseMinutes) : ''
    );
    setFormError('');
    setSubmitting(false);
  }, [open, existingDaily, selectedDate]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    let payload;
    try {
      payload = {
        date: selectedDate,
        steps: parseOptionalFiniteNumber(steps, '步數 Steps', { min: 0 }),
        restingEnergyKcal: parseOptionalFiniteNumber(restingEnergyKcal, '靜息能量 Resting Energy', {
          min: 0,
        }),
        activeEnergyKcal: parseOptionalFiniteNumber(activeEnergyKcal, '活動能量 Active Energy', {
          min: 0,
        }),
        totalEnergyBurnedKcal: parseOptionalFiniteNumber(
          totalEnergyBurnedKcal,
          '總消耗 Total Energy Burned',
          { min: 0 }
        ),
        exerciseMinutes: parseOptionalFiniteNumber(exerciseMinutes, '運動時間 Exercise Minutes', {
          min: 0,
        }),
        source: 'manual_apple_health',
      };
    } catch (err) {
      setFormError(err.message || '請輸入有效的非負數字。');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setFormError(err?.message || '儲存 Apple Health 數據失敗。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
      <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-base font-semibold text-[#3D352E]">手動更新 Apple Health 數據</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7D7066]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[#7D7066] mb-3">日期：{formatDisplayDate(selectedDate)}</p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">步數 (Steps)</label>
              <input
                type="number"
                step="1"
                placeholder="尚未記錄"
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">運動時間 (分鐘)</label>
              <input
                type="number"
                step="1"
                placeholder="尚未記錄"
                value={exerciseMinutes}
                onChange={(e) => setExerciseMinutes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">靜息能量 (kcal)</label>
              <input
                type="number"
                step="1"
                placeholder="Resting"
                value={restingEnergyKcal}
                onChange={(e) => setRestingEnergyKcal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#7D7066] mb-1">活動能量 (kcal)</label>
              <input
                type="number"
                step="1"
                placeholder="Active"
                value={activeEnergyKcal}
                onChange={(e) => setActiveEnergyKcal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#7D7066] mb-1">
              總消耗 Total Energy Burned（選填；若填寫將直接採用，不再重複加 Resting）
            </label>
            <input
              type="number"
              step="1"
              placeholder="留空則由 Resting + Active 自動計算"
              value={totalEnergyBurnedKcal}
              onChange={(e) => setTotalEnergyBurnedKcal(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
            />
          </div>

          {formError && (
            <p className="text-xs text-red-600 bg-red-50 rounded-xl p-2.5">{formError}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-2xl bg-[#5C4D42] text-[#FAF7F2] text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? '儲存中...' : '儲存並同步首頁'}
          </button>
        </form>
      </div>
    </div>
  );
}

function ActivityTab({ onOpenSettings }) {
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    profile,
    currentSummary,
    currentActivityRecords,
    currentAppleHealthDaily,
    saveActivityRecord,
    removeActivityRecord,
    saveAppleHealthDaily,
    importAppleHealthCsvRecords,
    showToast,
  } = useDashboard();

  const [workoutModalOpen, setWorkoutModalOpen] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState(null);
  const [ahModalOpen, setAhModalOpen] = useState(false);
  const [csvPreview, setCsvPreview] = useState(null);
  const [csvError, setCsvError] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [showShortcutArch, setShowShortcutArch] = useState(false);
  const csvInputRef = useRef(null);

  if (!profile) return null;

  const handleCsvFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCsvError('');
    setCsvPreview(null);
    try {
      const text = await file.text();
      const parsed = parseAppleHealthCsv(text);
      setCsvPreview({ ...parsed, fileName: file.name });
    } catch (err) {
      setCsvError(err.message || 'CSV 解析失敗，請檢查檔案格式。');
    }
  };

  const handleConfirmCsvImport = async () => {
    if (!csvPreview || importingCsv) return;
    setImportingCsv(true);
    try {
      await importAppleHealthCsvRecords(csvPreview.records);
      setCsvPreview(null);
    } catch (err) {
      showToast(err.message || 'CSV 匯入失敗，原有資料未受影響。', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  const fmtVal = (val, suffix = '') => (val != null ? `${val.toLocaleString()}${suffix}` : '尚未記錄');

  return (
    <div className="space-y-4">
      {/* Date Switcher Header */}
      <div className="bg-[#5C4D42] text-[#FAF7F2] rounded-3xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="前一天"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium px-1">{formatDisplayDate(selectedDate)}</span>
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="後一天"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {selectedDate !== todayStr && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="ml-1 text-[11px] px-2 py-0.5 rounded-full bg-[#E8B4B8]/25 text-[#FBF0F1]"
              >
                回今天
              </button>
            )}
          </div>
          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
            aria-label="設定"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Energy Balance Highlight Row */}
        <div className="grid grid-cols-3 gap-2 bg-white/10 rounded-2xl p-3 text-center">
          <div>
            <p className="text-[10px] text-[#FAF7F2]/75">熱量攝取 In</p>
            <p className="text-sm font-bold mt-0.5">{currentSummary.totalCaloriesIn} kcal</p>
          </div>
          <div className="border-x border-white/15">
            <p className="text-[10px] text-[#FAF7F2]/75">總消耗 Burned</p>
            <p className="text-sm font-bold mt-0.5">
              {fmtVal(currentSummary.totalEnergyBurnedKcal, ' kcal')}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[#FAF7F2]/75">能量差 Balance</p>
            <p className="text-sm font-bold mt-0.5">
              {currentSummary.energyBalanceKcal != null
                ? `${currentSummary.energyBalanceKcal > 0 ? '+' : ''}${currentSummary.energyBalanceKcal} kcal`
                : '尚未記錄'}
            </p>
          </div>
        </div>
      </div>

      {/* Daily Activity & Apple Health Metrics Card */}
      <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#3D352E] flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[#8FA893]" /> 每日活動與消耗總覽
          </h2>
          <button
            onClick={() => setAhModalOpen(true)}
            className="text-xs px-2.5 py-1 rounded-xl bg-[#E9F0EA] text-[#4A5D4E] font-medium"
          >
            手動更新數據
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-[#FAF7F2] rounded-2xl p-3">
            <p className="text-[11px] text-[#7D7066] flex items-center gap-1">
              <Footprints className="w-3.5 h-3.5 text-[#8FA893]" /> 今日步數 Steps
            </p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {fmtVal(currentSummary.steps)}
            </p>
          </div>
          <div className="bg-[#FAF7F2] rounded-2xl p-3">
            <p className="text-[11px] text-[#7D7066] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#8FA893]" /> 運動時間 Exercise
            </p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {fmtVal(currentSummary.exerciseMinutes, ' 分鐘')}
            </p>
          </div>
          <div className="bg-[#FAF7F2] rounded-2xl p-3">
            <p className="text-[11px] text-[#7D7066]">靜息能量 Resting</p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {fmtVal(currentSummary.restingEnergyKcal, ' kcal')}
            </p>
          </div>
          <div className="bg-[#FAF7F2] rounded-2xl p-3">
            <p className="text-[11px] text-[#7D7066]">活動能量 Active</p>
            <p className="text-base font-semibold text-[#3D352E] mt-1">
              {fmtVal(currentSummary.activeEnergyKcal, ' kcal')}
            </p>
          </div>
        </div>

        <div className="text-[11px] text-[#7D7066] bg-[#FAF7F2] rounded-2xl p-3 space-y-1">
          <div className="flex justify-between">
            <span>
              資料來源：{currentSummary.appleHealthSource || '尚未記錄'}
              {Array.isArray(currentAppleHealthDaily?.sourceDetails) &&
                currentAppleHealthDaily.sourceDetails.length > 0 &&
                ` (${currentAppleHealthDaily.sourceDetails
                  .map((s) => (s === 'unknown_source' ? '未知來源' : s))
                  .join('、')})`}
            </span>
            {currentSummary.appleHealthSyncedAt && (
              <span>
                {new Date(currentSummary.appleHealthSyncedAt).toLocaleTimeString('zh-TW', {
                  timeZone: APP_TIMEZONE,
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
          <p className="text-[10px] text-[#8FA893]">
            防重複計算規則：若 Apple Health 已提供 Total Energy Burned，直接採用而不重複加總靜息能量；未有數據時維持空白，絕不以 0 kcal 假設。
          </p>
        </div>
      </div>

      {/* Manual Workout Logging Section (Multiple Workouts per Day) */}
      <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#3D352E]">今日運動紀錄</h2>
            <p className="text-[10px] text-[#7D7066]">
              支援同一天多筆運動（跑步機坡度、啞鈴重訓、健身課程等）
            </p>
          </div>
          <button
            onClick={() => {
              setEditingWorkout(null);
              setWorkoutModalOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl bg-[#8FA893] text-white text-xs font-medium flex items-center gap-1 active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" /> 新增運動
          </button>
        </div>

        {currentActivityRecords.length === 0 ? (
          <p className="text-xs text-[#7D7066] text-center py-5 bg-[#FAF7F2] rounded-2xl">
            今日尚未記錄運動。點擊右上角「新增運動」即可記錄。
          </p>
        ) : (
          <div className="space-y-2.5">
            {currentActivityRecords.map((act) => (
              <div
                key={act.id}
                className="bg-[#FAF7F2] rounded-2xl p-3.5 border border-[#EFE9E0] space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#3D352E]">{act.workoutType}</span>
                      {act.startTime && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-[#7D7066]">
                          {act.startTime}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-[#5C4D42] mt-1">
                      <span>{act.durationMin} 分鐘</span>
                      {act.distanceKm != null && <span>· {act.distanceKm} km</span>}
                      {act.inclinePct != null && <span>· Incline {act.inclinePct}%</span>}
                      {act.speedMph != null && <span>· {act.speedMph} mph</span>}
                      {act.activeCaloriesKcal != null && (
                        <span className="text-[#5C6E5F] font-medium">
                          · {act.activeCaloriesKcal} kcal
                        </span>
                      )}
                    </div>
                    {act.notes && <p className="text-[11px] text-[#7D7066] mt-1">{act.notes}</p>}
                    <p className="text-[10px] text-[#9A8E84] mt-1">
                      {act.countedInAppleHealth
                        ? '已計入 Apple Health（不重複疊加總消耗）'
                        : '未佩戴手錶（計入補充活動消耗）'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        setEditingWorkout(act);
                        setWorkoutModalOpen(true);
                      }}
                      className="p-1.5 rounded-xl text-[#8FA893] hover:bg-white transition"
                      aria-label="編輯運動"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeActivityRecord(act)}
                      className="p-1.5 rounded-xl text-[#7D7066] hover:text-red-500 hover:bg-white transition"
                      aria-label="刪除運動"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <WorkoutModal
        open={workoutModalOpen}
        onClose={() => setWorkoutModalOpen(false)}
        editingRecord={editingWorkout}
        selectedDate={selectedDate}
        onSave={saveActivityRecord}
      />

      <AppleHealthManualModal
        open={ahModalOpen}
        onClose={() => setAhModalOpen(false)}
        selectedDate={selectedDate}
        existingDaily={currentAppleHealthDaily}
        onSave={saveAppleHealthDaily}
      />
    </div>
  );
}

// ============================================================================
// 10. CYCLE TAB (Phase 4 — Menstrual Cycle & Bloating Analysis)
// ============================================================================
function CycleModal({ open, onClose, editingCycle, selectedDate, onSave }) {
  const [startDate, setStartDate] = useState(selectedDate);
  const [endDate, setEndDate] = useState('');
  const [flowIntensity, setFlowIntensity] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingCycle) {
      setStartDate(editingCycle.startDate || selectedDate);
      setEndDate(editingCycle.endDate || '');
      setFlowIntensity(editingCycle.flowIntensity || '');
      setNotes(editingCycle.notes || '');
    } else {
      setStartDate(selectedDate);
      setEndDate('');
      setFlowIntensity('');
      setNotes('');
    }
    setFormError('');
    setSubmitting(false);
  }, [open, editingCycle, selectedDate]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    const torontoToday = getTorontoDateStr();
    if (!isValidCalendarDate(startDate)) {
      setFormError('請選擇有效的月經開始日期。');
      return;
    }
    if (startDate > torontoToday) {
      setFormError(
        `月經開始日期不可晚於今日 (${torontoToday})；僅能記錄截至今日的實際經期日期。`
      );
      return;
    }
    const trimmedEnd = endDate.trim();
    if (trimmedEnd) {
      if (!isValidCalendarDate(trimmedEnd)) {
        setFormError('月經結束日期格式無效。');
        return;
      }
      if (trimmedEnd > torontoToday) {
        setFormError(
          `月經結束日期不可晚於今日 (${torontoToday})；僅能記錄截至今日的實際經期日期。`
        );
        return;
      }
      if (trimmedEnd < startDate) {
        setFormError('結束日期不可早於開始日期。');
        return;
      }
    }

    setSubmitting(true);
    try {
      await onSave({
        ...(editingCycle || {}),
        startDate,
        endDate: trimmedEnd || null,
        flowIntensity: flowIntensity || null,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setFormError(err?.message || '儲存生理週期紀錄失敗。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
      <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-[#3D352E]">
            {editingCycle ? '編輯經期紀錄' : '新增經期紀錄'}
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7D7066]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-[11px] text-[#7D7066] mb-1">經期開始日期 *</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[#7D7066] mb-1">
              經期結束日期（選填，若仍在經期中可先留空）
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[#7D7066] mb-1">經量 Flow Intensity（選填）</label>
            <div className="grid grid-cols-3 gap-1.5">
              {FLOW_INTENSITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFlowIntensity((prev) => (prev === opt.id ? '' : opt.id))}
                  className={`py-2 rounded-xl text-[11px] font-medium transition ${
                    flowIntensity === opt.id
                      ? 'bg-[#E8B4B8] text-[#3D352E] font-semibold'
                      : 'bg-[#FAF7F2] text-[#7D7066] border border-[#EFE9E0]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#7D7066] mb-1">備註（選填）</label>
            <input
              type="text"
              placeholder="例如：第一天微悶痛、睡眠正常"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
            />
          </div>

          {formError && (
            <p className="text-xs text-red-600 bg-red-50 rounded-xl p-2.5">{formError}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-2xl bg-[#5C4D42] text-[#FAF7F2] text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? '儲存中...' : editingCycle ? '確認修改經期紀錄' : '儲存經期紀錄'}
          </button>
        </form>
      </div>
    </div>
  );
}

function BowelMovementModal({
  open,
  onClose,
  editingRecord,
  selectedDate,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  editingRecord: BowelMovement | null;
  selectedDate: string;
  onSave: (record: Partial<BowelMovement> & { date: string; time: string }) => Promise<BowelMovement>;
}) {
  const [date, setDate] = useState<string>(selectedDate);
  const [time, setTime] = useState<string>(() => getTorontoTimeStr());
  const [bristolType, setBristolType] = useState<BristolStoolType | null>(null);
  const [stoolColor, setStoolColor] = useState<string | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setDate(editingRecord.date);
      setTime(editingRecord.time);
      setBristolType(editingRecord.bristolType);
      setStoolColor(editingRecord.stoolColor);
      setSymptoms(Array.isArray(editingRecord.symptoms) ? [...editingRecord.symptoms] : []);
      setNotes(editingRecord.notes || '');
    } else {
      setDate(selectedDate);
      setTime(getTorontoTimeStr());
      setBristolType(null);
      setStoolColor(null);
      setSymptoms([]);
      setNotes('');
    }
    setFormError('');
    setSubmitting(false);
  }, [open, editingRecord, selectedDate]);

  if (!open) return null;

  const toggleSymptom = (symId: string) => {
    setSymptoms((prev) =>
      prev.includes(symId) ? prev.filter((item) => item !== symId) : [...prev, symId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    if (!isValidCalendarDate(date)) {
      setFormError('請選擇有效的排便日期 (YYYY-MM-DD)。');
      return;
    }
    if (!isValidTimeStr(time)) {
      setFormError('請選擇有效的排便時間 (HH:MM)。');
      return;
    }
    if (bristolType !== null && (bristolType < 1 || bristolType > 7)) {
      setFormError('Bristol 糞便分類必須為 1 至 7。');
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        ...(editingRecord || {}),
        date,
        time,
        bristolType,
        stoolColor,
        symptoms,
        notes: notes.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : '儲存排便紀錄失敗，請稍後再試。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#FAF7F2] overflow-y-auto">
      <div className="max-w-md mx-auto min-h-screen pb-10 px-4 pt-4">
        <div className="flex items-center justify-between mb-3 sticky top-0 bg-[#FAF7F2]/95 backdrop-blur-xs py-2 z-10">
          <h2 className="text-base font-bold text-[#3D352E]">
            {editingRecord ? '編輯排便紀錄' : '記錄一次排便'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white border border-[#EFE9E0] text-[#7D7066]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Date & Time */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">日期 *</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">時間 *</label>
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>
          </div>

          {/* Bristol Stool Chart (Types 1-7) */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#3D352E]">
                Bristol 糞便分類（選填，再點一次可取消）
              </h3>
              <span className="text-[10px] text-[#7D7066]">
                {bristolType ? `已選 Type ${bristolType}` : '未選擇'}
              </span>
            </div>
            <div className="space-y-1.5">
              {BRISTOL_STOOL_TYPES.map((item) => {
                const active = bristolType === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => setBristolType((prev) => (prev === item.type ? null : item.type))}
                    className={`w-full text-left p-2.5 rounded-2xl border transition flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#E9F0EA] border-[#8FA893] text-[#3D352E]'
                        : 'bg-[#FAF7F2] border-[#EFE9E0] text-[#5C4D42]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold">{item.shortLabel}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/80 text-[#5C6E5F]">
                          {item.interpretation}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#7D7066] mt-0.5">{item.description}</p>
                    </div>
                    <span className="text-xs font-mono text-[#7D7066] shrink-0 tracking-widest">
                      {item.visual}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stool Color */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-2.5">
            <h3 className="text-xs font-semibold text-[#3D352E]">糞便顏色（選填）</h3>
            <div className="grid grid-cols-3 gap-1.5">
              {STOOL_COLOR_OPTIONS.map((opt) => {
                const active = stoolColor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStoolColor((prev) => (prev === opt.id ? null : opt.id))}
                    className={`px-2 py-2 rounded-xl text-[11px] border transition flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#5C4D42] text-[#FAF7F2] border-[#5C4D42]'
                        : 'bg-[#FAF7F2] text-[#5C4D42] border-[#EFE9E0]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                    <span className="truncate">{opt.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bowel Symptoms (Multi-select) */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-2.5">
            <h3 className="text-xs font-semibold text-[#3D352E]">伴隨症狀（可多選，選填）</h3>
            <div className="flex flex-wrap gap-1.5">
              {BOWEL_SYMPTOM_OPTIONS.map((opt) => {
                const active = symptoms.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleSymptom(opt.id)}
                    className={`px-2.5 py-1.5 rounded-full text-[11px] border transition ${
                      active
                        ? 'bg-[#FDF4EB] text-[#B57B45] border-[#E3A869] font-medium'
                        : 'bg-[#FAF7F2] text-[#7D7066] border-[#EFE9E0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Notes */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-2">
            <label className="block text-xs font-semibold text-[#3D352E]">備註（選填）</label>
            <textarea
              rows={2}
              placeholder="例如：早餐後排便、昨晚吃了較多蔬果或辣食"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs resize-none"
            />
          </div>

          {formError && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-2xl bg-[#8FA893] text-white text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
          >
            {submitting ? '儲存中...' : editingRecord ? '確認更新排便紀錄' : '儲存排便紀錄'}
          </button>
        </form>
      </div>
    </div>
  );
}

function CycleTab() {
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    cycleRecords,
    cycleAnalytics,
    dailySymptomsMap,
    currentDailySymptom,
    dailySummariesMap,
    currentSummary,
    currentFoodItems,
    allFoodItems,
    weightRecords,
    saveCycleRecord,
    removeCycleRecord,
    saveDailySymptom,
    removeDailySymptom,
    bowelMovements,
    currentBowelMovements,
    saveBowelMovement,
    removeBowelMovement,
  } = useDashboard();

  const [subTab, setSubTab] = useState('calendar'); // 'calendar' | 'symptoms' | 'bowel' | 'correlation'
  const [bowelModalOpen, setBowelModalOpen] = useState<boolean>(false);
  const [editingBowel, setEditingBowel] = useState<BowelMovement | null>(null);
  const [confirmDeleteBowelId, setConfirmDeleteBowelId] = useState<string | null>(null);
  const [bowelCalendarMonth, setBowelCalendarMonth] = useState<string>(() =>
    selectedDate.slice(0, 7)
  );
  const bowelDailyDetailRef = useRef<HTMLDivElement | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => selectedDate.slice(0, 7)); // YYYY-MM
  const [cycleModalOpen, setCycleModalOpen] = useState(false);
  const [editingCycle, setEditingCycle] = useState(null);

  // Daily symptom draft state (allows partial entry — null means not logged)
  const [symDraft, setSymDraft] = useState({
    bloating: null,
    waterRetention: null,
    constipation: null,
    breastTenderness: null,
    fatigue: null,
    mood: null,
    sleepHours: '',
    notes: '',
  });
  const [symError, setSymError] = useState('');
  const [savingSym, setSavingSym] = useState(false);

  useEffect(() => {
    setCalendarMonth(selectedDate.slice(0, 7));
  }, [selectedDate]);

  useEffect(() => {
    setBowelCalendarMonth(selectedDate.slice(0, 7));
  }, [selectedDate]);

  useEffect(() => {
    if (currentDailySymptom) {
      setSymDraft({
        bloating: currentDailySymptom.bloating ?? null,
        waterRetention: currentDailySymptom.waterRetention ?? null,
        constipation: currentDailySymptom.constipation ?? null,
        breastTenderness: currentDailySymptom.breastTenderness ?? null,
        fatigue: currentDailySymptom.fatigue ?? null,
        mood: currentDailySymptom.mood ?? null,
        sleepHours:
          currentDailySymptom.sleepHours != null ? String(currentDailySymptom.sleepHours) : '',
        notes: currentDailySymptom.notes || '',
      });
    } else {
      setSymDraft({
        bloating: null,
        waterRetention: null,
        constipation: null,
        breastTenderness: null,
        fatigue: null,
        mood: null,
        sleepHours: '',
        notes: '',
      });
    }
    setSymError('');
  }, [currentDailySymptom, selectedDate]);

  const currentPhaseInfo = useMemo(
    () => getRecordedCyclePhaseForDate(selectedDate, cycleRecords, todayStr),
    [selectedDate, cycleRecords, todayStr]
  );

  // Build calendar grid for calendarMonth (YYYY-MM)
  const calendarDays = useMemo(() => {
    const [y, m] = calendarMonth.split('-').map(Number);
    const firstDayUtc = new Date(Date.UTC(y, m - 1, 1));
    const startWeekday = firstDayUtc.getUTCDay(); // 0=Sun
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const phaseInfo = getRecordedCyclePhaseForDate(ds, cycleRecords, todayStr);
      const sym = dailySymptomsMap[ds] || null;
      const hasSymptom = Boolean(sym);
      const highBloat = (sym?.bloating ?? 0) >= 3 || (sym?.waterRetention ?? 0) >= 3;
      cells.push({
        dateStr: ds,
        day: d,
        isPeriod: phaseInfo.phase === 'period',
        hasSymptom,
        highBloat,
      });
    }
    return cells;
  }, [calendarMonth, cycleRecords, dailySymptomsMap, todayStr]);

  const shiftMonth = (delta) => {
    const [y, m] = calendarMonth.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    setCalendarMonth(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  // Lifestyle factors for selectedDate read strictly from existing stores (never auto-fill 0)
  const lifestyleFactors = useMemo(() => {
    const hasFoodToday = currentFoodItems.some((f) => f.isIncluded !== false);
    const summaryExists = Boolean(dailySummariesMap[selectedDate]);
    return {
      sleepHours: currentDailySymptom?.sleepHours ?? null,
      waterMl: summaryExists && currentSummary.waterMl > 0 ? currentSummary.waterMl : null,
      sodiumMg: hasFoodToday ? currentSummary.totalSodiumMg : null,
      carbsG: hasFoodToday ? currentSummary.totalCarbsG : null,
      exerciseMinutes: currentSummary.exerciseMinutes ?? null,
      steps: currentSummary.steps ?? null,
    };
  }, [currentFoodItems, dailySummariesMap, selectedDate, currentSummary, currentDailySymptom]);

  // Weight & Bloating 30-day chart series (only real recorded dates)
  const correlationChartData = useMemo(() => {
    const weightMap = {};
    for (const w of weightRecords) weightMap[w.date] = w;
    const arr = [];
    for (let i = 29; i >= 0; i--) {
      const d = shiftDateStr(selectedDate, -i);
      const w = weightMap[d];
      const s = dailySymptomsMap[d];
      if (!w && !s) continue;
      arr.push({
        date: d,
        name: d.slice(5),
        weightKg: w ? w.weightKg : null,
        bloating: s?.bloating ?? null,
        waterRetention: s?.waterRetention ?? null,
      });
    }
    return arr;
  }, [weightRecords, dailySymptomsMap, selectedDate]);

  const correlation = useMemo(
    () =>
      computeWeightBloatingCorrelation({
        weightRecords,
        dailySymptomsMap,
        cycleRecords,
        dailySummariesMap,
        allFoodItems,
        todayStr,
      }),
    [weightRecords, dailySymptomsMap, cycleRecords, dailySummariesMap, allFoodItems, todayStr]
  );

  const handleSaveSymptom = async (e) => {
    e.preventDefault();
    if (savingSym) return;
    setSymError('');
    setSavingSym(true);
    try {
      const parsedSleepHours = parseOptionalFiniteNumber(symDraft.sleepHours, '昨晚睡眠時數', {
        min: 0,
      });
      await saveDailySymptom({
        date: selectedDate,
        ...symDraft,
        sleepHours: parsedSleepHours,
      });
    } catch (err) {
      setSymError(err?.message || '儲存症狀失敗。');
    } finally {
      setSavingSym(false);
    }
  };

  useEffect(() => {
    setConfirmDeleteBowelId(null);
  }, [selectedDate]);

  const shiftBowelMonth = (delta: number) => {
    const [y, m] = bowelCalendarMonth.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    setBowelCalendarMonth(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`
    );
  };

  const bowelMonthData = useMemo(() => {
    const [y, m] = bowelCalendarMonth.split('-').map(Number);
    const firstDayUtc = new Date(Date.UTC(y, m - 1, 1));
    const startWeekday = firstDayUtc.getUTCDay(); // 0=Sun
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const monthPrefix = `${bowelCalendarMonth}-`;

    const countByDate: Record<string, number> = {};
    const bristolCounts: Record<number, number> = {};
    let totalCount = 0;

    for (const rec of bowelMovements) {
      if (!rec.date.startsWith(monthPrefix)) continue;
      countByDate[rec.date] = (countByDate[rec.date] || 0) + 1;
      totalCount += 1;
      if (rec.bristolType !== null) {
        bristolCounts[rec.bristolType] = (bristolCounts[rec.bristolType] || 0) + 1;
      }
    }

    const recordedDays = Object.keys(countByDate).length;
    const avgPerRecordedDay =
      recordedDays > 0 ? (totalCount / recordedDays).toFixed(1) : null;

    const cells: Array<{ dateStr: string; day: number; count: number } | null> = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        dateStr: ds,
        day: d,
        count: countByDate[ds] || 0,
      });
    }

    const monthEn = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    }).format(firstDayUtc);

    return {
      cells,
      monthLabelZh: `${y} 年 ${m} 月`,
      monthLabelEn: monthEn,
      recordedDays,
      totalCount,
      avgPerRecordedDay,
      bristolCounts,
    };
  }, [bowelCalendarMonth, bowelMovements]);

  // Cycle length lookup by startDate
  const lengthAfterStartMap = useMemo(() => {
    const map = {};
    for (const item of cycleAnalytics.lengths) {
      map[item.fromStartDate] = item.days;
    }
    return map;
  }, [cycleAnalytics]);

  return (
    <div className="space-y-4">
      {/* Header Card with Date Switcher & Cycle Overview */}
      <div className="bg-[#5C4D42] text-[#FAF7F2] rounded-3xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, -1))}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="前一天"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium px-1">{formatDisplayDate(selectedDate)}</span>
            <button
              onClick={() => setSelectedDate(shiftDateStr(selectedDate, 1))}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="後一天"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {selectedDate !== todayStr && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="ml-1 text-[11px] px-2 py-0.5 rounded-full bg-[#E8B4B8]/25 text-[#FBF0F1]"
              >
                回今天
              </button>
            )}
          </div>
          <button
            onClick={() => {
              setEditingCycle(null);
              setCycleModalOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-[#E8B4B8] text-[#3D352E] text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" /> 記錄經期
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 bg-white/10 rounded-2xl p-3 text-center">
          <div>
            <p className="text-[10px] text-[#FAF7F2]/75">已記錄經期</p>
            <p className="text-sm font-bold mt-0.5">{cycleRecords.length} 次</p>
          </div>
          <div className="border-x border-white/15">
            <p className="text-[10px] text-[#FAF7F2]/75">實際平均週期</p>
            <p className="text-sm font-bold mt-0.5">
              {cycleAnalytics.avgCycleLengthDays != null
                ? `${cycleAnalytics.avgCycleLengthDays} 天`
                : '資料不足'}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-[#FAF7F2]/75 whitespace-nowrap">當日狀態</p>
            <p
              className="text-xs font-semibold mt-0.5 whitespace-nowrap"
              title={currentPhaseInfo.label}
            >
              {currentPhaseInfo.phase === 'period'
                ? `經期第 ${currentPhaseInfo.periodDay} 天`
                : currentPhaseInfo.phase === 'pre'
                ? '經前'
                : currentPhaseInfo.phase === 'post'
                ? '經後'
                : '一般日'}
            </p>
          </div>
        </div>

        <p className="text-[10px] text-[#FAF7F2]/75 mt-2.5">
          {cycleAnalytics.intervalCount >= 2
            ? cycleAnalytics.hasNotableVariation
              ? `基於 ${cycleAnalytics.intervalCount} 個實測週期間隔（範圍 ${cycleAnalytics.minLength}–${cycleAnalytics.maxLength} 天）：紀錄中的週期長度差異較大。此為純紀錄統計，不構成醫學判斷。`
              : `基於 ${cycleAnalytics.intervalCount} 個實測週期間隔（範圍 ${cycleAnalytics.minLength}–${cycleAnalytics.maxLength} 天），依你實際記錄的經期開始日計算。`
            : cycleAnalytics.intervalCount === 1
            ? `目前僅有 1 個實測週期間隔（${cycleAnalytics.avgCycleLengthDays} 天），尚不足以觀察週期波動幅度；系統不預設 28 天。`
            : '資料不足：系統不預設 28 天週期；記錄至少兩次不同開始日期的經期後，將依實際間隔計算平均週期。'}
        </p>

        {cycleAnalytics.duplicateStartDates.length > 0 && (
          <div className="mt-2.5 bg-[#FDF4EB] text-[#7A522B] rounded-xl p-2.5 text-[11px] leading-snug">
            <strong>偵測到重複的經期開始日期：</strong>
            {cycleAnalytics.duplicateStartDates.join('、')}。為保護原有資料，系統未自動刪除任何紀錄，但計算週期平均時已自動去重；建議於下方歷史清單中手動整理。
          </div>
        )}
      </div>

      {/* Sub-tab Switcher */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-[#EFE9E0]">
        {[
          { id: 'calendar', label: '日曆週期' },
          { id: 'bowel', label: '排便紀錄' },
          { id: 'correlation', label: '體重關聯' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`py-2 rounded-xl text-xs font-medium transition ${
              subTab === t.id
                ? 'bg-[#5C4D42] text-[#FAF7F2] shadow-xs'
                : 'text-[#7D7066] hover:bg-[#FAF7F2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: CALENDAR VIEW & CYCLE HISTORY */}
      {subTab === 'calendar' && (
        <div className="space-y-4">
          {/* Monthly Calendar View */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <button
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7D7066]"
                aria-label="上個月"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h3 className="text-sm font-semibold text-[#3D352E]">
                {calendarMonth.replace('-', ' 年 ')} 月
              </h3>
              <button
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7D7066]"
                aria-label="下個月"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#7D7066]">
              {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
                <div key={d} className="py-1 font-medium">
                  {d}
                </div>
              ))}
              {calendarDays.map((cell, idx) => {
                if (!cell) return <div key={`empty_${idx}`} />;
                const isSelected = cell.dateStr === selectedDate;
                const isToday = cell.dateStr === todayStr;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr)}
                    className={`relative h-9 rounded-xl text-xs flex flex-col items-center justify-center transition ${
                      cell.isPeriod
                        ? 'bg-[#FBF0F1] text-[#A6535B] font-semibold'
                        : 'bg-[#FAF7F2]/60 text-[#3D352E]'
                    } ${isSelected ? 'ring-2 ring-[#5C4D42]' : ''} ${
                      isToday && !isSelected ? 'ring-1 ring-[#8FA893]' : ''
                    }`}
                  >
                    <span>{cell.day}</span>
                    {cell.hasSymptom && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                          cell.highBloat ? 'bg-[#D4A373]' : 'bg-[#8FA893]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-[10px] text-[#7D7066]">
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-[#FBF0F1] border border-[#E8B4B8]" /> 實際記錄經期
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#8FA893]" /> 已記症狀
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#D4A373]" /> 腹脹/水腫 ≥ 3
              </span>
            </div>
          </div>

          {/* Recorded Cycles List */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3D352E]">
                經期歷史紀錄（共 {cycleRecords.length} 筆）
              </h3>
              <button
                onClick={() => {
                  setEditingCycle(null);
                  setCycleModalOpen(true);
                }}
                className="text-xs text-[#8FA893] font-medium hover:underline"
              >
                + 新增一筆
              </button>
            </div>

            {cycleRecords.length === 0 ? (
              <p className="text-xs text-[#7D7066] text-center py-5 bg-[#FAF7F2] rounded-2xl">
                尚未有經期紀錄。點擊上方「記錄經期」輸入你的實際月經日期。
              </p>
            ) : (
              <div className="space-y-2.5">
                {cycleRecords.map((cyc) => {
                  const durationDays = cyc.endDate
                    ? daysBetweenDateStr(cyc.startDate, cyc.endDate) + 1
                    : null;
                  const actualCycleLen = lengthAfterStartMap[cyc.startDate] ?? null;
                  return (
                    <div
                      key={cyc.id}
                      className="bg-[#FAF7F2] rounded-2xl p-3.5 border border-[#EFE9E0] flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[#3D352E]">
                            {cyc.startDate}
                            {cyc.endDate ? ` ～ ${cyc.endDate}` : ' ～ 進行中 / 未填結束日'}
                          </span>
                          {cyc.flowIntensity && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FBF0F1] text-[#A6535B]">
                              {cyc.flowIntensity}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] text-[#7D7066]">
                          {durationDays != null && <span>經期 {durationDays} 天</span>}
                          {actualCycleLen != null && (
                            <span className="text-[#5C6E5F] font-medium">
                              · 實際週期長度 {actualCycleLen} 天
                            </span>
                          )}
                        </div>
                        {cyc.notes && <p className="text-[11px] text-[#7D7066]">{cyc.notes}</p>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingCycle(cyc);
                            setCycleModalOpen(true);
                          }}
                          className="p-1.5 rounded-xl text-[#8FA893] hover:bg-white transition"
                          aria-label="編輯經期"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => removeCycleRecord(cyc.id)}
                          className="p-1.5 rounded-xl text-[#7D7066] hover:text-red-500 hover:bg-white transition"
                          aria-label="刪除經期"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: BOWEL MOVEMENT TRACKER (100% LOCAL) */}
      {subTab === 'bowel' && (
        <div className="space-y-4">
          {/* Monthly Bowel Movement Calendar & Statistics */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#3D352E]">
                📅 月度排便回顧 · Monthly Bowel Review
              </h3>
              <span className="text-[10px] text-[#7D7066]">點擊日期查看明細</span>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftBowelMonth(-1)}
                className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7D7066] active:scale-95 transition"
                aria-label="上個月排便紀錄"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="text-center">
                <p className="text-sm font-semibold text-[#3D352E]">
                  {bowelMonthData.monthLabelZh}
                </p>
                <p className="text-[10px] text-[#7D7066]">{bowelMonthData.monthLabelEn}</p>
              </div>
              <button
                type="button"
                onClick={() => shiftBowelMonth(1)}
                className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7D7066] active:scale-95 transition"
                aria-label="下個月排便紀錄"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#7D7066]">
              {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
                <div key={d} className="py-1 font-medium">
                  {d}
                </div>
              ))}
              {bowelMonthData.cells.map((cell, idx) => {
                if (!cell) return <div key={`bm_empty_${idx}`} />;
                const isSelected = cell.dateStr === selectedDate;
                const isToday = cell.dateStr === todayStr;
                const hasRecord = cell.count > 0;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedDate(cell.dateStr);
                      setTimeout(() => {
                        bowelDailyDetailRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                        });
                      }, 40);
                    }}
                    className={`relative h-10 rounded-xl text-xs flex flex-col items-center justify-center transition active:scale-95 ${
                      hasRecord
                        ? 'bg-[#E9F0EA]/80 text-[#3D352E] font-semibold'
                        : 'bg-[#FAF7F2]/60 text-[#5C4D42]'
                    } ${isSelected ? 'ring-2 ring-[#5C4D42] bg-[#F3ECE4]' : ''} ${
                      isToday && !isSelected ? 'ring-1 ring-[#8FA893]' : ''
                    }`}
                  >
                    <span className="leading-none">{cell.day}</span>
                    {cell.count === 1 && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#8FA893] mt-1"
                        aria-label="1 次排便"
                      />
                    )}
                    {cell.count > 1 && (
                      <span
                        className="mt-0.5 px-1.5 py-0 rounded-full bg-[#8FA893] text-white text-[9px] font-bold leading-tight"
                        aria-label={`${cell.count} 次排便`}
                      >
                        {cell.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-[10px] text-[#7D7066]">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#8FA893]" /> 1 次排便
              </span>
              <span className="flex items-center gap-1">
                <span className="px-1.5 rounded-full bg-[#8FA893] text-white text-[9px] font-bold">
                  2
                </span>{' '}
                多次排便
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded border-2 border-[#5C4D42]" /> 目前選取
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded border border-[#8FA893]" /> 今日
              </span>
            </div>

            {/* Compact Monthly Statistics */}
            <div className="pt-2 border-t border-[#EFE9E0] space-y-2.5">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                  <p className="text-[10px] text-[#7D7066]">有紀錄日數</p>
                  <p className="text-sm font-bold text-[#3D352E] mt-0.5">
                    {bowelMonthData.recordedDays} 天
                  </p>
                </div>
                <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                  <p className="text-[10px] text-[#7D7066]">排便總次數</p>
                  <p className="text-sm font-bold text-[#5C4D42] mt-0.5">
                    {bowelMonthData.totalCount} 次
                  </p>
                </div>
                <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                  <p className="text-[10px] text-[#7D7066]">每日平均次數</p>
                  <p className="text-sm font-bold text-[#5C6E5F] mt-0.5">
                    {bowelMonthData.avgPerRecordedDay !== null
                      ? `${bowelMonthData.avgPerRecordedDay} 次`
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Optional Monthly Bristol Stool Chart Distribution */}
              {(() => {
                const monthBristolEntries = BRISTOL_STOOL_TYPES.filter(
                  (b) => (bowelMonthData.bristolCounts[b.type] || 0) > 0
                );
                if (monthBristolEntries.length === 0) return null;
                return (
                  <div className="bg-[#FAF7F2] rounded-2xl p-2.5 space-y-1.5">
                    <p className="text-[10px] font-semibold text-[#7D7066]">
                      本月 Bristol 型態分布
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {monthBristolEntries.map((item) => (
                        <span
                          key={item.type}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-[#E9F0EA] text-[#4A5D4E] font-medium"
                        >
                          {item.shortLabel} × {bowelMonthData.bristolCounts[item.type]}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* A. Today's Summary Card */}
          <div
            ref={bowelDailyDetailRef}
            className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#3D352E]">
                  💩 排便紀錄 · Bowel Movement Tracker
                </h3>
                <p className="text-[10px] text-[#7D7066]">
                  日期：{formatDisplayDate(selectedDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingBowel(null);
                  setBowelModalOpen(true);
                }}
                className="px-3 py-2 rounded-xl bg-[#8FA893] text-white text-xs font-semibold flex items-center gap-1 active:scale-95 transition shrink-0 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> 記錄一次排便
              </button>
            </div>

            {(() => {
              const count = currentBowelMovements.length;
              const latest = count > 0 ? currentBowelMovements[count - 1] : null;
              const latestBristol = latest?.bristolType
                ? BRISTOL_STOOL_TYPES.find((b) => b.type === latest.bristolType)
                : null;
              let statusText = '當日尚未記錄排便，點擊右上角「記錄一次排便」開始追蹤。';
              if (count > 0) {
                const types = currentBowelMovements
                  .map((b) => b.bristolType)
                  .filter((t): t is BristolStoolType => t !== null);
                if (types.some((t) => t === 7)) {
                  statusText = '當日包含水狀便（Type 7），建議留意補水並觀察後續變化。';
                } else if (types.some((t) => t <= 2)) {
                  statusText = '當日包含偏硬型態（Type 1–2），可留意飲水與膳食纖維攝取。';
                } else if (types.every((t) => t === 3 || t === 4) && types.length > 0) {
                  statusText = '當日已記錄之型態大致落在理想成形區間（Type 3–4）。';
                } else {
                  statusText = `當日已記錄 ${count} 次排便，可於下方查看明細與本地每日摘要。`;
                }
              }
              return (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                      <p className="text-[10px] text-[#7D7066]">當日次數</p>
                      <p className="text-base font-bold text-[#3D352E] mt-0.5">{count} 次</p>
                    </div>
                    <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                      <p className="text-[10px] text-[#7D7066]">最近時間</p>
                      <p className="text-sm font-bold text-[#5C4D42] mt-1">
                        {latest ? latest.time : '—'}
                      </p>
                    </div>
                    <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                      <p className="text-[10px] text-[#7D7066]">最近型態</p>
                      <p className="text-xs font-bold text-[#5C6E5F] mt-1 truncate">
                        {latestBristol ? latestBristol.shortLabel : '—'}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5C4D42] bg-[#FAF7F2] rounded-2xl px-3 py-2 leading-relaxed">
                    {statusText}
                  </p>
                </>
              );
            })()}
          </div>

          {/* B. Chronological Bowel Movement History */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3D352E]">
                當日排便明細（共 {currentBowelMovements.length} 筆）
              </h3>
              <span className="text-[10px] text-[#7D7066]">依時間先後排序</span>
            </div>

            {currentBowelMovements.length === 0 ? (
              <p className="text-xs text-[#7D7066] text-center py-5 bg-[#FAF7F2] rounded-2xl">
                {selectedDate} 尚未有排便紀錄。
              </p>
            ) : (
              <div className="space-y-2.5">
                {currentBowelMovements.map((rec) => {
                  const bristolInfo = rec.bristolType
                    ? BRISTOL_STOOL_TYPES.find((b) => b.type === rec.bristolType)
                    : null;
                  const colorInfo = rec.stoolColor
                    ? STOOL_COLOR_OPTIONS.find((c) => c.id === rec.stoolColor)
                    : null;
                  const isConfirmingDel = confirmDeleteBowelId === rec.id;

                  return (
                    <div
                      key={rec.id}
                      className="bg-[#FAF7F2] rounded-2xl p-3.5 border border-[#EFE9E0] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-[#3D352E]">{rec.time}</span>
                            {bristolInfo && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E9F0EA] text-[#4A5D4E] font-medium">
                                {bristolInfo.shortLabel} · {bristolInfo.interpretation}
                              </span>
                            )}
                            {colorInfo && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#EFE9E0] text-[#5C4D42] inline-flex items-center gap-1">
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: colorInfo.dotColor }}
                                />
                                {colorInfo.label.split(' ')[0]}
                              </span>
                            )}
                          </div>

                          {rec.symptoms.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {rec.symptoms.map((symId) => {
                                const label =
                                  BOWEL_SYMPTOM_OPTIONS.find((s) => s.id === symId)?.label || symId;
                                const isWarnSym =
                                  symId === 'Visible blood' || symId === 'Abdominal pain';
                                return (
                                  <span
                                    key={symId}
                                    className={`text-[10px] px-2 py-0.5 rounded-full ${
                                      isWarnSym
                                        ? 'bg-red-50 text-red-700 border border-red-200'
                                        : 'bg-[#FDF4EB] text-[#B57B45]'
                                    }`}
                                  >
                                    {label}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {rec.notes && (
                            <p className="text-[11px] text-[#7D7066] leading-snug">{rec.notes}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteBowelId(null);
                              setEditingBowel(rec);
                              setBowelModalOpen(true);
                            }}
                            className="p-1.5 rounded-xl text-[#8FA893] hover:bg-white transition"
                            aria-label="編輯排便紀錄"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteBowelId(isConfirmingDel ? null : rec.id)
                            }
                            className="p-1.5 rounded-xl text-[#7D7066] hover:text-red-500 hover:bg-white transition"
                            aria-label="刪除排便紀錄"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isConfirmingDel && (
                        <div className="bg-red-50 border border-red-100 rounded-xl p-2.5 flex items-center justify-between text-[11px]">
                          <span className="text-red-700">確定要刪除此筆排便紀錄？</span>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBowelId(null)}
                              className="px-2 py-1 rounded-lg bg-white text-[#7D7066]"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await removeBowelMovement(rec.id);
                                setConfirmDeleteBowelId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-red-500 text-white font-medium"
                            >
                              確認刪除
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* C. Local Daily Summary (Rule-Based, 100% Offline) */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3D352E]">每日排便摘要（本地整理）</h3>
              <span className="text-[10px] text-[#7D7066]">純本地計算 · 無需連線</span>
            </div>

            {(() => {
              const count = currentBowelMovements.length;
              const latest = count > 0 ? currentBowelMovements[count - 1] : null;
              const distCounts: Record<number, number> = {};
              const recordedTypes: BristolStoolType[] = [];
              let hasWarningSign = false;

              for (const rec of currentBowelMovements) {
                if (rec.bristolType !== null) {
                  distCounts[rec.bristolType] = (distCounts[rec.bristolType] || 0) + 1;
                  recordedTypes.push(rec.bristolType);
                }
                if (
                  rec.stoolColor === 'Black' ||
                  rec.stoolColor === 'Pale / Clay-colored' ||
                  rec.symptoms.includes('Visible blood')
                ) {
                  hasWarningSign = true;
                }
              }

              const distEntries = BRISTOL_STOOL_TYPES.filter((b) => (distCounts[b.type] || 0) > 0);

              let observation = '當日尚未有排便紀錄，記錄後將自動整理型態分布與觀察重點。';
              if (count > 0) {
                if (recordedTypes.length === 0) {
                  observation = `當日共記錄 ${count} 次排便，但尚未選擇 Bristol 型態，可於編輯時補充以便觀察。`;
                } else {
                  const hasHard = recordedTypes.some((t) => t <= 2);
                  const hasIdeal = recordedTypes.some((t) => t === 3 || t === 4);
                  const hasSoft = recordedTypes.some((t) => t === 5 || t === 6);
                  const hasWatery = recordedTypes.some((t) => t === 7);

                  if (hasWatery) {
                    observation =
                      '當日出現水狀便（Type 7），建議留意水分與電解質補充，並觀察未來 1–2 天是否持續。';
                  } else if (hasHard && (hasSoft || hasIdeal)) {
                    observation =
                      '當日同時記錄到偏硬（Type 1–2）與成形／偏軟型態，腸道蠕動可能略有波動，可持續觀察數日。';
                  } else if (hasHard) {
                    observation =
                      '當日記錄以偏硬型態（Type 1–2）為主，可留意飲水量、膳食纖維攝取與日常活動量。';
                  } else if (hasSoft && !hasIdeal) {
                    observation =
                      '當日記錄以偏軟／軟糊型態（Type 5–6）為主，可留意近期飲食油脂、乳製品或作息變化。';
                  } else {
                    observation =
                      '當日記錄的型態大致落在成形且順暢的區間（Type 3–4），維持目前的飲水與飲食節奏即可。';
                  }
                }
              }

              return (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                      <p className="text-[10px] text-[#7D7066]">當日總次數</p>
                      <p className="font-semibold text-[#3D352E] mt-0.5">{count} 次</p>
                    </div>
                    <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                      <p className="text-[10px] text-[#7D7066]">最近一次時間</p>
                      <p className="font-semibold text-[#3D352E] mt-0.5">
                        {latest ? latest.time : '—'}
                      </p>
                    </div>
                  </div>

                  {/* Bristol Stool Chart Distribution */}
                  <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#3D352E]">Bristol 型態分布</p>
                    {distEntries.length === 0 ? (
                      <p className="text-[11px] text-[#7D7066]">當日尚無已標註的 Bristol 型態。</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {distEntries.map((item) => (
                          <span
                            key={item.type}
                            className="text-[11px] px-2.5 py-1 rounded-full bg-[#E9F0EA] text-[#4A5D4E] font-medium"
                          >
                            {item.shortLabel} ({item.interpretation}) × {distCounts[item.type]}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Rule-Based Observation */}
                  <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1">
                    <p className="text-[11px] font-semibold text-[#3D352E]">今日型態觀察</p>
                    <p className="text-[11px] text-[#5C4D42] leading-relaxed">{observation}</p>
                  </div>

                  {/* Non-Diagnostic Health Reminder */}
                  <div
                    className={`rounded-2xl p-3 text-[11px] leading-relaxed ${
                      hasWarningSign
                        ? 'bg-[#FDF4EB] border border-[#E3A869] text-[#7A522B]'
                        : 'bg-[#E9F0EA]/50 text-[#5C6E5F]'
                    }`}
                  >
                    {hasWarningSign
                      ? '提醒：當日紀錄包含較需留意的顏色或血絲症狀（如黑色、灰白色或可見血絲）。飲食或藥物雖可能影響顏色，但若症狀持續或伴隨明顯不適，建議諮詢專業醫師評估。'
                      : '健康小提醒：此摘要僅供個人日常觀察與紀錄，不構成醫學診斷；如出現持續腹痛、血便、黑便或排便習慣長期明顯改變，請諮詢醫師。'}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: WEIGHT & BLOATING CORRELATION */}
      {subTab === 'correlation' && (
        <div className="space-y-4">
          {/* Weight & Bloating Dual Chart (Last 30 Days with Real Records) */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3D352E]">近 30 日體重 × 腹脹走勢</h3>
              {correlation.waistSummary && (
                <span className="text-[11px] text-[#5C6E5F]">
                  腰圍最新 {correlation.waistSummary.latest} cm
                  {correlation.waistSummary.diff != null
                    ? ` (${correlation.waistSummary.diff > 0 ? '+' : ''}${correlation.waistSummary.diff})`
                    : ''}
                </span>
              )}
            </div>

            {correlationChartData.length >= 2 ? (
              <div className="w-full h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={correlationChartData}
                    margin={{ top: 10, right: 0, left: -24, bottom: 0 }}
                  >
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#7D7066' }} axisLine={false} tickLine={false} />
                    <YAxis
                      yAxisId="left"
                      domain={['dataMin - 0.5', 'dataMax + 0.5']}
                      tick={{ fontSize: 10, fill: '#5C4D42' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 5]}
                      tick={{ fontSize: 10, fill: '#D4A373' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: '1px solid #EFE9E0', fontSize: 11 }}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="bloating"
                      name="腹脹 (0-5)"
                      fill="#E8B4B8"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={18}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="weightKg"
                      name="體重 (kg)"
                      stroke="#5C4D42"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#8FA893' }}
                      connectNulls
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-[#7D7066] text-center py-6 bg-[#FAF7F2] rounded-2xl">
                資料不足（需至少 2 天體重或症狀紀錄，才會繪製走勢對照圖）。
              </p>
            )}

            <p className="text-[11px] text-[#5C6E5F] bg-[#E9F0EA]/60 rounded-2xl p-2.5">
              {correlation.spikeDaysWithSymptomLog > 0
                ? `體重單日上升 ≥ 0.3 kg 且有症狀紀錄共 ${correlation.spikeDaysWithSymptomLog} 次，其中 ${correlation.spikeDaysWithHighBloating} 次同時伴隨明顯腹脹或水腫（≥ 3 分）。`
                : '尚無足夠的體重波動與症狀同步紀錄；短期體重上升不可直接判斷為脂肪增加。'}
            </p>
          </div>

          {/* Pre / During / Post Period Comparison */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-2.5">
            <h3 className="text-sm font-semibold text-[#3D352E]">經前 / 經期 / 經後數據對照</h3>
            <div className="grid grid-cols-2 gap-2">
              {correlation.phaseComparison.map((p) => (
                <div key={p.key} className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1">
                  <p className="text-[11px] font-semibold text-[#3D352E]">{p.label}</p>
                  <p className="text-xs text-[#5C4D42]">
                    平均體重：{p.avgWeight != null ? `${p.avgWeight} kg` : '資料不足'}
                  </p>
                  <p className="text-[11px] text-[#7D7066]">
                    腹脹：{p.avgBloating != null ? `${p.avgBloating}/5` : '資料不足'} · 水腫：
                    {p.avgWaterRetention != null ? `${p.avgWaterRetention}/5` : '資料不足'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Observational Lifestyle & Symptom Association */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-2.5">
            <h3 className="text-sm font-semibold text-[#3D352E]">生活因子與水腫／腹脹關聯觀察</h3>
            <div className="space-y-2">
              {correlation.lifestyleAssociations.map((item) => (
                <div
                  key={item.label}
                  className="bg-[#FAF7F2] rounded-2xl p-3 flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#3D352E]">{item.label}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                        item.status === '觀察到數值差異（非因果）'
                          ? 'bg-[#FDF4EB] text-[#B57B45]'
                          : 'bg-white text-[#7D7066]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#7D7066]">{item.detail}</p>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-[#7D7066] bg-[#FAF7F2] rounded-xl p-2.5 leading-relaxed">
              * 說明：以上僅呈現你個人紀錄中的統計關聯，<strong>不代表單一因素必然造成水腫，亦不構成任何醫學診斷</strong>。短期體重波動常受水分、鹽分、睡眠與生理週期影響。
            </p>
          </div>
        </div>
      )}

      <CycleModal
        open={cycleModalOpen}
        onClose={() => setCycleModalOpen(false)}
        editingCycle={editingCycle}
        selectedDate={selectedDate}
        onSave={saveCycleRecord}
      />

      <BowelMovementModal
        open={bowelModalOpen}
        onClose={() => setBowelModalOpen(false)}
        editingRecord={editingBowel}
        selectedDate={selectedDate}
        onSave={saveBowelMovement}
      />
    </div>
  );
}

// ============================================================================
// 11. TRENDS TAB (Phase 5 — Weight, Body Fat & Long-term Progress Analytics)
// ============================================================================
function TrendsTab() {
  const { selectedDate, profile, weightRecords, saveWeight, removeWeight } = useDashboard();
  const [subTab, setSubTab] = useState('overview'); // 'overview' | 'insights' | 'log'
  const [trendRange, setTrendRange] = useState('30d'); // '7d' | '30d' | '90d' | 'all'

  // Add Weight Form state (preserves Phase 1 workflow)
  const [formDate, setFormDate] = useState(selectedDate);
  const [weightKg, setWeightKg] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [hipCm, setHipCm] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setFormDate(selectedDate);
  }, [selectedDate]);

  const analytics = useMemo(
    () => computeLongTermProgressAnalytics({ weightRecords, profile, range: trendRange }),
    [weightRecords, profile, trendRange]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!isValidCalendarDate(formDate)) {
      setFormError('請選擇有效的日期。');
      return;
    }
    const torontoToday = getTorontoDateStr();
    if (formDate > torontoToday) {
      setFormError(
        `體重紀錄日期不可晚於今日 (${torontoToday})；僅能記錄截至今日的實際量測數據。`
      );
      return;
    }
    try {
      const validated = validateWeightMeasurementFields({
        weightKg,
        bodyFatPct,
        waistCm,
        hipCm,
      });
      await saveWeight({
        date: formDate,
        ...validated,
        notes,
      });
      setWeightKg('');
      setBodyFatPct('');
      setWaistCm('');
      setHipCm('');
      setNotes('');
    } catch (err) {
      setFormError(err?.message || '儲存紀錄失敗，請確認輸入格式。');
    }
  };

  const { targetProgress, bodyFat, waist, hip, insights } = analytics;
  const formatDelta = (val, unit) => {
    if (val === null || val === undefined) return '資料不足';
    const sign = val > 0 ? '+' : '';
    return `${sign}${val} ${unit}`;
  };

  return (
    <div className="space-y-4">
      {/* Top KPI Summary Row (Always Visible) */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white rounded-2xl p-3 border border-[#EFE9E0] text-center">
          <p className="text-[11px] text-[#7D7066]">最新體重</p>
          <p className="text-base font-bold text-[#3D352E] mt-0.5">
            {analytics.latestRec != null ? `${analytics.latestRec.weightKg.toFixed(1)} kg` : '尚未記錄'}
          </p>
          <p className="text-[10px] text-[#7D7066] mt-0.5">
            {analytics.weightDeltaFromPrev != null
              ? `較前次 ${formatDelta(analytics.weightDeltaFromPrev, 'kg')}`
              : analytics.latestDate || '—'}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-[#EFE9E0] text-center">
          <p className="text-[11px] text-[#7D7066]">7日移動平均</p>
          <p className="text-base font-bold text-[#8FA893] mt-0.5">
            {analytics.latestMovingAvg7d != null ? `${analytics.latestMovingAvg7d.toFixed(2)} kg` : '--'}
          </p>
          <p className="text-[10px] text-[#7D7066] mt-0.5">
            {analytics.latestMovingAvg7dSamples > 0
              ? `近7日 ${analytics.latestMovingAvg7dSamples} 筆樣本`
              : '計算值'}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-3 border border-[#EFE9E0] text-center">
          <p className="text-[11px] text-[#7D7066]">距 {profile?.targetWeightKg ?? '--'}kg 目標</p>
          <p className="text-base font-bold text-[#5C4D42] mt-0.5">
            {targetProgress.remainingToTargetKg != null
              ? `${targetProgress.remainingToTargetKg > 0 ? '+' : ''}${targetProgress.remainingToTargetKg.toFixed(1)} kg`
              : '--'}
          </p>
          <p className="text-[10px] text-[#7D7066] mt-0.5">共 {analytics.totalRecords} 筆紀錄</p>
        </div>
      </div>

      {/* Sub-tab Switcher (Mobile-First Clean Navigation) */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-[#EFE9E0]">
        {[
          { id: 'overview', label: '趨勢圖表' },
          { id: 'insights', label: '長期洞察' },
          { id: 'log', label: '新增與歷史' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`py-2 rounded-xl text-xs font-medium transition ${
              subTab === t.id
                ? 'bg-[#5C4D42] text-[#FAF7F2] shadow-xs'
                : 'text-[#7D7066] hover:bg-[#FAF7F2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: WEIGHT, BODY FAT, MEASUREMENTS & PROGRESS VS TARGET */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {/* D. Progress vs Target Card */}
          <div className="bg-[#5C4D42] text-[#FAF7F2] rounded-3xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">目標進度對照</h2>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/15 text-[#FAF7F2]">
                {targetProgress.progressStatus}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-white/10 rounded-2xl p-3">
              <div>
                <p className="text-[10px] text-[#FAF7F2]/75">目前紀錄體重 / 目標</p>
                <p className="font-semibold mt-0.5">
                  {targetProgress.currentWeightKg != null
                    ? `${targetProgress.currentWeightKg.toFixed(1)} kg`
                    : '尚未記錄'}{' '}
                  / {targetProgress.targetWeightKg ?? '--'} kg
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#FAF7F2]/75">維持體重區間</p>
                <p className="font-semibold mt-0.5">
                  {targetProgress.maintenanceMinKg != null && targetProgress.maintenanceMaxKg != null
                    ? `${targetProgress.maintenanceMinKg}–${targetProgress.maintenanceMaxKg} kg`
                    : '尚未設定'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#FAF7F2]/75">距離目標差距</p>
                <p className="font-semibold mt-0.5">
                  {targetProgress.remainingToTargetKg != null
                    ? `${targetProgress.remainingToTargetKg > 0 ? '+' : ''}${targetProgress.remainingToTargetKg.toFixed(1)} kg`
                    : '資料不足'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#FAF7F2]/75">參考目標日期</p>
                <p className="font-semibold mt-0.5">{targetProgress.targetDate || '未設定'}</p>
              </div>
            </div>

            {targetProgress.progressPct !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#FAF7F2]/80">
                  <span>參考起始 {targetProgress.referenceWeightKg} kg</span>
                  <span>階段進度 {targetProgress.progressPct}%</span>
                  <span>目標 {targetProgress.targetWeightKg} kg</span>
                </div>
                <ProgressBar value={targetProgress.progressPct} max={100} colorClass="bg-[#8FA893]" />
              </div>
            )}

            <p className="text-[10px] text-[#FAF7F2]/75 leading-relaxed">
              * 目標日期僅作長期節奏參考，不保證於特定日期達成；請以健康、穩定食慾與長期可持續為優先。
            </p>
          </div>

          {/* A. Weight Trend Line Chart (Actual vs 7-Day Calendar Moving Average) */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#3D352E]">體重走勢圖</h3>
                <p className="text-[10px] text-[#7D7066]">
                  區間內有效樣本：{analytics.weightRangedSampleCount} 筆（不補造缺漏日期）
                </p>
              </div>
              <div className="flex bg-[#FAF7F2] p-0.5 rounded-xl border border-[#EFE9E0]">
                {[
                  { id: '7d', label: '7日' },
                  { id: '30d', label: '30日' },
                  { id: '90d', label: '90日' },
                  { id: 'all', label: '全部' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setTrendRange(r.id)}
                    className={`px-2 py-1 text-[10px] rounded-lg font-medium transition ${
                      trendRange === r.id
                        ? 'bg-white text-[#3D352E] shadow-xs'
                        : 'text-[#7D7066]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {analytics.weightChartData.length >= 2 ? (
              <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={analytics.weightChartData}
                    margin={{ top: 10, right: 8, left: -22, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3ECE4" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fill: '#7D7066' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={['dataMin - 0.5', 'dataMax + 0.5']}
                      tick={{ fontSize: 10, fill: '#9A8E84' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: '1px solid #EFE9E0', fontSize: 11 }}
                      formatter={(val, name) => [`${val} kg`, name]}
                      labelFormatter={(label, payload) => payload?.[0]?.payload?.date || label}
                    />
                    {targetProgress.targetWeightKg != null && (
                      <ReferenceLine
                        y={targetProgress.targetWeightKg}
                        stroke="#E8B4B8"
                        strokeDasharray="4 4"
                        label={{
                          value: `目標 ${targetProgress.targetWeightKg}kg`,
                          position: 'insideTopRight',
                          fontSize: 10,
                          fill: '#C48B90',
                        }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="actualWeightKg"
                      name="實際紀錄體重"
                      stroke="#5C4D42"
                      strokeWidth={2}
                      dot={{ r: 3.5, fill: '#5C4D42' }}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="movingAvg7d"
                      name="7日移動平均（計算值）"
                      stroke="#8FA893"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="bg-[#FAF7F2] rounded-2xl p-5 text-center space-y-1">
                <p className="text-xs font-medium text-[#3D352E]">
                  {analytics.weightChartData.length === 1
                    ? `此區間僅有 1 筆實際體重紀錄（${analytics.weightChartData[0].date}：${analytics.weightChartData[0].actualWeightKg} kg）`
                    : '尚未有體重紀錄'}
                </p>
                <p className="text-[11px] text-[#7D7066]">
                  需至少 2 筆不同日期的實際體重紀錄，才會繪製走勢折線圖與 7 日移動平均線。
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#7D7066] pt-1">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#5C4D42] inline-block" /> 實際紀錄體重
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#8FA893] inline-block" />{' '}
                7日移動平均（計算值）
              </span>
            </div>
          </div>

        </div>
      )}

      {/* SUB-TAB 2: LONG-TERM TREND INSIGHTS & DATA QUALITY */}
      {subTab === 'insights' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#3D352E]">長期趨勢描述性摘要</h2>
              <span className="text-[10px] text-[#7D7066]">
                最後記錄：{insights.lastRecordedDate || '尚未記錄'}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1">
                <p className="font-semibold text-[#3D352E]">整體體重趨勢</p>
                <p className="text-[11px] text-[#5C4D42] leading-relaxed">{insights.overallWeightText}</p>
              </div>
              <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1">
                <p className="font-semibold text-[#3D352E]">近期體重波動（近 7 日）</p>
                <p className="text-[11px] text-[#5C4D42] leading-relaxed">
                  {insights.recentFluctuationText}
                </p>
              </div>
              <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1">
                <p className="font-semibold text-[#3D352E]">體脂率趨勢</p>
                <p className="text-[11px] text-[#5C4D42] leading-relaxed">{insights.bodyFatText}</p>
              </div>
              <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1">
                <p className="font-semibold text-[#3D352E]">腰圍變化趨勢</p>
                <p className="text-[11px] text-[#5C4D42] leading-relaxed">{insights.waistText}</p>
              </div>
            </div>

            <p className="text-[10px] text-[#7D7066] bg-[#E9F0EA]/60 rounded-2xl p-2.5 leading-relaxed">
              * 說明：以上僅為你個人紀錄的客觀描述，不作因果推論或醫學診斷；短期體重升降不代表脂肪增加或減少。
            </p>
          </div>

          {/* Data Quality & Sample Counts Summary */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-2.5">
            <h3 className="text-sm font-semibold text-[#3D352E]">資料品質與有效樣本數</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                <p className="text-[10px] text-[#7D7066]">體重紀錄總數</p>
                <p className="font-semibold text-[#3D352E] mt-0.5">{analytics.totalRecords} 筆</p>
              </div>
              <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                <p className="text-[10px] text-[#7D7066]">有效體脂紀錄</p>
                <p className="font-semibold text-[#3D352E] mt-0.5">{bodyFat.sampleCount} 筆</p>
              </div>
              <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                <p className="text-[10px] text-[#7D7066]">有效腰圍紀錄</p>
                <p className="font-semibold text-[#3D352E] mt-0.5">{waist.sampleCount} 筆</p>
              </div>
              <div className="bg-[#FAF7F2] rounded-2xl p-2.5">
                <p className="text-[10px] text-[#7D7066]">有效臀圍紀錄</p>
                <p className="font-semibold text-[#3D352E] mt-0.5">{hip.sampleCount} 筆</p>
              </div>
            </div>
            <p className="text-[10px] text-[#7D7066]">
              所有缺漏欄位均保留為空值（null），不會轉換為 0 或自動補造缺失日期。
            </p>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ADD WEIGHT FORM & SAVED HISTORY LIST (Phase 1 Workflow Preserved) */}
      {subTab === 'log' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs">
            <h2 className="text-sm font-semibold text-[#3D352E] mb-3 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#8FA893]" /> 新增體重與體態紀錄（與首頁同步）
            </h2>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#7D7066] mb-1">日期</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs text-[#3D352E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#7D7066] mb-1">體重 (kg) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    placeholder="49.5"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs text-[#3D352E]"
                  />
                </div>
              </div>



              <input
                type="text"
                placeholder="備註（例如：昨晚外食較鹹、睡眠良好）"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs text-[#3D352E]"
              />

              {formError && (
                <p className="text-xs text-red-600 bg-red-50 rounded-xl p-2.5">{formError}</p>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-2xl bg-[#8FA893] text-white text-xs font-semibold active:scale-[0.99] transition"
              >
                儲存紀錄至 IndexedDB
              </button>
            </form>
          </div>

          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#3D352E]">
                歷史紀錄（共 {weightRecords.length} 筆）
              </h3>
              <span className="text-[11px] text-[#7D7066]">依日期由新至舊</span>
            </div>

            {weightRecords.length === 0 ? (
              <p className="text-xs text-[#7D7066] text-center py-6 bg-[#FAF7F2] rounded-2xl">
                尚未有體重紀錄。你可以於上方或首頁新增第一筆紀錄。
              </p>
            ) : (
              <div className="space-y-2">
                {weightRecords.map((rec) => (
                  <div
                    key={rec.date}
                    className="flex items-center justify-between bg-[#FAF7F2] rounded-2xl px-3.5 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#3D352E]">{rec.date}</span>
                        <span className="text-sm font-bold text-[#5C4D42]">
                          {rec.weightKg.toFixed(1)} kg
                        </span>
                      </div>
                      <div className="text-[11px] text-[#7D7066] mt-0.5 flex flex-wrap gap-2">
                        {rec.bodyFatPct != null && <span>體脂 {rec.bodyFatPct}%</span>}
                        {rec.waistCm != null && <span>腰圍 {rec.waistCm}cm</span>}
                        {rec.hipCm != null && <span>臀圍 {rec.hipCm}cm</span>}
                        {rec.notes && <span>· {rec.notes}</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => removeWeight(rec.date)}
                      className="p-1.5 rounded-xl text-[#7D7066] hover:text-red-500 hover:bg-white transition"
                      aria-label="刪除紀錄"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 11B. WEEKLY REVIEW TAB (Phase 6 — Weekly Lifestyle Review & Coaching)
// ============================================================================
function WeeklyReviewTab() {
  const {
    todayStr,
    dailySummariesMap,
    allFoodItems,
    allActivityRecords,
    weightRecords,
    cycleRecords,
    dailySymptomsMap,
    weeklyReviewsMap,
    saveWeeklyReview,
    removeWeeklyReview,
  } = useDashboard();

  const currentWeekMonday = useMemo(() => getMondayOfWeek(todayStr), [todayStr]);
  const [selectedWeekStart, setSelectedWeekStart] = useState(() => getMondayOfWeek(todayStr));
  const [subTab, setSubTab] = useState('review'); // 'review' | 'plan' | 'history'
  const [previewSnapshot, setPreviewSnapshot] = useState(null);
  const [saving, setSaving] = useState(false);

  // Weekly Check-in draft (6 independent optional 1–5 ratings + notes)
  const [checkInDraft, setCheckInDraft] = useState({
    hunger: null,
    fullness: null,
    cravings: null,
    sleep: null,
    mood: null,
    energy: null,
    notes: '',
  });

  // Action Plan draft (up to 3 goals)
  const [cycleConfirmedDraft, setCycleConfirmedDraft] = useState(false);
  const [actionPlanDraft, setActionPlanDraft] = useState([]);
  const [customGoalTitle, setCustomGoalTitle] = useState('');
  const [customGoalCategory, setCustomGoalCategory] = useState(ACTION_GOAL_CATEGORIES[0]);
  const [customGoalNotes, setCustomGoalNotes] = useState('');
  const [planError, setPlanError] = useState('');

  const savedReview = weeklyReviewsMap[selectedWeekStart] || null;
  const prevWeekStart = shiftDateStr(selectedWeekStart, -7);
  const prevWeekReview = weeklyReviewsMap[prevWeekStart] || null;
  const selectedWeekEnd = getSundayOfWeek(selectedWeekStart);

  // Live data coverage for the selected week
  const liveSnapshot = useMemo(
    () =>
      computeWeeklyReviewSnapshot({
        weekStartDate: selectedWeekStart,
        todayStr,
        dailySummariesMap,
        allFoodItems,
        allActivityRecords,
        weightRecords,
        cycleRecords,
        dailySymptomsMap,
        cycleTrackingConfirmedComplete: cycleConfirmedDraft,
      }),
    [
      selectedWeekStart,
      todayStr,
      dailySummariesMap,
      allFoodItems,
      allActivityRecords,
      weightRecords,
      cycleRecords,
      dailySymptomsMap,
      cycleConfirmedDraft,
    ]
  );

  // Sync drafts when switching selectedWeekStart or when savedReview updates
  useEffect(() => {
    setPreviewSnapshot(null);
    setPlanError('');
    if (savedReview?.checkIn) {
      setCheckInDraft({
        hunger: savedReview.checkIn.hunger ?? null,
        fullness: savedReview.checkIn.fullness ?? null,
        cravings: savedReview.checkIn.cravings ?? null,
        sleep: savedReview.checkIn.sleep ?? null,
        mood: savedReview.checkIn.mood ?? null,
        energy: savedReview.checkIn.energy ?? null,
        notes: savedReview.checkIn.notes || '',
      });
    } else {
      setCheckInDraft({
        hunger: null,
        fullness: null,
        cravings: null,
        sleep: null,
        mood: null,
        energy: null,
        notes: '',
      });
    }
    setCycleConfirmedDraft(savedReview?.cycleTrackingConfirmedComplete === true);
    setActionPlanDraft(Array.isArray(savedReview?.actionPlan) ? savedReview.actionPlan : []);
  }, [selectedWeekStart, savedReview]);

  const savedReviewsList = useMemo<WeeklyReview[]>(
    () =>
      Object.values(weeklyReviewsMap).sort((a, b) =>
        b.weekStartDate.localeCompare(a.weekStartDate)
      ),
    [weeklyReviewsMap]
  );

  const displayedSnapshot = previewSnapshot || savedReview?.snapshot || null;
  const isSavedSnapshotStale = useMemo(() => {
    if (!savedReview?.snapshot || previewSnapshot) return false;
    return (
      computeWeeklySnapshotSignature(savedReview.snapshot) !==
      computeWeeklySnapshotSignature(liveSnapshot)
    );
  }, [savedReview, previewSnapshot, liveSnapshot]);

  const lifestyleInsightsResult = useMemo(
    () =>
      computeWeeklyLifestyleInsights({
        snapshot: displayedSnapshot,
        checkIn: savedReview?.checkIn || checkInDraft,
        prevWeekReview,
      }),
    [displayedSnapshot, savedReview, checkInDraft, prevWeekReview]
  );

  const handleGeneratePreview = () => {
    setPreviewSnapshot(liveSnapshot);
  };

  const handleSaveFullReview = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const snapshotToSave = previewSnapshot || savedReview?.snapshot || liveSnapshot;
      await saveWeeklyReview(
        {
          ...(savedReview || {}),
          weekStartDate: selectedWeekStart,
          cycleTrackingConfirmedComplete: cycleConfirmedDraft,
          checkIn: checkInDraft,
          actionPlan: actionPlanDraft,
          snapshot: snapshotToSave,
          generatedAt: new Date().toISOString(),
        },
        `已儲存 ${selectedWeekStart} 週報與檢視紀錄`
      );
      setPreviewSnapshot(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCheckInOnly = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveWeeklyReview(
        {
          ...(savedReview || {}),
          weekStartDate: selectedWeekStart,
          cycleTrackingConfirmedComplete: cycleConfirmedDraft,
          checkIn: checkInDraft,
          actionPlan: actionPlanDraft,
          snapshot: savedReview?.snapshot || null,
        },
        `已更新 ${selectedWeekStart} 每週檢視與行動計畫`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCheckIn = async () => {
    if (!savedReview) {
      setCheckInDraft({
        hunger: null,
        fullness: null,
        cravings: null,
        sleep: null,
        mood: null,
        energy: null,
        notes: '',
      });
      return;
    }
    await saveWeeklyReview(
      {
        ...savedReview,
        checkIn: null,
      },
      `已清除 ${selectedWeekStart} 每週檢視評分`
    );
  };

  const addGoal = (goalObj) => {
    setPlanError('');
    if (actionPlanDraft.length >= 3) {
      setPlanError('每週行動計畫最多設定 3 個目標，請先移除一個再新增。');
      return;
    }
    setActionPlanDraft((prev) => [
      ...prev,
      {
        id: generateId('goal'),
        title: goalObj.title,
        category: goalObj.category || '生活習慣',
        status: 'Pending',
        notes: goalObj.notes || '',
        isCustom: Boolean(goalObj.isCustom),
      },
    ]);
  };

  const handleAddCustomGoal = (e) => {
    e.preventDefault();
    if (!customGoalTitle.trim()) {
      setPlanError('請輸入目標內容。');
      return;
    }
    addGoal({
      title: customGoalTitle.trim(),
      category: customGoalCategory,
      notes: customGoalNotes.trim(),
      isCustom: true,
    });
    setCustomGoalTitle('');
    setCustomGoalNotes('');
  };

  const updateGoalStatus = (goalId, status) => {
    setActionPlanDraft((prev) => prev.map((g) => (g.id === goalId ? { ...g, status } : g)));
  };

  const removeGoal = (goalId) => {
    setActionPlanDraft((prev) => prev.filter((g) => g.id !== goalId));
    setPlanError('');
  };

  const fmt = (val, unit = '') => (val != null ? `${val}${unit}` : '尚未記錄');

  return (
    <div className="space-y-4">
      {/* Header Card: Week Selector (Mon–Sun, America/Toronto) */}
      <div className="bg-[#5C4D42] text-[#FAF7F2] rounded-3xl p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedWeekStart(shiftDateStr(selectedWeekStart, -7))}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="上一週"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-1">
              <p className="text-xs font-semibold">
                {selectedWeekStart} ～ {selectedWeekEnd}
              </p>
              <p className="text-[10px] text-[#FAF7F2]/75">
                週一至週日（America/Toronto）
                {liveSnapshot.isOngoingWeek ? ' · 進行中' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedWeekStart(shiftDateStr(selectedWeekStart, 7))}
              disabled={selectedWeekStart >= currentWeekMonday}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-35"
              aria-label="下一週"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          {selectedWeekStart !== currentWeekMonday && (
            <button
              type="button"
              onClick={() => setSelectedWeekStart(currentWeekMonday)}
              className="text-[10px] px-2.5 py-1 rounded-full bg-[#E8B4B8]/25 text-[#FBF0F1]"
            >
              回本週
            </button>
          )}
        </div>

        {/* Data Coverage Mini Row */}
        <div className="grid grid-cols-5 gap-1.5 bg-white/10 rounded-2xl p-2.5 text-center text-[10px]">
          <div>
            <p className="opacity-75">飲食</p>
            <p className="font-semibold mt-0.5">
              {liveSnapshot.coverage.foodDays}/{liveSnapshot.elapsedDaysCount}天
            </p>
          </div>
          <div>
            <p className="opacity-75">飲水</p>
            <p className="font-semibold mt-0.5">
              {liveSnapshot.coverage.waterDays}/{liveSnapshot.elapsedDaysCount}天
            </p>
          </div>
          <div>
            <p className="opacity-75">活動</p>
            <p className="font-semibold mt-0.5">
              {liveSnapshot.coverage.activityDays}/{liveSnapshot.elapsedDaysCount}天
            </p>
          </div>
          <div>
            <p className="opacity-75">體重</p>
            <p className="font-semibold mt-0.5">{liveSnapshot.coverage.weightDays}筆</p>
          </div>
          <div>
            <p className="opacity-75">症狀</p>
            <p className="font-semibold mt-0.5">{liveSnapshot.coverage.symptomDays}天</p>
          </div>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-[#EFE9E0]">
        {[
          { id: 'review', label: '本週摘要' },
          { id: 'plan', label: '檢視與計畫' },
          { id: 'history', label: `歷史週報 (${savedReviewsList.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`py-2 rounded-xl text-xs font-medium transition ${
              subTab === t.id
                ? 'bg-[#5C4D42] text-[#FAF7F2] shadow-xs'
                : 'text-[#7D7066] hover:bg-[#FAF7F2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: WEEKLY SUMMARY PREVIEW & MANUAL SAVE */}
      {subTab === 'review' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#3D352E]">手動產生與儲存週報</h2>
                <p className="text-[10px] text-[#7D7066]">
                  {savedReview?.snapshot
                    ? `已儲存快照（更新於 ${new Date(savedReview.updatedAt).toLocaleString('zh-TW', { timeZone: APP_TIMEZONE })}）`
                    : '尚未儲存本週報告快照；點擊下方產生預覽後手動儲存'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleGeneratePreview}
                className="px-3 py-1.5 rounded-xl bg-[#E9F0EA] text-[#4A5D4E] text-xs font-semibold active:scale-95 transition"
              >
                {displayedSnapshot ? '重新產生預覽' : '產生週報預覽'}
              </button>
            </div>

            {isSavedSnapshotStale && (
              <div className="bg-[#FDF4EB] border border-[#E3A869]/60 rounded-2xl p-2.5 text-[11px] text-[#7A522B] leading-relaxed">
                <strong>提醒：本週原始資料已有變動</strong>
                <br />
                已儲存的週報快照可能已過時。為保護歷史紀錄，系統不會自動覆蓋原快照；若需更新，請點擊右上角「重新產生預覽」並手動儲存。
              </div>
            )}

            {previewSnapshot && (
              <div className="bg-[#FDF4EB] border border-[#E3A869]/50 rounded-2xl p-2.5 text-[11px] text-[#7A522B]">
                目前顯示為<strong>尚未儲存的即時預覽</strong>（統計至 {previewSnapshot.effectiveEndDate}）。確認後請點擊下方「儲存本週報告」。
              </div>
            )}

            {!displayedSnapshot ? (
              <p className="text-xs text-[#7D7066] text-center py-6 bg-[#FAF7F2] rounded-2xl">
                點擊右上角「產生週報預覽」，系統將只讀取本週實際紀錄（絕不以 0 填補缺漏）。
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {/* Nutrition */}
                <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1.5">
                  <p className="font-semibold text-[#3D352E]">
                    飲食與飲水（飲食 {displayedSnapshot.coverage.foodDays} 天 · 飲水{' '}
                    {displayedSnapshot.coverage.waterDays} 天）
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#5C4D42]">
                    <span>平均熱量：{fmt(displayedSnapshot.nutrition.avgCaloriesIn, ' kcal')}</span>
                    <span>平均蛋白：{fmt(displayedSnapshot.nutrition.avgProteinG, ' g')}</span>
                    <span>平均碳水：{fmt(displayedSnapshot.nutrition.avgCarbsG, ' g')}</span>
                    <span>平均脂肪：{fmt(displayedSnapshot.nutrition.avgFatG, ' g')}</span>
                    <span>平均鈉：{fmt(displayedSnapshot.nutrition.avgSodiumMg, ' mg')}</span>
                    <span>平均飲水：{fmt(displayedSnapshot.nutrition.avgWaterMl, ' ml')}</span>
                  </div>
                </div>

                {/* Activity */}
                <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1.5">
                  <p className="font-semibold text-[#3D352E]">
                    運動與活動（記錄 {displayedSnapshot.coverage.activityDays} 天）
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#5C4D42]">
                    <span>手動運動：{displayedSnapshot.activity.workoutCount} 次</span>
                    <span>運動總時長：{fmt(displayedSnapshot.activity.totalWorkoutMinutes, ' 分鐘')}</span>
                    <span>平均步數：{fmt(displayedSnapshot.activity.avgSteps)}</span>
                    <span>平均消耗：{fmt(displayedSnapshot.activity.avgBurnedKcal, ' kcal')}</span>
                  </div>
                </div>

                {/* Body */}
                <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1.5">
                  <p className="font-semibold text-[#3D352E]">
                    體重與體態（體重 {displayedSnapshot.body.weightSamples} 筆）
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#5C4D42]">
                    <span>週平均體重：{fmt(displayedSnapshot.body.avgWeightKg, ' kg')}</span>
                    <span>
                      本週變化：
                      {displayedSnapshot.body.weightChangeKg != null
                        ? `${displayedSnapshot.body.weightChangeKg > 0 ? '+' : ''}${displayedSnapshot.body.weightChangeKg} kg`
                        : '資料不足（需 ≥ 2 筆）'}
                    </span>
                    <span>平均體脂：{fmt(displayedSnapshot.body.avgBodyFatPct, '%')}</span>
                    <span>
                      腰／臀圍：{fmt(displayedSnapshot.body.avgWaistCm, 'cm')} ／{' '}
                      {fmt(displayedSnapshot.body.avgHipCm, 'cm')}
                    </span>
                  </div>
                </div>

                {/* Cycle & Bloating */}
                <div className="bg-[#FAF7F2] rounded-2xl p-3 space-y-1.5">
                  <p className="font-semibold text-[#3D352E]">
                    生理週期與水腫（症狀紀錄 {displayedSnapshot.coverage.symptomDays} 天）
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#5C4D42]">
                    <span>
                      實際經期天數：
                      {(() => {
                        const cb = displayedSnapshot.cycleAndBloating || {};
                        if (cb.cycleStatus === 'recorded_period' || (cb.periodDaysCount != null && cb.periodDaysCount > 0)) {
                          return `${cb.periodDaysCount} 天`;
                        }
                        if (cb.cycleStatus === 'confirmed_no_period') {
                          return '0 天（已確認無經期）';
                        }
                        if (cb.cycleStatus === 'completeness_unknown') {
                          return '未確認完整度';
                        }
                        return cb.periodDaysCount != null ? `${cb.periodDaysCount} 天` : '尚未記錄';
                      })()}
                    </span>
                    <span>平均睡眠：{fmt(displayedSnapshot.cycleAndBloating.avgSleepHours, ' 小時')}</span>
                    <span>平均腹脹：{fmt(displayedSnapshot.cycleAndBloating.avgBloating, '/5')}</span>
                    <span>平均水腫：{fmt(displayedSnapshot.cycleAndBloating.avgWaterRetention, '/5')}</span>
                  </div>
                  {(liveSnapshot.cycleAndBloating.cycleStatus === 'completeness_unknown' ||
                    liveSnapshot.cycleAndBloating.cycleStatus === 'confirmed_no_period' ||
                    liveSnapshot.cycleAndBloating.cycleStatus === 'no_cycle_records') && (
                    <label className="mt-1.5 flex items-center gap-2 text-[10px] text-[#5C4D42] pt-1.5 border-t border-[#EFE9E0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cycleConfirmedDraft}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setCycleConfirmedDraft(checked);
                          const regeneratedPreview = computeWeeklyReviewSnapshot({
                            weekStartDate: selectedWeekStart,
                            todayStr,
                            dailySummariesMap,
                            allFoodItems,
                            allActivityRecords,
                            weightRecords,
                            cycleRecords,
                            dailySymptomsMap,
                            cycleTrackingConfirmedComplete: checked,
                          });
                          setPreviewSnapshot(regeneratedPreview);
                        }}
                        className="accent-[#8FA893]"
                      />
                      <span>手動確認：本週經期紀錄已完整且無經期（勾選後才記為 0 天）</span>
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveFullReview}
                  className="w-full py-2.5 rounded-2xl bg-[#8FA893] text-white text-xs font-semibold active:scale-[0.99] transition disabled:opacity-50"
                >
                  {saving ? '儲存中...' : '儲存本週報告（更新同週紀錄不重複建立）'}
                </button>
              </div>
            )}
          </div>

          {/* Dedicated Lifestyle Insights Section (Deterministic Local Rules Only) */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3D352E]">本週生活觀察與建議</h3>
              <span className="text-[10px] text-[#7D7066]">
                僅依實際紀錄（{lifestyleInsightsResult.insights.length} 項）
              </span>
            </div>

            {lifestyleInsightsResult.insights.length === 0 ? (
              <p className="text-xs text-[#7D7066] bg-[#FAF7F2] rounded-2xl p-4 leading-relaxed">
                {lifestyleInsightsResult.insufficientReason}
              </p>
            ) : (
              <div className="space-y-2.5">
                {lifestyleInsightsResult.insights.map((ins) => (
                  <div
                    key={ins.id}
                    className="bg-[#FAF7F2] rounded-2xl p-3 border border-[#EFE9E0] space-y-1.5"
                  >
                    <p className="text-xs font-semibold text-[#3D352E]">{ins.title}</p>
                    <p className="text-[10px] text-[#5C6E5F] bg-white/80 rounded-lg px-2 py-1">
                      資料來源：{ins.evidence}
                    </p>
                    <p className="text-[11px] text-[#5C4D42] leading-relaxed">
                      <strong>觀察：</strong>
                      {ins.observation}
                    </p>
                    {ins.suggestion && (
                      <p className="text-[11px] text-[#4A5D4E] bg-[#E9F0EA]/60 rounded-xl px-2.5 py-1.5 leading-relaxed">
                        <strong>溫和建議（參考）：</strong>
                        {ins.suggestion}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] text-[#7D7066] leading-relaxed">
              * 說明：以上為本地規則依據你實際輸入的紀錄所做的客觀整理，不代表因果關係，亦不構成醫學診斷。
            </p>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: WEEKLY CHECK-IN (1-5) & NEXT WEEK ACTION PLAN (MAX 3 GOALS) */}
      {subTab === 'plan' && (
        <div className="space-y-4">
          {/* Weekly Check-in Card */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#3D352E]">每週生活狀態檢視（1–5 分）</h3>
                <p className="text-[10px] text-[#7D7066]">全部皆為選填，再點一次相同分數可取消</p>
              </div>
              {savedReview?.checkIn && (
                <button
                  type="button"
                  onClick={handleDeleteCheckIn}
                  className="text-[11px] text-[#7D7066] hover:text-red-500"
                >
                  清除檢視
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {WEEKLY_CHECKIN_FIELDS.map((f) => {
                const val = checkInDraft[f.key];
                return (
                  <div key={f.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#3D352E]">
                        {f.label} <span className="text-[10px] text-[#7D7066]">{f.en}</span>
                      </span>
                      <span className="text-[10px] text-[#7D7066]">{val != null ? `${val} / 5` : '未填'}</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() =>
                            setCheckInDraft((prev) => ({
                              ...prev,
                              [f.key]: prev[f.key] === score ? null : score,
                            }))
                          }
                          className={`py-1.5 rounded-xl text-xs font-medium transition ${
                            val === score
                              ? 'bg-[#8FA893] text-white'
                              : 'bg-[#FAF7F2] text-[#7D7066] border border-[#EFE9E0]'
                          }`}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <textarea
              rows={2}
              placeholder="本週心得與備註（選填）"
              value={checkInDraft.notes}
              onChange={(e) => setCheckInDraft((prev) => ({ ...prev, notes: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
            />
          </div>

          {/* Previous Week Goals Review (Read-only reference; never auto-carries over) */}
          {prevWeekReview?.actionPlan?.length > 0 && (
            <div className="bg-[#F3ECE4]/70 rounded-3xl p-4 border border-[#EFE9E0] space-y-2">
              <p className="text-xs font-semibold text-[#3D352E]">
                上週目標回顧（{prevWeekStart} · 不自動繼承，由你自行決定）
              </p>
              <div className="space-y-1.5">
                {prevWeekReview.actionPlan.map((g) => (
                  <div
                    key={g.id}
                    className="bg-white rounded-xl px-3 py-2 flex items-center justify-between text-[11px]"
                  >
                    <span className="text-[#3D352E]">{g.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FAF7F2] text-[#7D7066]">
                      {g.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Next Week Action Plan (Up to 3 Goals) */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3D352E]">
                下週行動計畫（{actionPlanDraft.length} / 3）
              </h3>
              <span className="text-[10px] text-[#7D7066]">最多 3 個聚焦目標</span>
            </div>

            {/* Suggested Goals Chips */}
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_WEEKLY_GOALS.map((sg) => (
                <button
                  key={sg.title}
                  type="button"
                  disabled={actionPlanDraft.length >= 3}
                  onClick={() => addGoal({ ...sg, isCustom: false })}
                  className="text-[10px] px-2.5 py-1 rounded-full bg-[#E9F0EA]/70 text-[#4A5D4E] disabled:opacity-40"
                >
                  + {sg.title}
                </button>
              ))}
            </div>

            {/* Custom Goal Form */}
            <form onSubmit={handleAddCustomGoal} className="space-y-2 pt-2 border-t border-[#EFE9E0]">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="自訂目標內容..."
                  value={customGoalTitle}
                  onChange={(e) => setCustomGoalTitle(e.target.value)}
                  className="col-span-2 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
                <select
                  value={customGoalCategory}
                  onChange={(e) => setCustomGoalCategory(e.target.value)}
                  className="px-2 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-[11px]"
                >
                  {ACTION_GOAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="備註（選填）"
                  value={customGoalNotes}
                  onChange={(e) => setCustomGoalNotes(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
                <button
                  type="submit"
                  disabled={actionPlanDraft.length >= 3}
                  className="px-3 py-2 rounded-xl bg-[#5C4D42] text-[#FAF7F2] text-xs font-medium disabled:opacity-40"
                >
                  新增
                </button>
              </div>
            </form>

            {planError && <p className="text-xs text-red-600">{planError}</p>}

            {/* Current Goals List */}
            {actionPlanDraft.length > 0 && (
              <div className="space-y-2">
                {actionPlanDraft.map((g) => (
                  <div
                    key={g.id}
                    className="bg-[#FAF7F2] rounded-2xl p-3 border border-[#EFE9E0] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#3D352E]">{g.title}</p>
                        <p className="text-[10px] text-[#7D7066]">
                          {g.category}
                          {g.notes ? ` · ${g.notes}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeGoal(g.id)}
                        className="p-1 text-[#7D7066] hover:text-red-500"
                        aria-label="移除目標"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {ACTION_GOAL_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateGoalStatus(g.id, st)}
                          className={`py-1 rounded-lg text-[10px] font-medium transition ${
                            g.status === st
                              ? 'bg-[#8FA893] text-white'
                              : 'bg-white text-[#7D7066] border border-[#EFE9E0]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveCheckInOnly}
              className="w-full py-2.5 rounded-2xl bg-[#8FA893] text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? '儲存中...' : '儲存本週檢視與行動計畫'}
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: SAVED WEEKLY REVIEW HISTORY */}
      {subTab === 'history' && (
        <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] shadow-xs space-y-3">
          <h3 className="text-sm font-semibold text-[#3D352E]">
            已儲存的歷史週報（共 {savedReviewsList.length} 週）
          </h3>
          {savedReviewsList.length === 0 ? (
            <p className="text-xs text-[#7D7066] text-center py-6 bg-[#FAF7F2] rounded-2xl">
              尚未儲存任何週報。請於「本週摘要」產生並儲存第一份週報。
            </p>
          ) : (
            <div className="space-y-2.5">
              {savedReviewsList.map((rev) => (
                <div
                  key={rev.weekStartDate}
                  className="bg-[#FAF7F2] rounded-2xl p-3.5 border border-[#EFE9E0] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#3D352E]">
                        {rev.weekStartDate} ～ {rev.weekEndDate}
                      </p>
                      <p className="text-[10px] text-[#7D7066] mt-0.5">
                        {rev.snapshot ? '含週報快照' : '僅檢視／計畫'} · 行動目標{' '}
                        {rev.actionPlan?.length || 0} 個
                      </p>
                      <p className="text-[10px] text-[#9A8E84]">
                        產生：{rev.generatedAt ? new Date(rev.generatedAt).toLocaleDateString('zh-TW', { timeZone: APP_TIMEZONE }) : '—'} · 更新：
                        {new Date(rev.updatedAt).toLocaleDateString('zh-TW', { timeZone: APP_TIMEZONE })}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedWeekStart(rev.weekStartDate);
                          setSubTab('review');
                        }}
                        className="px-2.5 py-1 rounded-xl bg-white border border-[#EFE9E0] text-[11px] text-[#5C4D42] font-medium"
                      >
                        開啟
                      </button>
                      <button
                        type="button"
                        onClick={() => removeWeeklyReview(rev.weekStartDate)}
                        className="p-1.5 rounded-xl text-[#7D7066] hover:text-red-500 hover:bg-white"
                        aria-label="刪除週報"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 12. SETTINGS & PERSONAL PROFILE DRAWER (Editable Profile + Backup/Restore)
// ============================================================================
function SettingsDrawer({ open, onClose }) {
  const {
    profile,
    updateProfile,
    exportBackup,
    importBackup,
    resetDatabase,
    weightRecords,
    dailySummariesMap,
    allFoodItems,
    allActivityRecords,
    cycleRecords,
    dailySymptomsMap,
    weeklyReviewsMap,
  } = useDashboard();

  const [draft, setDraft] = useState(null);
  const [favInput, setFavInput] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingRestoreFile, setPendingRestoreFile] = useState(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (open && profile) {
      setDraft({ ...profile });
      setFavInput((profile.favoriteFoods || []).join('、'));
      setConfirmReset(false);
      setPendingRestoreFile(null);
      setRestoringBackup(false);
    }
  }, [open, profile]);

  if (!open || !draft) return null;

  const handleRecalculate = () => {
    const calc = calculateNutritionTargets({
      age: draft.age,
      biologicalSex: draft.biologicalSex,
      heightCm: draft.heightCm,
      weightKg: draft.referenceWeightKg,
      activityMultiplier: draft.activityMultiplier || 1.44,
    });
    setDraft((prev) => ({ ...prev, ...calc }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const parsedFavs = favInput
      .split(/[、,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    await updateProfile({
      ...draft,
      favoriteFoods: parsedFavs,
      age: Number(draft.age),
      heightCm: Number(draft.heightCm),
      referenceWeightKg: Number(draft.referenceWeightKg),
      targetWeightKg: Number(draft.targetWeightKg),
      maintenanceMinKg: Number(draft.maintenanceMinKg),
      maintenanceMaxKg: Number(draft.maintenanceMaxKg),
      targetCalories: Number(draft.targetCalories),
      targetProteinG: Number(draft.targetProteinG),
      targetFatG: Number(draft.targetFatG),
      targetCarbsG: Number(draft.targetCarbsG),
      targetFiberG: Number(draft.targetFiberG),
      targetSodiumMg: Number(draft.targetSodiumMg),
      targetWaterMl: Number(draft.targetWaterMl),
      avgSteps: draft.avgSteps === '' || draft.avgSteps == null ? null : Number(draft.avgSteps),
      avgRestingEnergy:
        draft.avgRestingEnergy === '' || draft.avgRestingEnergy == null
          ? null
          : Number(draft.avgRestingEnergy),
      avgActiveEnergy:
        draft.avgActiveEnergy === '' || draft.avgActiveEnergy == null
          ? null
          : Number(draft.avgActiveEnergy),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#FAF7F2] overflow-y-auto">
      <div className="max-w-md mx-auto min-h-screen pb-10 px-4 pt-4">
        {/* Sticky Top Bar */}
        <div className="flex items-center justify-between mb-4 sticky top-0 bg-[#FAF7F2]/95 backdrop-blur-xs py-2 z-10">
          <h2 className="text-lg font-bold text-[#3D352E]">個人資料與系統設定</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white border border-[#EFE9E0] text-[#7D7066]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Basic Profile */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            <h3 className="text-sm font-semibold text-[#3D352E]">基本資料與目標</h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">年齡</label>
                <input
                  type="number"
                  value={draft.age}
                  onChange={(e) => setDraft({ ...draft, age: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">生理性別</label>
                <select
                  value={draft.biologicalSex}
                  onChange={(e) => setDraft({ ...draft, biologicalSex: e.target.value })}
                  className="w-full px-2 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                >
                  <option value="female">女性</option>
                  <option value="male">男性</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">身高 (cm)</label>
                <input
                  type="number"
                  value={draft.heightCm}
                  onChange={(e) => setDraft({ ...draft, heightCm: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">參考體重 (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={draft.referenceWeightKg}
                  onChange={(e) => setDraft({ ...draft, referenceWeightKg: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">目標體重 (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={draft.targetWeightKg}
                  onChange={(e) => setDraft({ ...draft, targetWeightKg: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">目標日期</label>
                <input
                  type="date"
                  value={draft.targetDate}
                  onChange={(e) => setDraft({ ...draft, targetDate: e.target.value })}
                  className="w-full px-2 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleRecalculate}
              className="w-full py-2 rounded-xl bg-[#E9F0EA] text-[#4A5D4E] text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <Calculator className="w-3.5 h-3.5" /> 依 Mifflin-St Jeor 重算 BMR / TDEE 與建議目標
            </button>
          </div>

          {/* Nutrition Targets */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3D352E]">每日營養目標（可手動微調）</h3>
              <span className="text-[11px] text-[#7D7066]">
                BMR {draft.bmrKcal} · TDEE {draft.tdeeKcal}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">目標熱量 (kcal)</label>
                <input
                  type="number"
                  value={draft.targetCalories}
                  onChange={(e) => setDraft({ ...draft, targetCalories: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">蛋白質 (g)</label>
                <input
                  type="number"
                  value={draft.targetProteinG}
                  onChange={(e) => setDraft({ ...draft, targetProteinG: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">脂肪 (g)</label>
                <input
                  type="number"
                  value={draft.targetFatG}
                  onChange={(e) => setDraft({ ...draft, targetFatG: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">碳水化合物 (g)</label>
                <input
                  type="number"
                  value={draft.targetCarbsG}
                  onChange={(e) => setDraft({ ...draft, targetCarbsG: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">膳食纖維 (g)</label>
                <input
                  type="number"
                  value={draft.targetFiberG}
                  onChange={(e) => setDraft({ ...draft, targetFiberG: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">飲水目標 (ml)</label>
                <input
                  type="number"
                  value={draft.targetWaterMl}
                  onChange={(e) => setDraft({ ...draft, targetWaterMl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">鈉參考上限 (mg)</label>
                <input
                  type="number"
                  value={draft.targetSodiumMg}
                  onChange={(e) => setDraft({ ...draft, targetSodiumMg: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>
          </div>

          {/* Favorite Foods for Next-Meal Engine */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-2">
            <h3 className="text-sm font-semibold text-[#3D352E]">我喜歡的食物（下一餐建議用）</h3>
            <p className="text-[11px] text-[#7D7066]">
              以「、」或逗號分隔，系統會在推薦下一餐時優先納入你喜歡的原型食物。
            </p>
            <textarea
              rows={2}
              value={favInput}
              onChange={(e) => setFavInput(e.target.value)}
              placeholder="例如：雞胸肉、鮭魚、希臘乳酪、水煮蛋、蝦仁、地瓜"
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
            />
          </div>

          {/* Optional Apple Watch Baseline */}
          <div className="bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
            <h3 className="text-sm font-semibold text-[#3D352E]">Apple Watch 基準（選填，不假設）</h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">平均步數</label>
                <input
                  type="number"
                  placeholder="待輸入"
                  value={draft.avgSteps ?? ''}
                  onChange={(e) => setDraft({ ...draft, avgSteps: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">靜息能量</label>
                <input
                  type="number"
                  placeholder="待輸入"
                  value={draft.avgRestingEnergy ?? ''}
                  onChange={(e) => setDraft({ ...draft, avgRestingEnergy: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#7D7066] mb-1">活動能量</label>
                <input
                  type="number"
                  placeholder="待輸入"
                  value={draft.avgActiveEnergy ?? ''}
                  onChange={(e) => setDraft({ ...draft, avgActiveEnergy: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[#5C4D42] text-[#FAF7F2] text-sm font-semibold active:scale-[0.99] transition shadow-xs"
          >
            儲存個人資料與目標
          </button>
        </form>

        {/* Data Backup & Restore Section */}
        <div className="mt-5 bg-white rounded-3xl p-4 border border-[#EFE9E0] space-y-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#8FA893]" />
            <h3 className="text-sm font-semibold text-[#3D352E]">資料庫狀態與備份還原</h3>
          </div>
          <div className="bg-[#E9F0EA]/60 rounded-2xl p-3 text-[11px] text-[#4A5D4E] space-y-1">
            <p className="font-medium">IndexedDB 本地持久化運作中（DAL v5 已就緒）</p>
            <p>
              已儲存：{allFoodItems.length} 筆飲食 · {allActivityRecords.length} 筆運動 ·{' '}
              {cycleRecords.length} 筆經期 · {Object.keys(dailySymptomsMap).length} 天症狀 ·{' '}
              {weightRecords.length} 筆體重 · {Object.keys(weeklyReviewsMap).length} 份週報
            </p>
            <p className="opacity-80">Phase 7 可直接切換至 Supabase 雲端資料庫。</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={exportBackup}
              className="py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs font-medium text-[#3D352E] flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Download className="w-3.5 h-3.5 text-[#8FA893]" /> 匯出 JSON 備份
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-2.5 rounded-2xl bg-[#FAF7F2] border border-[#EFE9E0] text-xs font-medium text-[#3D352E] flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Upload className="w-3.5 h-3.5 text-[#8FA893]" /> 還原 JSON 備份
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setPendingRestoreFile(file);
                e.target.value = '';
              }}
            />
          </div>

          {/* Explicit Confirmation Before Full Backup Restore */}
          {pendingRestoreFile && (
            <div className="bg-[#FDF4EB] border border-[#E3A869]/60 rounded-2xl p-3 space-y-2">
              <p className="text-[11px] text-[#7A522B] leading-relaxed">
                <strong>確認還原備份？</strong>
                <br />
                已選擇檔案：<code>{pendingRestoreFile.name}</code>。還原將會<strong>清除並取代目前所有 10 個本地資料表</strong>（飲食、運動、體重、經期、症狀、每週回顧與設定）。若取消，現有資料不會有任何變動。
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={() => setPendingRestoreFile(null)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#EFE9E0] text-[11px] text-[#7D7066]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={async () => {
                    setRestoringBackup(true);
                    try {
                      await importBackup(pendingRestoreFile);
                    } finally {
                      setRestoringBackup(false);
                      setPendingRestoreFile(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#5C4D42] text-[#FAF7F2] text-[11px] font-semibold disabled:opacity-50"
                >
                  {restoringBackup ? '還原中...' : '確認覆蓋並還原'}
                </button>
              </div>
            </div>
          )}

          {/* Safe Reset */}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full py-2 text-[11px] text-[#7D7066] hover:text-red-500 transition"
            >
              重設本地資料庫
            </button>
          ) : (
            <div className="bg-red-50 border border-red-100 rounded-2xl p-3 flex items-center justify-between">
              <span className="text-[11px] text-red-700">確定清除所有本地紀錄？</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded-lg bg-white text-[11px] text-[#7D7066]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await resetDatabase();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-500 text-white text-[11px] font-medium"
                >
                  確認清除
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 13. MAIN APP SHELL (Mobile-First Container + 5-Tab Bottom Navigation)
// ============================================================================
function DashboardAppShell() {
  const { loading, toast } = useDashboard();
  const [activeTab, setActiveTab] = useState('home');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const navItems = [
    { id: 'home', label: '首頁', icon: Home },
    { id: 'food', label: '飲食', icon: Utensils },
    { id: 'activity', label: '運動', icon: Activity },
    { id: 'cycle', label: '週期', icon: Calendar },
    { id: 'trends', label: '趨勢', icon: TrendingUp },
    { id: 'weekly', label: '週報', icon: Sparkles },
  ];

  const renderTab = () => {
    switch (activeTab) {
      case 'home':
        return <HomeTab onOpenSettings={() => setSettingsOpen(true)} />;
      case 'food':
        return <FoodTab />;
      case 'activity':
        return <ActivityTab onOpenSettings={() => setSettingsOpen(true)} />;
      case 'cycle':
        return <CycleTab />;
      case 'trends':
        return <TrendsTab />;
      case 'weekly':
        return <WeeklyReviewTab />;
      default:
        return <HomeTab onOpenSettings={() => setSettingsOpen(true)} />;
    }
  };

  return (
    <div
      className="min-h-[100dvh] bg-[#FAF7F2] text-[#3D352E] font-sans antialiased"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div
        className="max-w-md mx-auto min-h-[100dvh] relative px-4 pt-3"
        style={{ paddingBottom: 'calc(6.5rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center h-[70vh] text-[#7D7066] gap-2">
            <div className="w-7 h-7 border-2 border-[#8FA893] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs">正在載入本地資料庫...</p>
          </div>
        ) : (
          renderTab()
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm">
            <div
              className={`px-4 py-2.5 rounded-2xl shadow-lg text-xs font-medium flex items-center gap-2 ${
                toast.type === 'error'
                  ? 'bg-red-600 text-white'
                  : 'bg-[#3D352E] text-[#FAF7F2]'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <Check className="w-4 h-4 text-[#8FA893] shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
          </div>
        )}

        {/* Fixed 6-Tab Bottom Navigation (iPhone Safari & Standalone PWA Safe-Area Ready) */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 flex justify-center pointer-events-none">
          <div
            className="w-full max-w-md bg-white/95 backdrop-blur-md border-t border-[#EFE9E0] px-1.5 pt-2 grid grid-cols-6 pointer-events-auto"
            style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex flex-col items-center justify-center py-1 rounded-2xl transition ${
                    isActive ? 'text-[#5C4D42]' : 'text-[#7D7066]/70'
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-xl transition ${
                      isActive ? 'bg-[#E9F0EA] text-[#5C6E5F]' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.8} />
                  </div>
                  <span className={`text-[10px] mt-0.5 ${isActive ? 'font-semibold' : ''}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Settings / Personal Profile Full Drawer */}
        <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <DashboardProvider>
      <DashboardAppShell />
    </DashboardProvider>
  );
}