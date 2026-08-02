export const AUDIENCE_STORAGE_KEY = "eyo_landing_audience_v2";
export const AUDIENCE_PREFERENCE_VERSION = "EyoAudiencePreference@1.0";
export const DEFAULT_AUDIENCE = "female";
export const AUDIENCE_VALUES = Object.freeze(["female", "male"]);
export const AUDIENCE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const AUDIENCE_SET = new Set(AUDIENCE_VALUES);
const PREFERENCE_KEYS = Object.freeze([
  "schema_version",
  "audience",
  "revision",
  "issued_at",
  "expires_at",
]);

function defaultResult(origin = "default") {
  return Object.freeze({
    audience: DEFAULT_AUDIENCE,
    origin,
    revision: 0,
  });
}

function exactRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  try {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const supplied = Object.keys(value).sort();
    const expected = [...PREFERENCE_KEYS].sort();
    return supplied.length === expected.length
      && supplied.every((key, index) => key === expected[index]);
  } catch {
    return false;
  }
}

function safeStorageRead(storage) {
  try {
    const value = storage?.getItem(AUDIENCE_STORAGE_KEY);
    return Object.freeze({ status: value === null ? "absent" : "present", value });
  } catch {
    return Object.freeze({ status: "blocked", value: null });
  }
}

function safeStorageWrite(storage, value) {
  try {
    storage?.setItem(AUDIENCE_STORAGE_KEY, value);
    return Boolean(storage);
  } catch {
    return false;
  }
}

export function normalizeAudience(value) {
  if (typeof value !== "string") return "";
  const normalized = value.trim().toLowerCase();
  return AUDIENCE_SET.has(normalized) ? normalized : "";
}

export function createAudiencePreference(value, {
  now = Date.now(),
  revision = Math.max(1, Math.floor(now)),
} = {}) {
  const audience = normalizeAudience(value);
  if (
    !audience
    || !Number.isSafeInteger(now)
    || !Number.isSafeInteger(revision)
    || revision < 1
  ) return null;
  return Object.freeze({
    schema_version: AUDIENCE_PREFERENCE_VERSION,
    audience,
    revision,
    issued_at: new Date(now).toISOString(),
    expires_at: new Date(now + AUDIENCE_MAX_AGE_MS).toISOString(),
  });
}

export function parseAudiencePreference(rawValue, { now = Date.now() } = {}) {
  if (typeof rawValue !== "string" || !rawValue || !Number.isSafeInteger(now)) {
    return null;
  }
  try {
    const parsed = JSON.parse(rawValue);
    if (!exactRecord(parsed)) return null;
    const audience = normalizeAudience(parsed.audience);
    const issuedAt = Date.parse(parsed.issued_at);
    const expiresAt = Date.parse(parsed.expires_at);
    if (
      parsed.schema_version !== AUDIENCE_PREFERENCE_VERSION
      || !audience
      || !Number.isSafeInteger(parsed.revision)
      || parsed.revision < 1
      || !Number.isFinite(issuedAt)
      || !Number.isFinite(expiresAt)
      || issuedAt > now
      || expiresAt <= now
      || expiresAt <= issuedAt
      || expiresAt - issuedAt !== AUDIENCE_MAX_AGE_MS
    ) return null;
    return Object.freeze({ audience, revision: parsed.revision });
  } catch {
    return null;
  }
}

export function resolveAudience(
  locationHref,
  sessionStorage,
  localStorage,
  { now = Date.now() } = {},
) {
  try {
    const url = new URL(locationHref, "https://eyo.invalid/");
    if (url.searchParams.has("audience")) {
      const queryAudience = normalizeAudience(url.searchParams.get("audience"));
      return queryAudience
        ? Object.freeze({ audience: queryAudience, origin: "query", revision: 0 })
        : defaultResult("default");
    }
  } catch {
    return defaultResult("default");
  }

  for (const [storage, origin] of [
    [sessionStorage, "session"],
    [localStorage, "local"],
  ]) {
    const stored = safeStorageRead(storage);
    if (stored.status === "blocked") return defaultResult("default");
    if (stored.status === "absent") continue;
    const preference = parseAudiencePreference(stored.value, { now });
    return preference
      ? Object.freeze({ ...preference, origin })
      : defaultResult("default");
  }
  return defaultResult("default");
}

export function persistAudience(
  sessionStorage,
  localStorage,
  value,
  options = {},
) {
  const preference = createAudiencePreference(value, options);
  if (!preference) {
    return Object.freeze({ session: false, local: false, preference: null });
  }
  const serialized = JSON.stringify(preference);
  return Object.freeze({
    session: safeStorageWrite(sessionStorage, serialized),
    local: safeStorageWrite(localStorage, serialized),
    preference,
  });
}

export function audienceFromStorageEvent(
  event,
  { now = Date.now(), minimumRevision = 0, expectedStorage = null } = {},
) {
  try {
    if (
      !event
      || !expectedStorage
      || event.storageArea !== expectedStorage
      || event.key !== AUDIENCE_STORAGE_KEY
      || typeof event.newValue !== "string"
      || !Number.isSafeInteger(minimumRevision)
    ) return null;
    const preference = parseAudiencePreference(event.newValue, { now });
    if (!preference || preference.revision <= minimumRevision) return null;
    return preference;
  } catch {
    return null;
  }
}

export function audienceUrl(locationHref, value) {
  const audience = normalizeAudience(value) || DEFAULT_AUDIENCE;
  const url = new URL(locationHref, "https://eyo.invalid/");
  url.searchParams.set("audience", audience);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function audienceTelegramUrl(baseUrl, value) {
  const audience = normalizeAudience(value);
  if (!audience || typeof baseUrl !== "string") return "";
  try {
    const url = new URL(baseUrl);
    const exactBase = url.protocol === "https:"
      && url.hostname === "t.me"
      && url.pathname === "/eyostylist_bot"
      && url.search === "?start=site"
      && !url.hash
      && !url.username
      && !url.password;
    if (!exactBase) return "";
    url.searchParams.set("start", `site_${audience}`);
    return url.toString();
  } catch {
    return "";
  }
}
