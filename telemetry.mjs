export const TELEMETRY_SCHEMA_VERSION = "1.1";
export const TELEMETRY_STORAGE_KEY = "eyo_landing_attribution_v1";
export const TELEMETRY_SESSION_KEY = "eyo_landing_session_v1";

function ownRecord(value) {
  return Object.freeze(Object.assign(Object.create(null), value));
}

export const EVENT_DICTIONARY = ownRecord({
  landing_view: ownRecord({}),
  audience_selection: ownRecord({
    audience: ["female", "male"],
    origin: ["default", "query", "stored", "pointer", "keyboard"],
  }),
  male_beta_gate: ownRecord({
    placement: ["hero", "offer"],
    trigger: ["pointer", "keyboard"],
  }),
  cta_primary: ownRecord({
    placement: ["hero", "journey", "result", "offer", "weekly"],
    trigger: ["pointer", "keyboard"],
  }),
  cta_secondary: ownRecord({
    placement: ["hero_result", "process_result"],
    trigger: ["pointer", "keyboard"],
  }),
  journey_stage_exposure: ownRecord({
    stage: [1, 2, 3],
  }),
  journey_stage_change: ownRecord({
    from_stage: [1, 2, 3],
    to_stage: [1, 2, 3],
    trigger: ["scroll", "pointer", "keyboard"],
  }),
  photo_flow_open: ownRecord({
    placement: ["hero", "journey", "result", "offer", "diy", "trust"],
    trigger: ["pointer", "keyboard"],
  }),
  case_selection: ownRecord({
    case_id: ["own-style", "going-out", "new-hair", "black-only", "fresh", "references"],
    trigger: ["pointer", "keyboard"],
  }),
  outbound_handoff: ownRecord({
    destination: ["telegram_bot"],
    trigger: ["pointer", "keyboard"],
  }),
});

export const METRICA_CANDIDATE_VERSION = "EYO-MetricaCandidate@1.0";

// Placeholder only. The candidate cannot initialise a counter or send data.
export const METRICA_COUNTER_ID = "";

export const METRICA_ALLOWED_EVENTS = Object.freeze([
  "landing_view",
  "audience_selection",
  "male_beta_gate",
  "cta_primary",
  "cta_secondary",
  "journey_stage_exposure",
  "journey_stage_change",
  "photo_flow_open",
  "case_selection",
  "outbound_handoff",
]);

export const METRICA_DISABLED_FEATURES = Object.freeze({
  defer: true,
  sendTitle: false,
  webvisor: false,
  clickmap: false,
  trackLinks: false,
  accurateTrackBounce: false,
  trackHash: false,
  ecommerce: false,
  formAnalysis: false,
  sessionReplay: false,
  userParams: false,
});

const metricaAllowedEvents = new Set(METRICA_ALLOWED_EVENTS);

export function metricaGoalName(eventName) {
  return metricaAllowedEvents.has(eventName) ? `eyo_${eventName}` : "";
}

export function metricaCandidateConfig() {
  return Object.freeze({
    enabled: false,
    counterId: METRICA_COUNTER_ID,
    allowedEvents: METRICA_ALLOWED_EVENTS,
    disabledFeatures: METRICA_DISABLED_FEATURES,
  });
}

const SOURCE_KEYS = Object.freeze([
  "source",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "deep_link_source",
]);
const SOURCE_VALUES = new Set([
  "direct",
  "tiktok",
  "instagram",
  "telegram",
  "organic",
  "paid",
  "referral",
  "partner",
  "qr",
  "email",
  "other",
]);
const MEDIUM_VALUES = new Set([
  "video",
  "social",
  "messenger",
  "organic",
  "cpc",
  "referral",
  "qr",
  "email",
  "other",
]);
const CAMPAIGN_PATTERN = /^c_[a-z0-9]{1,16}$/;
const SESSION_ID_PATTERN = /^s_[a-f0-9]{32}$/;

function safeStorageRead(storage, key) {
  try {
    return storage?.getItem(key) || "";
  } catch {
    return "";
  }
}

function safeStorageWrite(storage, key, value) {
  try {
    storage?.setItem(key, value);
  } catch {
    // Telemetry must never block the experience.
  }
}

function exactPlainRecord(value, keys) {
  try {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const supplied = Object.keys(value).sort();
    const expected = [...keys].sort();
    return supplied.length === expected.length
      && supplied.every((key, index) => key === expected[index]);
  } catch {
    return false;
  }
}

export function sanitizeSourceValue(value, fallback = "") {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return normalized || fallback;
}

export function viewportClass(width) {
  if (width < 700) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

function opaqueCampaignToken(value) {
  if (!value) return "";
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `c_${(hash >>> 0).toString(36)}`;
}

function safeSourceToken(value, allowedValues) {
  const token = sanitizeSourceValue(value);
  if (!token) return "";
  return allowedValues.has(token) ? token : "other";
}

function validatedAttribution(value) {
  try {
    if (!exactPlainRecord(value, SOURCE_KEYS)) return null;
    const source = value.source;
    const utmSource = value.utm_source;
    const utmMedium = value.utm_medium;
    const campaign = value.utm_campaign;
    const deepLinkSource = value.deep_link_source;
    if (
      typeof source !== "string"
      || !SOURCE_VALUES.has(source)
      || typeof utmSource !== "string"
      || (utmSource !== "" && !SOURCE_VALUES.has(utmSource))
      || typeof utmMedium !== "string"
      || (utmMedium !== "" && !MEDIUM_VALUES.has(utmMedium))
      || typeof campaign !== "string"
      || (campaign !== "" && !CAMPAIGN_PATTERN.test(campaign))
      || typeof deepLinkSource !== "string"
      || (deepLinkSource !== "" && !SOURCE_VALUES.has(deepLinkSource))
    ) return null;
    return ownRecord({
      source,
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: campaign,
      deep_link_source: deepLinkSource,
    });
  } catch {
    return null;
  }
}

export function readAttribution(locationHref, storage) {
  const stored = safeStorageRead(storage, TELEMETRY_STORAGE_KEY);
  if (stored) {
    try {
      const parsed = validatedAttribution(JSON.parse(stored));
      if (parsed) return parsed;
    } catch {
      // Replace malformed local state with a safe first-touch value.
    }
  }

  let url;
  try {
    url = new URL(locationHref, "https://eyo.invalid/");
  } catch {
    url = new URL("https://eyo.invalid/");
  }
  const source = {
    source: safeSourceToken(url.searchParams.get("source"), SOURCE_VALUES),
    utm_source: safeSourceToken(url.searchParams.get("utm_source"), SOURCE_VALUES),
    utm_medium: safeSourceToken(url.searchParams.get("utm_medium"), MEDIUM_VALUES),
    utm_campaign: opaqueCampaignToken(url.searchParams.get("utm_campaign")),
    deep_link_source: safeSourceToken(
      url.searchParams.get("deep_link_source"),
      SOURCE_VALUES,
    ),
  };
  source.source ||= source.utm_source || source.deep_link_source || "direct";
  const validated = validatedAttribution(source)
    || ownRecord({
      source: "direct",
      utm_source: "",
      utm_medium: "",
      utm_campaign: "",
      deep_link_source: "",
    });
  safeStorageWrite(storage, TELEMETRY_STORAGE_KEY, JSON.stringify(validated));
  return validated;
}

function sessionIdFromRandom(value) {
  const input = typeof value === "string" ? value : "";
  const seeds = [2166136261, 2654435761, 2246822519, 3266489917];
  const digest = seeds.map((seed, index) => {
    let hash = seed;
    for (const character of `${index}:${input}`) {
      hash ^= character.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }).join("");
  return `s_${digest}`;
}

function getSessionId(storage, randomId) {
  const stored = safeStorageRead(storage, TELEMETRY_SESSION_KEY);
  if (typeof stored === "string" && SESSION_ID_PATTERN.test(stored)) return stored;
  let randomValue = "";
  try {
    randomValue = randomId();
  } catch {
    // A bounded anonymous identifier is still generated without blocking UX.
  }
  const sessionId = sessionIdFromRandom(randomValue);
  safeStorageWrite(storage, TELEMETRY_SESSION_KEY, sessionId);
  return sessionId;
}

function validateProperties(eventName, properties = {}) {
  try {
    if (
      typeof eventName !== "string"
      || !Object.hasOwn(EVENT_DICTIONARY, eventName)
      || !properties
      || typeof properties !== "object"
      || Array.isArray(properties)
    ) return null;
    const contract = EVENT_DICTIONARY[eventName];
    const suppliedKeys = Object.keys(properties);
    const requiredKeys = Object.keys(contract);
    if (
      suppliedKeys.length !== requiredKeys.length
      || suppliedKeys.some((key) => !Object.hasOwn(contract, key))
    ) return null;

    const safe = {};
    for (const [key, allowedValues] of Object.entries(contract)) {
      if (!Object.hasOwn(properties, key)) return null;
      const value = properties[key];
      if (!allowedValues.includes(value)) return null;
      safe[key] = value;
    }
    return safe;
  } catch {
    return null;
  }
}

export function createLandingTelemetry({
  locationHref,
  storage,
  releaseSha,
  viewportWidth,
  sink,
  now = () => new Date().toISOString(),
  randomId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
  duplicateWindowMs = 800,
}) {
  const source = readAttribution(locationHref, storage);
  const anonymousSessionId = getSessionId(storage, randomId);
  const recentlySent = new Map();

  function track(eventName, properties = {}) {
    const safeProperties = validateProperties(eventName, properties);
    const safeSource = validatedAttribution(source);
    if (!safeProperties || !safeSource) return false;
    const timestamp = now();
    const signature = `${eventName}:${JSON.stringify(safeProperties)}`;
    const timestampMs = Date.parse(timestamp);
    const previous = recentlySent.get(signature);
    if (previous !== undefined && timestampMs - previous < duplicateWindowMs) {
      return false;
    }

    const event = Object.freeze({
      schema_version: TELEMETRY_SCHEMA_VERSION,
      event_id: `e_${sanitizeSourceValue(randomId(), "anonymous")}`.slice(0, 40),
      event_name: eventName,
      timestamp,
      anonymous_session_id: anonymousSessionId,
      source: safeSource,
      page_release_sha: String(releaseSha || "unknown").slice(0, 64),
      viewport_class: viewportClass(viewportWidth()),
      properties: Object.freeze(safeProperties),
    });
    recentlySent.set(signature, timestampMs);

    try {
      const result = sink?.(event);
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {
      // Telemetry failure is deliberately non-blocking.
    }
    return true;
  }

  return Object.freeze({
    track,
    source,
    anonymousSessionId,
  });
}
