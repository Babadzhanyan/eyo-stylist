export const DIAGNOSTIC_SCHEMA_VERSION = "DiagnosticAnnotationArtifact@1.0";
export const DIAGNOSTIC_FIXTURE_VERSION = "EYO-DiagnosticDemoFixture@1.0";

const ALLOWED_CATEGORIES = new Set([
  "color_contrast",
  "fit_scale",
  "proportion_composition",
  "hair",
  "styling",
]);
const ALLOWED_EFFECTS = new Set(["supports_goal", "limits_goal", "neutral"]);
const PROHIBITED_CLAIMS = [
  /(?:диагноз|заболеван\w*|болезн\w*|лечени\w*|гормон\w*)/iu,
  /(?:красив\w*|некрасив\w*|привлекательн\w*)/iu,
  /(?:омолод\w*|омолаж\w*|старше|старее|старит|старени\w*|молод\w*|возраст\w*)/iu,
  /(?:этнич\w*|национальност\w*|раса|расов\w*)/iu,
  /(?:характер\w*|личност\w*|темперамент\w*)/iu,
  /(?:ориентаци\w*|гетеросексуал\w*|гомосексуал\w*|бисексуал\w*)/iu,
  /(?:маскулин\w*|мужественн\w*|женственн\w*|феминин\w*)/iu,
  /(?:толст\w*|худ\w*|недостат\w*|проблемн\w+\s+зон\w*)/iu,
  /(?:тип\s+фигур\w*|тип\s+лиц\w*|идеальн\w+\s+пропорц\w*|\bbody\s*type\b)/iu,
  /(?:скрыть|исправить|скорректировать)\s+(?:живот|б[её]дра|фигур\w*)/iu,
];

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isSha256(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

function isBoundedNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isBoundedString(value, minLength, maxLength) {
  return (
    typeof value === "string" &&
    value.trim().length >= minLength &&
    value.trim().length <= maxLength
  );
}

function hasExactKeys(value, allowedKeys) {
  return Object.keys(value).every((key) => allowedKeys.has(key));
}

function utf8(value) {
  return new TextEncoder().encode(value);
}

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(value) {
  const bytes = typeof value === "string" ? utf8(value) : value;
  return bytesToHex(await crypto.subtle.digest("SHA-256", bytes));
}

function validateRegion(region, anchor) {
  if (region === null) return true;
  if (!isRecord(region) || !hasExactKeys(region, new Set(["x", "y", "width", "height"]))) {
    return false;
  }
  const { x, y, width, height } = region;
  if (![x, y, width, height].every(isBoundedNumber) || width <= 0 || height <= 0) {
    return false;
  }
  if (x + width > 1 || y + height > 1) return false;
  return (
    x <= anchor.x &&
    anchor.x <= x + width &&
    y <= anchor.y &&
    anchor.y <= y + height
  );
}

function containsForbiddenInference(annotation) {
  const content = [
    ...annotation.observed_evidence,
    annotation.explanation,
    annotation.safe_action,
  ].join("\n");
  return PROHIBITED_CLAIMS.some((pattern) => pattern.test(content));
}

function assertsUnprovidedGarmentSize(annotation) {
  if (annotation.category !== "fit_scale") return false;
  const content = [
    annotation.goal_text,
    ...annotation.observed_evidence,
    annotation.explanation,
    annotation.safe_action,
  ].join("\n");
  return /(?:фактическ\w*\s+размер|размер\s*(?:xxs|xs|s|m|l|xl|xxl|\d{2,3})(?![\p{L}\p{N}]))/iu.test(content);
}

function validateArtifactShape(annotation) {
  const keys = new Set([
    "schema_version",
    "annotation_id",
    "case_id",
    "photo_id",
    "photo_sha256",
    "goal_id",
    "goal_text",
    "goal_sha256",
    "anchor",
    "region",
    "category",
    "observed_evidence",
    "effect",
    "explanation",
    "safe_action",
    "confidence",
    "confounders",
  ]);
  if (!isRecord(annotation) || !hasExactKeys(annotation, keys) || Object.keys(annotation).length !== keys.size) {
    return false;
  }
  if (annotation.schema_version !== DIAGNOSTIC_SCHEMA_VERSION) return false;
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(annotation.annotation_id)) return false;
  if (!isBoundedString(annotation.case_id, 1, 128)) return false;
  if (!isBoundedString(annotation.photo_id, 1, 256)) return false;
  if (!isBoundedString(annotation.goal_id, 1, 128)) return false;
  if (!isBoundedString(annotation.goal_text, 3, 500)) return false;
  if (!isSha256(annotation.photo_sha256) || !isSha256(annotation.goal_sha256)) return false;
  if (!isRecord(annotation.anchor) || !hasExactKeys(annotation.anchor, new Set(["x", "y"]))) return false;
  if (!isBoundedNumber(annotation.anchor.x) || !isBoundedNumber(annotation.anchor.y)) return false;
  if (!validateRegion(annotation.region, annotation.anchor)) return false;
  if (!ALLOWED_CATEGORIES.has(annotation.category) || !ALLOWED_EFFECTS.has(annotation.effect)) return false;
  if (!Array.isArray(annotation.observed_evidence) || annotation.observed_evidence.length < 1 || annotation.observed_evidence.length > 8) return false;
  if (!annotation.observed_evidence.every((item) => typeof item === "string" && item.trim())) return false;
  if (!isBoundedString(annotation.explanation, 5, 800)) return false;
  if (!isBoundedString(annotation.safe_action, 5, 500)) return false;
  if (!Number.isInteger(annotation.confidence) || annotation.confidence < 0 || annotation.confidence > 100) return false;
  if (!Array.isArray(annotation.confounders) || annotation.confounders.length > 8) return false;
  if (!annotation.confounders.every((item) => typeof item === "string")) return false;
  if (containsForbiddenInference(annotation)) return false;
  if (assertsUnprovidedGarmentSize(annotation)) return false;
  if (["color_contrast", "hair"].includes(annotation.category) && annotation.confounders.length < 1) return false;
  if (annotation.confidence < 40 && (annotation.effect !== "neutral" || annotation.confounders.length < 2)) return false;
  return true;
}

export async function validateDiagnosticFixture(fixture, bindings, photoDigests) {
  if (
    !isRecord(fixture) ||
    fixture.fixture_version !== DIAGNOSTIC_FIXTURE_VERSION ||
    fixture.evidence_class !== "demo" ||
    !Array.isArray(fixture.artifacts)
  ) {
    return new Map();
  }

  const grouped = new Map();
  for (const annotation of fixture.artifacts) {
    if (!validateArtifactShape(annotation)) {
      if (isRecord(annotation) && typeof annotation.case_id === "string") {
        grouped.set(annotation.case_id, null);
      }
      continue;
    }
    const binding = bindings[annotation.case_id];
    if (
      !binding ||
      annotation.photo_id !== binding.photoId ||
      annotation.goal_id !== binding.goalId ||
      annotation.goal_text !== binding.goalText ||
      annotation.photo_sha256 !== photoDigests[annotation.photo_id] ||
      annotation.goal_sha256 !== await sha256Hex(annotation.goal_text)
    ) {
      grouped.set(annotation.case_id, null);
      continue;
    }
    if (grouped.get(annotation.case_id) === null) continue;
    const current = grouped.get(annotation.case_id) || [];
    current.push(Object.freeze({ ...annotation }));
    grouped.set(annotation.case_id, current);
  }

  const valid = new Map();
  for (const [caseId, binding] of Object.entries(bindings)) {
    const annotations = grouped.get(caseId);
    if (
      annotations?.length === 3 &&
      new Set(annotations.map(({ annotation_id }) => annotation_id)).size === annotations.length &&
      annotations.every(({ case_id, photo_id, goal_id }) =>
        case_id === caseId &&
        photo_id === binding.photoId &&
        goal_id === binding.goalId
      )
    ) {
      valid.set(caseId, Object.freeze(annotations));
    }
  }
  return valid;
}

export async function loadDiagnosticFixtures(fixture, bindings) {
  try {
    const photoIds = [...new Set(Object.values(bindings).map(({ photoId }) => photoId))];
    const digestEntries = await Promise.all(photoIds.map(async (photoId) => {
      const photoResponse = await fetch(photoId, { cache: "force-cache" });
      if (!photoResponse.ok) throw new Error("photo unavailable");
      return [photoId, await sha256Hex(await photoResponse.arrayBuffer())];
    }));
    return validateDiagnosticFixture(fixture, bindings, Object.fromEntries(digestEntries));
  } catch {
    return new Map();
  }
}
