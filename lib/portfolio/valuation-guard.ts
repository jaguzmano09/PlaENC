// Dated valuations must never replace a newer stored value. A provider cut can
// lag the balance a member already reconciled, so the client keeps the newer
// value and waits for a later cut. Equal dates do not justify a rewrite.
export function keepsNewerValuation(
  existingValuedAt: string | null | undefined,
  sourceDate: string | null | undefined,
) {
  if (!existingValuedAt || !sourceDate) return false
  const existing = Date.parse(existingValuedAt)
  const incoming = Date.parse(sourceDate)
  return Number.isFinite(existing) && Number.isFinite(incoming) && existing >= incoming
}
