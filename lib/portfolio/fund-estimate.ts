export function preserveEstimatedFundUnits(input: {
  sameIdentity: boolean
  previousEstimated: boolean
  previousKey: string | null
  nextKey: string | null
  confirmedNewUnits: boolean
}): boolean {
  return input.sameIdentity && input.previousEstimated && !input.confirmedNewUnits
    && input.nextKey !== null && input.nextKey === input.previousKey && input.nextKey.startsWith('sfc:')
}
