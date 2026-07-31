export const PROOF_BINDINGS_VERSION = "EYO-ProofBindings@1.0";

function binding(source, targets) {
  return Object.freeze({
    source,
    targets: Object.freeze(targets),
  });
}

// This pins the accepted local case/photo relationships. It is not a rights
// receipt and must not be used as one.
export const acceptedProofBindings = Object.freeze({
  "own-style": binding(
    "./imgs/case-curvy-studio-a.jpg",
    [
      "./imgs/case-curvy-studio-soft.jpg",
      "./imgs/case-curvy-studio-fashion-v10.jpg",
      "./imgs/case-curvy-studio-accent.jpg",
      "./imgs/case-curvy-studio-look-04.jpg",
      "./imgs/case-curvy-studio-look-05.jpg",
      "./imgs/case-curvy-studio-look-06.jpg",
    ],
  ),
  "going-out": binding(
    "./imgs/case-redhead-porch-a.jpg",
    [
      "./imgs/case-redhead-porch-soft.jpg",
      "./imgs/case-redhead-porch-b.jpg",
      "./imgs/case-redhead-porch-accent.jpg",
      "./imgs/case-redhead-porch-look-04.jpg",
      "./imgs/case-redhead-porch-look-05.jpg",
      "./imgs/case-redhead-porch-look-06.jpg",
    ],
  ),
  "new-hair": binding(
    "./imgs/case-blonde-short-a.jpg",
    [
      "./imgs/case-blonde-short-soft.jpg",
      "./imgs/case-blonde-short-b.jpg",
      "./imgs/case-blonde-short-accent.jpg",
      "./imgs/case-blonde-short-look-04.jpg",
      "./imgs/case-blonde-short-look-05.jpg",
      "./imgs/case-blonde-short-look-06.jpg",
    ],
  ),
  "black-only": binding(
    "./imgs/case-blonde-studio-a.jpg",
    [
      "./imgs/case-blonde-studio-soft.jpg",
      "./imgs/case-blonde-studio-b.jpg",
      "./imgs/case-blonde-studio-accent.jpg",
      "./imgs/case-blonde-studio-look-04.jpg",
      "./imgs/case-blonde-studio-look-05.jpg",
      "./imgs/case-blonde-studio-look-06.jpg",
    ],
  ),
  fresh: binding(
    "./imgs/case-tattoo-summer-a.jpg",
    [
      "./imgs/case-tattoo-summer-fresh.jpg",
      "./imgs/case-tattoo-summer-polished.jpg",
      "./imgs/case-tattoo-summer-b.jpg",
      "./imgs/case-tattoo-summer-look-04.jpg",
      "./imgs/case-tattoo-summer-look-05.jpg",
      "./imgs/case-tattoo-summer-look-06.jpg",
    ],
  ),
  references: binding(
    "./imgs/stock-base-fullbody.jpg",
    [
      "./imgs/stock-direction-01.jpg",
      "./imgs/stock-direction-02.jpg",
      "./imgs/stock-direction-03.jpg",
      "./imgs/stock-base-fullbody-look-04.jpg",
      "./imgs/stock-base-fullbody-look-05.jpg",
      "./imgs/stock-base-fullbody-look-06.jpg",
    ],
  ),
});
