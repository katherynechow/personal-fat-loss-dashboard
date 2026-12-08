const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 4 * 1024 * 1024; // ~3 MB binary image limit
const GEMINI_TIMEOUT_MS = 25000;

function buildCorsHeaders(origin, allowedOrigin) {
  const isLocal =
    origin &&
    (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'));
  const allow = origin === allowedOrigin || isLocal ? origin : allowedOrigin;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function jsonResponse(body, status, corsHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

async function fetchWithTimeout(url, options, timeoutMs = GEMINI_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function handleAnalyzeFood(request, env, corsHeaders) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: '請求格式錯誤，必須為有效的 JSON。' }, 400, corsHeaders);
  }

  const { imageBase64, mimeType, userHint = '' } = payload || {};
  if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 32) {
    return jsonResponse({ error: '缺少有效的圖片資料。' }, 400, corsHeaders);
  }
  if (imageBase64.length > MAX_BASE64_LENGTH) {
    return jsonResponse({ error: '圖片檔案過大，請壓縮後再上傳。' }, 413, corsHeaders);
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return jsonResponse(
      { error: '不支援的圖片格式，僅支援 JPEG、PNG 或 WebP。' },
      400,
      corsHeaders
    );
  }

  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const prompt = `你是一位謹慎、誠實的營養估算助手。請辨識這張食物照片，並以繁體中文回傳結構化 JSON（不要加上 markdown 程式碼區塊）。
規則：
1. 僅依照片可見內容與使用者補充說明估算，不可捏造精確克數。
2. 若無法確定隱藏用油、醬汁或精準份量，請在 uncertaintyNote 清楚提醒使用者核對。
3. unit 只能是 "g"、"份"、"顆" 或 "ml" 其中之一。
4. cookingMethod 只能是 "水煮"、"清蒸"、"乾煎"、"炒"、"烤"、"外食"、"生食" 其中之一。
5. riskTags 只能包含 ["高鈉", "高油", "醃漬", "產氣", "高糖"] 中適用項目，無則回傳 []。
使用者補充說明：${String(userHint || '無').slice(0, 200)}

請回傳以下 JSON 欄位：
{
  "name": "食物名稱",
  "portionValue": 數字,
  "unit": "g | 份 | 顆 | ml",
  "cookingMethod": "水煮 | 清蒸 | 乾煎 | 炒 | 烤 | 外食 | 生食",
  "estimatedOilG": 數字,
  "seasonings": "調味料簡述",
  "caloriesKcal": 數字,
  "proteinG": 數字,
  "carbsG": 數字,
  "fatG": 數字,
  "fiberG": 數字,
  "sodiumMg": 數字,
  "riskTags": [],
  "uncertaintyNote": "估算不確定性提醒"
}`;

  let geminiRes;
  try {
    geminiRes = await fetchWithTimeout(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: imageBase64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return jsonResponse({ error: 'Gemini Vision API 連線逾時，請稍後再試或改為手動輸入。' }, 504, corsHeaders);
    }
    return jsonResponse({ error: '無法連線至 Gemini Vision API，請稍後再試。' }, 502, corsHeaders);
  }

  if (geminiRes.status === 429) {
    return jsonResponse(
      { error: 'Gemini API 目前已達使用配額上限，請稍後再試或改為手動輸入。' },
      429,
      corsHeaders
    );
  }
  if (!geminiRes.ok) {
    return jsonResponse(
      { error: `Gemini Vision API 回傳錯誤 (${geminiRes.status})，請改為手動輸入。` },
      502,
      corsHeaders
    );
  }

  try {
    const geminiData = await geminiRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed.name !== 'string' || !parsed.name.trim()) {
      throw new Error('Missing food name');
    }

    const toNum = (v, fallback = 0) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    };

    const caloriesKcal = Math.round(toNum(parsed.caloriesKcal ?? parsed.calories, 0));
    const unit = ['g', '份', '顆', 'ml'].includes(parsed.unit) ? parsed.unit : '份';

    return jsonResponse(
      {
        name: parsed.name.trim(),
        portionValue: toNum(parsed.portionValue, 1) || 1,
        unit,
        portionUnit: unit,
        cookingMethod: parsed.cookingMethod || '外食',
        estimatedOilG: toNum(parsed.estimatedOilG, 0),
        seasonings: typeof parsed.seasonings === 'string' ? parsed.seasonings.trim() : '',
        caloriesKcal,
        calories: caloriesKcal,
        proteinG: Math.round(toNum(parsed.proteinG, 0) * 10) / 10,
        carbsG: Math.round(toNum(parsed.carbsG, 0) * 10) / 10,
        fatG: Math.round(toNum(parsed.fatG, 0) * 10) / 10,
        fiberG: Math.round(toNum(parsed.fiberG, 0) * 10) / 10,
        sodiumMg: Math.round(toNum(parsed.sodiumMg, 0)),
        riskTags: Array.isArray(parsed.riskTags) ? parsed.riskTags : [],
        uncertaintyNote:
          typeof parsed.uncertaintyNote === 'string' && parsed.uncertaintyNote.trim()
            ? parsed.uncertaintyNote.trim()
            : 'AI 估算值僅供參考，無法從照片精準判定重量與隱藏用油，請確認後再儲存。',
      },
      200,
      corsHeaders
    );
  } catch {
    return jsonResponse(
      { error: 'AI 回傳格式無法解析，請重新拍照或改為手動輸入。' },
      502,
      corsHeaders
    );
  }
}

async function handleAnalyzeBowelHealth(request, env, corsHeaders) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: '請求格式錯誤，必須為有效的 JSON。' }, 400, corsHeaders);
  }

  const { date, bowelMovements, context = {} } = payload || {};
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonResponse({ error: '缺少有效的分析日期 (YYYY-MM-DD)。' }, 400, corsHeaders);
  }
  if (!Array.isArray(bowelMovements) || bowelMovements.length === 0) {
    return jsonResponse({ error: '當日沒有排便紀錄可供分析。' }, 400, corsHeaders);
  }
  if (bowelMovements.length > 50) {
    return jsonResponse({ error: '單日排便紀錄筆數超出上限。' }, 400, corsHeaders);
  }

  const sanitizedRecords = bowelMovements.map((r, idx) => ({
    index: idx + 1,
    time: typeof r?.time === 'string' ? r.time.slice(0, 10) : '',
    bristolType:
      Number.isInteger(r?.bristolType) && r.bristolType >= 1 && r.bristolType <= 7
        ? r.bristolType
        : null,
    stoolColor: typeof r?.stoolColor === 'string' ? r.stoolColor.slice(0, 40) : null,
    symptoms: Array.isArray(r?.symptoms)
      ? r.symptoms.filter((s) => typeof s === 'string').slice(0, 12)
      : [],
    notes: typeof r?.notes === 'string' ? r.notes.slice(0, 200) : '',
  }));

  const sanitizedContext = {
    waterMl: typeof context?.waterMl === 'number' ? context.waterMl : null,
    fiberG: typeof context?.fiberG === 'number' ? context.fiberG : null,
    caloriesIn: typeof context?.caloriesIn === 'number' ? context.caloriesIn : null,
    foodItemCount: typeof context?.foodItemCount === 'number' ? context.foodItemCount : null,
    foodRiskTags: Array.isArray(context?.foodRiskTags)
      ? context.foodRiskTags.filter((t) => typeof t === 'string').slice(0, 10)
      : [],
    exerciseMinutes: typeof context?.exerciseMinutes === 'number' ? context.exerciseMinutes : null,
    steps: typeof context?.steps === 'number' ? context.steps : null,
    sleepHours: typeof context?.sleepHours === 'number' ? context.sleepHours : null,
    moodScore: typeof context?.moodScore === 'number' ? context.moodScore : null,
    bloatingScore: typeof context?.bloatingScore === 'number' ? context.bloatingScore : null,
    waterRetentionScore:
      typeof context?.waterRetentionScore === 'number' ? context.waterRetentionScore : null,
    cyclePhaseLabel:
      typeof context?.cyclePhaseLabel === 'string' ? context.cyclePhaseLabel.slice(0, 60) : null,
  };

  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const prompt = `你是一位溫和、客觀、注重安全的腸道與生活健康衛教助手。請根據使用者「${date}」的真實排便紀錄與現有生活紀錄，以繁體中文（自然親切、香港/台灣皆易懂）回傳結構化 JSON（不要加上 markdown 程式碼區塊）。

嚴格規則：
1. 這是健康衛教與自我觀察整理，絕非醫學診斷。不可診斷便秘、腸躁症 (IBS)、感染或其他疾病。
2. 僅能使用下方實際提供的資料；欄位為 null 或未提供時，不可捏造飲水、纖維、睡眠、運動或經期數據。
3. 清楚區分「已記錄事實」、「可能相關因素」與「需多日觀察的建議」，不可單憑一天資料斷定特定食物或經期階段導致排便改變。
4. 實務建議須溫和可行（例如漸進增加膳食纖維、維持飲水、規律作息與活動、持續觀察數日），避免極端飲食、斷食或不必要保健品建議。
5. 警訊判斷 (warningSigns)：
   - 若出現「可見血絲/血便 (Visible blood)」、「黑色/柏油狀便 (Black)」、「持續灰白/陶土色便 (Pale / Clay-colored)」、「嚴重或持續腹痛」、「水狀腹瀉 (Bristol 7)」等，必須明確提醒就醫評估（嚴重症狀建議儘速就醫），絕不可安撫說潛在嚴重症狀無害。
   - 若僅為一般顏色變化（如深綠、偏黃），可客觀提醒食物或藥物也可能影響顏色，不必過度恐慌。
   - severity 只能是 "none"、"attention" 或 "urgent"。

當日排便紀錄：
${JSON.stringify(sanitizedRecords, null, 2)}

當日已記錄之生活與週期背景（null 表示未記錄）：
${JSON.stringify(sanitizedContext, null, 2)}

請回傳以下 JSON 結構：
{
  "dailySummary": "1. 今日排便摘要（次數、Bristol 分布、整體型態與症狀）",
  "stoolHealthAssessment": "2. 糞便型態健康評估（對照 Bristol Stool Chart，非醫學診斷）",
  "possibleFactors": "3. 可能相關因素（僅依現有真實資料，區分事實與可能解釋）",
  "practicalSuggestions": ["建議1", "建議2", "建議3"],
  "warningSigns": {
    "hasWarning": false,
    "severity": "none | attention | urgent",
    "message": "警訊總結說明（若無警訊則簡述目前未見明顯警訊，若有則明確建議評估或就醫）",
    "items": []
  },
  "overallAssessment": {
    "looksNormal": "目前看起來平穩／正常的部分",
    "deservesAttention": "值得留意的部分",
    "monitorNextDays": "未來幾天可持續觀察的重點"
  }
}`;

  let geminiRes;
  try {
    geminiRes = await fetchWithTimeout(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: 'application/json',
        },
      }),
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return jsonResponse({ error: 'AI 分析請求逾時，請稍後再試。' }, 504, corsHeaders);
    }
    return jsonResponse({ error: '無法連線至 Gemini AI 服務，請稍後再試。' }, 502, corsHeaders);
  }

  if (geminiRes.status === 429) {
    return jsonResponse(
      { error: 'Gemini API 目前已達使用配額上限，請稍後再試。' },
      429,
      corsHeaders
    );
  }
  if (!geminiRes.ok) {
    return jsonResponse(
      { error: `Gemini AI 服務回傳錯誤 (${geminiRes.status})，請稍後再試。` },
      502,
      corsHeaders
    );
  }

  try {
    const geminiData = await geminiRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed.dailySummary !== 'string') {
      throw new Error('Invalid AI analysis response');
    }

    const rawSeverity = parsed?.warningSigns?.severity;
    const severity = ['none', 'attention', 'urgent'].includes(rawSeverity)
      ? rawSeverity
      : parsed?.warningSigns?.hasWarning
      ? 'attention'
      : 'none';

    return jsonResponse(
      {
        dailySummary: String(parsed.dailySummary || '').trim(),
        stoolHealthAssessment: String(parsed.stoolHealthAssessment || '').trim(),
        possibleFactors: String(parsed.possibleFactors || '').trim(),
        practicalSuggestions: Array.isArray(parsed.practicalSuggestions)
          ? parsed.practicalSuggestions.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
          : [],
        warningSigns: {
          hasWarning: Boolean(parsed?.warningSigns?.hasWarning) || severity !== 'none',
          severity,
          message: String(parsed?.warningSigns?.message || '').trim(),
          items: Array.isArray(parsed?.warningSigns?.items)
            ? parsed.warningSigns.items.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
            : [],
        },
        overallAssessment: {
          looksNormal: String(parsed?.overallAssessment?.looksNormal || '').trim(),
          deservesAttention: String(parsed?.overallAssessment?.deservesAttention || '').trim(),
          monitorNextDays: String(parsed?.overallAssessment?.monitorNextDays || '').trim(),
        },
      },
      200,
      corsHeaders
    );
  } catch {
    return jsonResponse(
      { error: 'AI 分析回傳格式無法解析，請稍後再試。' },
      502,
      corsHeaders
    );
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowedOrigin = env.ALLOWED_ORIGIN || 'https://katherynechow.github.io';
    const corsHeaders = buildCorsHeaders(origin, allowedOrigin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname !== '/api/analyze-food' && url.pathname !== '/api/analyze-bowel-health') {
      return jsonResponse({ error: 'Not Found' }, 404, corsHeaders);
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method Not Allowed' }, 405, corsHeaders);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse(
        { error: '伺服器尚未設定 GEMINI_API_KEY，請於 Cloudflare Workers Secrets 設定後再試。' },
        503,
        corsHeaders
      );
    }

    if (url.pathname === '/api/analyze-bowel-health') {
      return handleAnalyzeBowelHealth(request, env, corsHeaders);
    }
    return handleAnalyzeFood(request, env, corsHeaders);
  },
};
