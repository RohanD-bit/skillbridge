import type { Week } from '../types'

// Fictional part-time earnings, weekly necessities and a week-two bike repair.
export const irregularIncome = [
  { income: 12000, essentials: 6000, unexpected: 0 },
  { income: 4000, essentials: 6000, unexpected: 3000 },
  { income: 15000, essentials: 6000, unexpected: 0 },
  { income: 9000, essentials: 6000, unexpected: 0 },
] as const satisfies readonly Week[]
