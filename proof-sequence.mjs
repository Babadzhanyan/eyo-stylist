export const PROOF_SEQUENCE_VERSION = "EYO-ProofSequence@1.0";
export const REQUIRED_TARGET_COUNT = 6;

function nonEmptyString(value) {
  return typeof value === "string" && Boolean(value.trim());
}

function unavailable(caseId, reason, source = "") {
  return Object.freeze({
    version: PROOF_SEQUENCE_VERSION,
    caseId,
    state: "unavailable",
    sourceState: source ? "ready" : "unavailable",
    annotationState: "unavailable",
    targetState: "unavailable",
    source,
    sourceAnnotations: Object.freeze([]),
    targets: Object.freeze([]),
    reason,
  });
}

export function normalizeProofLookIndex(value, count = REQUIRED_TARGET_COUNT) {
  if (!Number.isInteger(count) || count < 1) return 0;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(count - 1, Math.max(0, Math.trunc(numeric)));
}

export function buildProofSequenceModel({
  item,
  binding,
  sourceAnnotations = [],
  goal,
} = {}) {
  const caseId = nonEmptyString(item?.id) ? item.id : "";
  if (
    !caseId
    || !binding
    || !nonEmptyString(binding.source)
    || item.source !== binding.source
  ) {
    return unavailable(caseId, "source_binding_unavailable");
  }

  const source = binding.source;
  if (
    !Array.isArray(binding.targets)
    || binding.targets.length !== REQUIRED_TARGET_COUNT
    || !binding.targets.every(nonEmptyString)
    || new Set(binding.targets).size !== REQUIRED_TARGET_COUNT
    || binding.targets.includes(source)
  ) {
    return unavailable(caseId, "target_binding_unavailable", source);
  }

  if (
    !Array.isArray(item.lookSet)
    || item.lookSet.length !== REQUIRED_TARGET_COUNT
  ) {
    return unavailable(caseId, "target_set_unavailable", source);
  }

  const targets = item.lookSet.map((look, index) => {
    if (
      !Array.isArray(look)
      || look.length !== 3
      || !look.every(nonEmptyString)
      || look[1] !== binding.targets[index]
    ) {
      return null;
    }
    return Object.freeze({
      index,
      title: look[0],
      image: look[1],
      changed: look[2],
    });
  });
  if (targets.some((target) => target === null)) {
    return unavailable(caseId, "target_set_unavailable", source);
  }

  const acceptedAnnotations = Array.isArray(sourceAnnotations)
    ? sourceAnnotations.filter((annotation) => (
        annotation?.case_id === caseId
        && annotation.photo_id === source
        && annotation.goal_id === goal?.id
        && annotation.goal_text === goal?.text
      ))
    : [];

  return Object.freeze({
    version: PROOF_SEQUENCE_VERSION,
    caseId,
    state: "ready",
    sourceState: "ready",
    annotationState: acceptedAnnotations.length === 3 ? "ready" : "unavailable",
    targetState: "ready",
    source,
    sourceAnnotations: Object.freeze(
      acceptedAnnotations.length === 3 ? [...acceptedAnnotations] : [],
    ),
    targets: Object.freeze(targets),
    reason: acceptedAnnotations.length === 3
      ? ""
      : "source_annotations_unavailable",
  });
}
