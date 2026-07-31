export const AUDIENCE_STORAGE_KEY = "eyo_landing_audience_v1";
export const DEFAULT_AUDIENCE = "female";
export const AUDIENCE_VALUES = Object.freeze(["female", "male"]);

function safeStorageRead(storage) {
  try {
    return storage?.getItem(AUDIENCE_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function normalizeAudience(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return AUDIENCE_VALUES.includes(normalized) ? normalized : "";
}

export function resolveAudience(locationHref, storage) {
  let queryAudience = "";
  try {
    const url = new URL(locationHref, "https://eyo.invalid/");
    queryAudience = normalizeAudience(url.searchParams.get("audience"));
  } catch {
    // A malformed URL must not block the default experience.
  }

  if (queryAudience) {
    return Object.freeze({ audience: queryAudience, origin: "query" });
  }

  const storedAudience = normalizeAudience(safeStorageRead(storage));
  if (storedAudience) {
    return Object.freeze({ audience: storedAudience, origin: "stored" });
  }

  return Object.freeze({ audience: DEFAULT_AUDIENCE, origin: "default" });
}

export function persistAudience(storage, value) {
  const audience = normalizeAudience(value);
  if (!audience) return false;
  try {
    storage?.setItem(AUDIENCE_STORAGE_KEY, audience);
    return true;
  } catch {
    return false;
  }
}

export function audienceUrl(locationHref, value) {
  const audience = normalizeAudience(value) || DEFAULT_AUDIENCE;
  const url = new URL(locationHref, "https://eyo.invalid/");
  url.searchParams.set("audience", audience);
  return `${url.pathname}${url.search}${url.hash}`;
}
