export const TELEMETRY_SCHEMA_VERSION = "1.1";
export const TELEMETRY_STORAGE_KEY = "eyo_landing_attribution_v1";
export const TELEMETRY_SESSION_KEY = "eyo_landing_session_v1";

export const EVENT_DICTIONARY = Object.freeze({
  landing_view: Object.freeze({}),
  audience_selection: Object.freeze({
    audience: ["female", "male"],
    origin: ["default", "query", "stored", "pointer", "keyboard"],
  }),
  male_beta_gate: Object.freeze({
    placement: ["hero", "offer"],
    trigger: ["pointer", "keyboard"],
  }),
  cta_primary: Object.freeze({
    placement: ["hero", "journey", "result", "offer", "weekly"],
    trigger: ["pointer", "keyboard"],
  }),
  cta_secondary: Object.freeze({
    placement: ["hero_result", "process_result"],
    trigger: ["pointer", "keyboard"],
  }),
  journey_stage_exposure: Object.freeze({
    stage: [1, 2, 3],
  }),
  journey_stage_change: Object.freeze({
    from_stage: [1, 2, 3],
    to_stage: [1, 2, 3],
    trigger: ["scroll", "pointer", "keyboard"],
  }),
  photo_flow_open: Object.freeze({
    placement: ["hero", "journey", "result", "offer", "diy", "trust"],
    trigger: ["pointer", "keyboard"],
  }),
  case_selection: Object.freeze({
    case_id: ["own-style", "going-out", "new-hair", "black-only", "fresh", "references"],
    trigger: ["pointer", "keyboard"],
  }),
  outbound_handoff: Object.freeze({
    destination: ["telegram_bot"],
    trigger: ["pointer", "keyboard"],
  }),
});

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
]);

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

export function readAttribution(locationHref, storage) {
  const stored = safeStorageRead(storage, TELEMETRY_STORAGE_KEY);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      return Object.fromEntries(
        SOURCE_KEYS.map((key) => [key, sanitizeSourceValue(parsed[key])]),
      );
    } catch {
      // Replace malformed local state with a safe first-touch value.
    }
  }

  const url = new URL(locationHref, "https://eyo.invalid/");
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
  safeStorageWrite(storage, TELEMETRY_STORAGE_KEY, JSON.stringify(source));
  return source;
}

function getSessionId(storage, randomId) {
  const stored = sanitizeSourceValue(
    safeStorageRead(storage, TELEMETRY_SESSION_KEY),
  );
  if (stored) return stored;
  const sessionId = `s_${sanitizeSourceValue(randomId(), "anonymous")}`.slice(0, 40);
  safeStorageWrite(storage, TELEMETRY_SESSION_KEY, sessionId);
  return sessionId;
}

function validateProperties(eventName, properties = {}) {
  const contract = EVENT_DICTIONARY[eventName];
  if (!contract || !properties || Array.isArray(properties)) return null;
  const suppliedKeys = Object.keys(properties);
  const requiredKeys = Object.keys(contract);
  if (
    suppliedKeys.length !== requiredKeys.length
    || suppliedKeys.some((key) => !(key in contract))
  ) return null;

  const safe = {};
  for (const [key, allowedValues] of Object.entries(contract)) {
    if (!(key in properties)) continue;
    if (!allowedValues.includes(properties[key])) return null;
    safe[key] = properties[key];
  }
  return safe;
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
    if (!safeProperties) return false;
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
      source,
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

  function telegramHandoffUrl(baseUrl) {
    const url = new URL(baseUrl);
    url.search = "";
    url.searchParams.set("start", "site");
    return url.toString();
  }

  return Object.freeze({
    track,
    source,
    anonymousSessionId,
    telegramHandoffUrl,
  });
}
