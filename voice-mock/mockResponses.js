/**
 * Local-only mock logistics decision engine for HAULWAY — Voice Lab.
 * Pure browser-side keyword/phrase matching + localStorage customization.
 * NEVER calls Gemini, Sarvam Chat, NLU, or Karthik's routing engine.
 * All financial figures, distances, counts, and predictions are SIMULATED DEMO DATA.
 */

const STORAGE_KEY_RULES = "haulway_voice_mock_rules_v2";
const STORAGE_KEY_VALUES = "haulway_voice_mock_values_v1";

export const DEFAULT_DEMO_VALUES = {
  fuelSavingsInr: "500",
  tollCostInr: "1450",
  truckMileageKmpl: "3.5",
  etaHours: "11.5",
  availableTrucks: "12",
  returnCargoCount: "3",
  topDemandCity: "Hyderabad",
  altRouteTimeDiff: "25 minutes",
};

export const DEFAULT_RULES = [
  // Greetings
  {
    id: "greetings_te",
    category: "Greetings",
    language: "te-IN",
    keywords: ["నమస్కారం", "నమస్తే", "హలో", "namaskaram", "ela unnav"],
    response: "నమస్కారం! నేను Haulway లాజిస్టిక్స్ అసిస్టెంట్. ఈ డెమోలో రూట్, డీజిల్, ట్రక్కులు లేదా కార్గో గురించి అడగండి.",
    isCustom: false,
  },
  {
    id: "greetings_hi",
    category: "Greetings",
    language: "hi-IN",
    keywords: ["नमस्ते", "नमस्कार", "हेलो", "namaste", "kaise ho"],
    response: "नमस्ते! मैं Haulway लॉजिस्टिक्स असिस्टेंट हूँ। इस डेमो में रूट, डीज़ल, ट्रक उपलब्धता या कार्गो के बारे में पूछें।",
    isCustom: false,
  },
  {
    id: "greetings_en",
    category: "Greetings",
    language: "en-IN",
    keywords: ["hello", "hi", "hey", "good morning", "good evening", "good afternoon"],
    response: "Hello! I am Haulway, your intelligent logistics assistant. How can I help you today?",
    isCustom: false,
  },

  // Cheapest route / Fuel optimization
  {
    id: "cheapest_route_te",
    category: "Cheapest route",
    language: "te-IN",
    keywords: ["cheapest route kavali", "takkuva kharchu", "vizag nunchi hyderabad", "low cost route kavali", "తక్కువ ఖర్చు", "చౌకైన మార్గం", "naku takkuva", "kharchu takkuva"],
    response: "ఈ డెమో ప్రకారం {topDemandCity} చేరుకోవడానికి తక్కువ ఖర్చుతో కూడిన మార్గం అందుబాటులో ఉంది. ఇది సుమారు {fuelSavingsInr} రూపాయల ఇంధనం ఆదా చూపుతుంది.",
    isCustom: false,
  },
  {
    id: "cheapest_route_hi",
    category: "Cheapest route",
    language: "hi-IN",
    keywords: ["sabse sasta", "kam kharch", "sasta route", "सबसे सस्ता", "कम खर्च", "किफायती रास्ता"],
    response: "इस डेमो के अनुसार सबसे कम खर्च वाला रास्ता उपलब्ध है, जिसमें अनुमानित {fuelSavingsInr} रुपये डीज़ल बचत है।",
    isCustom: false,
  },
  {
    id: "cheapest_route_en",
    category: "Cheapest route",
    language: "en-IN",
    keywords: ["cheapest route", "lowest cost", "economy route", "budget route", "least cost", "minimize cost"],
    response: "In this simulated demo, the lowest-cost highway corridor to {topDemandCity} saves an estimated {fuelSavingsInr} rupees in fuel.",
    isCustom: false,
  },

  // Fuel cost optimization
  {
    id: "fuel_te",
    category: "Fuel cost optimization",
    language: "te-IN",
    keywords: ["diesel rate", "diesel perigite", "fuel entha", "petrol", "డీజిల్", "ఇంధన", "diesel kharchu", "entha save"],
    response: "ఈ డెమో ప్రకారం సూచించిన మార్గంతో సుమారు {fuelSavingsInr} రూపాయల డీజిల్ ఖర్చు ఆదా అవుతుంది.",
    isCustom: false,
  },
  {
    id: "fuel_hi",
    category: "Fuel cost optimization",
    language: "hi-IN",
    keywords: ["diesel rate", "diesel kharch", "kitna bachega", "डीज़ल", "ईंधन", "डीजल खर्च"],
    response: "इस डेमो के अनुसार सुझाए गए रूट से अनुमानित {fuelSavingsInr} रुपये ईंधन खर्च कम होता है।",
    isCustom: false,
  },
  {
    id: "fuel_en",
    category: "Fuel cost optimization",
    language: "en-IN",
    keywords: ["fuel", "diesel", "fuel cost", "fuel save", "save fuel", "optimize fuel"],
    response: "In this simulated demo, the suggested route reduces estimated fuel expenditure by {fuelSavingsInr} rupees.",
    isCustom: false,
  },

  // Alternative route suggestions
  {
    id: "alt_route_te",
    category: "Alternative route suggestions",
    language: "te-IN",
    keywords: ["alternative route", "vere route", "inkoka margam", "bypass", "ప్రత్యామ్నాయ మార్గం", "వేరే రూట్"],
    response: "ఈ డెమోలో NH-65 ప్రత్యామ్నాయ మార్గం అందుబాటులో ఉంది. ఇది సుమారు {altRouteTimeDiff} తేడాతో తక్కువ టోల్ ఛార్జీలను చూపుతుంది.",
    isCustom: false,
  },
  {
    id: "alt_route_hi",
    category: "Alternative route suggestions",
    language: "hi-IN",
    keywords: ["dusra rasta", "doosra route", "alternative", "वैकल्पिक रास्ता", "दूसरा रूट"],
    response: "इस डेमो में NH-65 वैकल्पिक रास्ता उपलब्ध है, जिसमें समय अंतर लगभग {altRouteTimeDiff} और कम टोल अनुमानित है।",
    isCustom: false,
  },
  {
    id: "alt_route_en",
    category: "Alternative route suggestions",
    language: "en-IN",
    keywords: ["alternative route", "alternate route", "another route", "other option", "bypass", "backup route", "reroute"],
    response: "In this simulated demo, an alternative corridor via NH-65 is available with lower simulated tolls and roughly {altRouteTimeDiff} time difference.",
    isCustom: false,
  },

  // Fastest route & delivery deadlines
  {
    id: "deadline_te",
    category: "Delivery deadlines",
    language: "te-IN",
    keywords: ["12 hours lo", "deadline", "twaraga", "urgent", "gantallo", "ఎప్పుడు", "సమయానికి", "వేగంగా", "reach avvali"],
    response: "ఈ డెమో ప్రకారం {topDemandCity} కు సుమారు {etaHours} గంటల్లో చేరుకునే ఎక్స్‌ప్రెస్ మార్గం డెడ్‌లైన్‌కు సరిపోతుంది.",
    isCustom: false,
  },
  {
    id: "deadline_hi",
    category: "Delivery deadlines",
    language: "hi-IN",
    keywords: ["kab pahunchega", "kitna samay", "deadline", "jaldi", "कब पहुँचेगा", "कितना समय", "जल्दी", "तेज़"],
    response: "इस डेमो के अनुसार {topDemandCity} पहुँचने का अनुमानित समय {etaHours} घंटे है, जो डिलीवरी डेडलाइन के भीतर है।",
    isCustom: false,
  },
  {
    id: "deadline_en",
    category: "Delivery deadlines",
    language: "en-IN",
    keywords: ["deadline", "within 12 hours", "eta", "delivery time", "how long", "reach", "on time", "schedule"],
    response: "In this simulated demo, the estimated arrival time to {topDemandCity} is {etaHours} hours, meeting the target delivery deadline.",
    isCustom: false,
  },
  {
    id: "fastest_en",
    category: "Fastest route",
    language: "en-IN",
    keywords: ["fastest", "quickest", "short time", "urgent"],
    response: "In this simulated demo, the express highway corridor is the fastest option at an estimated {etaHours} hours.",
    isCustom: false,
  },

  // Toll expenditure
  {
    id: "toll_en",
    category: "Toll expenditure",
    language: "en-IN",
    keywords: ["toll", "tolls", "toll gate", "toll plaza", "toll charge", "టోల్", "टोल"],
    response: "In this simulated demo, estimated toll plaza charges along the sample corridor are {tollCostInr} rupees.",
    isCustom: false,
  },

  // Truck mileage
  {
    id: "mileage_en",
    category: "Truck mileage",
    language: "en-IN",
    keywords: ["mileage", "kmpl", "kilometres per litre", "kilometers per liter", "truck average", "మైలేజ్", "माइलेज"],
    response: "In this simulated demo, the active truck mileage profile is set to {truckMileageKmpl} kilometres per litre.",
    isCustom: false,
  },

  // Vehicle availability / fleet allocation
  {
    id: "fleet_te",
    category: "Intelligent fleet allocation",
    language: "te-IN",
    keywords: ["fleet allocation", "truck assign", "enni trucks", "trucks available unnaya", "ట్రక్కులు", "కేటాయించండి", "వాహనాలు"],
    response: "ఈ డెమోలో {availableTrucks} ట్రక్కులు అందుబాటులో ఉన్నాయి. ఎక్కువ డిమాండ్ ఉన్న {topDemandCity} హబ్‌కు వాటిని కేటాయించవచ్చు.",
    isCustom: false,
  },
  {
    id: "fleet_hi",
    category: "Intelligent fleet allocation",
    language: "hi-IN",
    keywords: ["kitne truck", "truck available", "allocation", "कितने ट्रक", "आवंटन", "गाड़ियाँ"],
    response: "इस डेमो में {availableTrucks} ट्रक उपलब्ध हैं। इन्हें अधिक मांग वाले {topDemandCity} हब पर तैनात करने का सुझाव है।",
    isCustom: false,
  },
  {
    id: "fleet_alloc_en",
    category: "Intelligent fleet allocation",
    language: "en-IN",
    keywords: ["allocate", "allocation", "dispatch", "assign truck", "assign vehicle", "reposition", "fleet plan", "fleet allocation"],
    response: "In this simulated demo, {availableTrucks} ready trucks can be allocated across top-demand hubs, prioritizing {topDemandCity}.",
    isCustom: false,
  },
  {
    id: "vehicle_avail_en",
    category: "Vehicle availability",
    language: "en-IN",
    keywords: ["how many trucks", "trucks are available", "available trucks", "vehicle availability", "idle trucks", "free trucks"],
    response: "In this simulated demo, {availableTrucks} trucks are available for cargo allocation.",
    isCustom: false,
  },

  // Return cargo & empty truck return
  {
    id: "return_cargo_te",
    category: "Return cargo availability",
    language: "te-IN",
    keywords: ["return lo cargo", "return load unda", "backhaul", "khali truck", "తిరుగు ప్రయాణం", "రిటర్న్ లోడ్", "లోడ్ ఉందా"],
    response: "ఈ డెమోలో తిరుగు ప్రయాణానికి {returnCargoCount} కార్గో అవకాశాలు అందుబాటులో ఉన్నాయి.",
    isCustom: false,
  },
  {
    id: "return_cargo_hi",
    category: "Return cargo availability",
    language: "hi-IN",
    keywords: ["return cargo", "return load", "vapsi load", "khali truck", "वापसी का माल", "रिटर्न कार्गो", "खाली ट्रक"],
    response: "इस डेमो में वापसी यात्रा के लिए {returnCargoCount} रिटर्न कार्गो अवसर उपलब्ध हैं।",
    isCustom: false,
  },
  {
    id: "empty_return_en",
    category: "Empty truck return journeys",
    language: "en-IN",
    keywords: ["empty truck", "empty return", "deadhead", "empty run", "empty trip", "no load return"],
    response: "In this simulated demo, matching an empty return truck with one of {returnCargoCount} backhaul consignments avoids a deadhead journey.",
    isCustom: false,
  },
  {
    id: "return_cargo_en",
    category: "Return cargo availability",
    language: "en-IN",
    keywords: ["return cargo", "backhaul", "return load", "reverse load", "return trip cargo"],
    response: "In this simulated demo, {returnCargoCount} return cargo opportunities are available near your destination hub.",
    isCustom: false,
  },

  // Cargo demand forecasting
  {
    id: "demand_te",
    category: "Cargo demand forecasting",
    language: "te-IN",
    keywords: ["demand ekkada", "cargo demand", "ekkuva load", "డిమాండ్", "ఎక్కడ ఎక్కువ", "అంచనా"],
    response: "ఈ డెమో అంచనా ప్రకారం {topDemandCity} ప్రాంతంలో అత్యధిక కార్గో డిమాండ్ ఉంది.",
    isCustom: false,
  },
  {
    id: "demand_hi",
    category: "Cargo demand forecasting",
    language: "hi-IN",
    keywords: ["demand kahan", "jyada load", "zyada demand", "मांग", "डिमांड", "पूर्वानुमान"],
    response: "इस डेमो पूर्वानुमान के अनुसार {topDemandCity} में सबसे अधिक कार्गो मांग है।",
    isCustom: false,
  },
  {
    id: "demand_en",
    category: "Cargo demand forecasting",
    language: "en-IN",
    keywords: ["demand", "forecast", "higher cargo", "hotspot", "prediction", "peak hub", "which location"],
    response: "In this simulated demo, {topDemandCity} has the highest predicted cargo demand for the next dispatch cycle.",
    isCustom: false,
  },

  // Traffic conditions & delays
  {
    id: "traffic_te",
    category: "Traffic delays",
    language: "te-IN",
    keywords: ["traffic unda", "traffic jam", "delay", "ట్రాఫిక్", "ఆలస్యం", "రోడ్డు జామ్"],
    response: "ఈ డెమో ప్రకారం ప్రధాన హైవేపై మధ్యస్థ ట్రాఫిక్ ఉంది; సుమారు {altRouteTimeDiff} ఆలస్యం నివారించడానికి ప్రత్యామ్నాయ మార్గం చూడండి.",
    isCustom: false,
  },
  {
    id: "traffic_hi",
    category: "Traffic delays",
    language: "hi-IN",
    keywords: ["traffic hai", "jam", "deri", "ट्रैफिक", "जाम", "देरी"],
    response: "इस डेमो के अनुसार मुख्य हाईवे पर मध्यम ट्रैफिक है; लगभग {altRouteTimeDiff} बचाने के लिए वैकल्पिक रूट देखें।",
    isCustom: false,
  },
  {
    id: "traffic_en",
    category: "Traffic delays",
    language: "en-IN",
    keywords: ["traffic", "congestion", "jam", "delay", "slowdown", "roadblock", "highway status"],
    response: "In this simulated demo, moderate congestion is reported on the main highway. Switching corridors may avoid roughly {altRouteTimeDiff} of delay.",
    isCustom: false,
  },

  // Route recommendation
  {
    id: "recommend_en",
    category: "Route recommendation",
    language: "en-IN",
    keywords: ["recommend", "best route", "suggest route", "which route", "why this route", "సూచించండి", "कौन सा रास्ता"],
    response: "In this simulated demo, the recommended route balances an estimated {etaHours}-hour arrival with {fuelSavingsInr} rupees in fuel savings.",
    isCustom: false,
  },

  // Thank you and goodbye
  {
    id: "goodbye_en",
    category: "Thank you and goodbye",
    language: "en-IN",
    keywords: ["thank you", "thanks", "bye", "goodbye", "dhanyavad", "dhanyavaadalu", "ధన్యవాదాలు", "धन्यवाद", "अलविदा"],
    response: "You are welcome! Drive safely and reach out anytime you need logistics assistance.",
    isCustom: false,
  },
];

const FALLBACKS = {
  "te-IN": "ఈ డెమోలో ఆ ప్రశ్నకు ఖచ్చితమైన సమాధానం లేదు. చౌకైన రూట్, డీజిల్, ట్రాఫిక్, డెడ్‌లైన్, ట్రక్కులు లేదా రిటర్న్ కార్గో గురించి అడగండి.",
  "hi-IN": "इस डेमो में इस सवाल का प्रीसेट जवाब नहीं है। कृपया सस्ता रूट, डीज़ल, ट्रैफिक, डेडलाइन, ट्रक या रिटर्न कार्गो के बारे में पूछें।",
  "en-IN": "That query is not matched in the current demo preset. Try asking about cheapest route, alternative route, fuel savings, delivery deadline, traffic delays, fleet allocation, empty returns, or cargo demand.",
};

const TENGLISH_HINTS = ["kavali", "unda", "unnaya", "ekkada", "entha", "perigite", "nunchi", "takkuva", "kharchu", "avuthundi", "cheppu", "margam", "gantallo", "twaraga", "vere", "enni"];
const HINGLISH_HINTS = ["batao", "sasta", "kitna", "kitne", "kahan", "zyada", "jyada", "dusra", "vapsi", "khali", "deri", "kab", "pahunchega", "bachega", "hai", "nahi", "chahiye"];

function interpolate(template, values) {
  return String(template || "").replace(/\{(\w+)\}/g, (_match, key) => {
    return values[key] !== undefined ? values[key] : `{${key}}`;
  });
}

export function inferSpokenLanguage(text, hint) {
  const s = String(text || "");
  if (/[\u0C00-\u0C7F]/.test(s)) return "te-IN";
  if (/[\u0900-\u097F]/.test(s)) return "hi-IN";
  const lower = s.toLowerCase();
  if (TENGLISH_HINTS.some((w) => new RegExp(`\\b${w}\\b`).test(lower))) return "te-IN";
  if (HINGLISH_HINTS.some((w) => new RegExp(`\\b${w}\\b`).test(lower))) return "hi-IN";
  if (hint === "te-IN" || hint === "hi-IN" || hint === "en-IN") return hint;
  return "en-IN";
}

export function loadDemoValues() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VALUES);
    if (!raw) return { ...DEFAULT_DEMO_VALUES };
    return { ...DEFAULT_DEMO_VALUES, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_DEMO_VALUES };
  }
}

export function saveDemoValues(values) {
  localStorage.setItem(STORAGE_KEY_VALUES, JSON.stringify({ ...DEFAULT_DEMO_VALUES, ...values }));
}

export function loadMockRules() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RULES);
    if (!raw) return DEFAULT_RULES.map((r) => ({ ...r, keywords: [...r.keywords] }));
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_RULES.map((r) => ({ ...r, keywords: [...r.keywords] }));
  } catch {
    return DEFAULT_RULES.map((r) => ({ ...r, keywords: [...r.keywords] }));
  }
}

export function saveMockRules(rules) {
  localStorage.setItem(STORAGE_KEY_RULES, JSON.stringify(rules));
}

export function resetMockDefaults() {
  localStorage.removeItem(STORAGE_KEY_RULES);
  localStorage.removeItem(STORAGE_KEY_VALUES);
  return {
    rules: DEFAULT_RULES.map((r) => ({ ...r, keywords: [...r.keywords] })),
    values: { ...DEFAULT_DEMO_VALUES },
  };
}

/**
 * Pure local keyword/phrase matcher preferring the detected spoken language.
 */
export function matchMockResponse(transcript, detectedLang = "unknown") {
  const clean = String(transcript || "").trim().toLowerCase();
  const targetLang = inferSpokenLanguage(transcript, detectedLang);
  const rules = loadMockRules();
  const values = loadDemoValues();

  const ordered = [
    ...rules.filter((r) => r.isCustom),
    ...rules.filter((r) => !r.isCustom),
  ];

  let best = null;
  let bestScore = 0;

  for (const rule of ordered) {
    for (const kw of rule.keywords || []) {
      const k = String(kw || "").trim().toLowerCase();
      if (!k) continue;
      if (clean.includes(k)) {
        const langBonus = rule.language === targetLang ? 12 : 0;
        const customBonus = rule.isCustom ? 8 : 0;
        const score = k.length + langBonus + customBonus;
        if (score > bestScore) {
          bestScore = score;
          best = { rule, matchedKeyword: kw };
        }
      }
    }
  }

  if (best) {
    return {
      category: best.rule.category,
      text: interpolate(best.rule.response, values),
      languageCode: best.rule.language || targetLang,
      matchedKeyword: best.matchedKeyword,
      isFallback: false,
      isDemoData: true,
    };
  }

  return {
    category: "Fallback (Unrecognized)",
    text: FALLBACKS[targetLang] || FALLBACKS["en-IN"],
    languageCode: targetLang,
    matchedKeyword: null,
    isFallback: true,
    isDemoData: true,
  };
}
