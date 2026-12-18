const movements = new Set(['buy', 'sell', 'deposit', 'withdrawal', 'dividend', 'fee'])

export function validManualActivity(input: {
  broker: string; asset: string; movement: string; date: string; today: string
  currency: string; amount: string; quantity: string; soldCost: string
}): boolean {
  const positive = (value: string, min: number) => {
    const parsed = Number(value)
    return value.trim() !== '' && Number.isFinite(parsed) && parsed >= min && parsed < 1e14
  }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? new Date(`${input.date}T00:00:00Z`) : null
  return input.broker.length > 0 && input.broker.length <= 100
    && input.asset.length > 0 && input.asset.length <= 120
    && movements.has(input.movement) && /^[A-Z]{3,5}$/.test(input.currency)
    && date !== null && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === input.date
    && input.date >= '1900-01-01' && input.date <= input.today
    && positive(input.amount, 0.000001)
    && (!input.quantity || (['buy', 'sell'].includes(input.movement) && positive(input.quantity, 0.0000000001)))
    && (!input.soldCost || (input.movement === 'sell' && positive(input.soldCost, 0.000001)))
}
