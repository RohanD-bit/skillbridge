import { irregularIncome } from './irregular-income'
import type { Week } from '../types'

export const scenarios: {
  topic?: 'saving' | 'budgeting' | 'credit'
  goal?: number
  title: string
  intro: string
  repair: string
  weeks: readonly Week[]
}[] = [
  {
    title: 'Irregular income',
    intro: 'Your hours at a part-time job change each week.',
    repair: 'bike repair',
    weeks: irregularIncome,
  },
  {
    title: 'Tutoring during exams',
    intro:
      'Students book extra sessions before exams, then take a break. Plan for a week without tutoring income.',
    repair: 'laptop repair',
    weeks: [
      { income: 16000, essentials: 4500, unexpected: 0 },
      { income: 9500, essentials: 4500, unexpected: 0 },
      { income: 0, essentials: 4500, unexpected: 6500 },
      { income: 8000, essentials: 4500, unexpected: 0 },
    ],
  },
  {
    title: 'Weekend delivery shifts',
    intro:
      'Your weekend pay is steady, but your transportation costs vary. Keep room for a late expense.',
    repair: 'scooter repair',
    weeks: [
      { income: 9000, essentials: 5000, unexpected: 0 },
      { income: 9000, essentials: 7000, unexpected: 0 },
      { income: 9000, essentials: 5500, unexpected: 0 },
      { income: 9000, essentials: 6500, unexpected: 9500 },
    ],
  },

  {
    title: 'First paycheck',
    intro:
      'Your employer withholds a fictional $25 from each $180 paycheck. Budget with the $155 you take home. Week 3 includes a uniform fee.',
    repair: 'uniform fee',
    weeks: schedule([155, 155, 155, 155], [110, 110, 110, 110], 3, 55),
  },
  {
    title: 'Buying your first car',
    topic: 'credit',
    intro:
      'Each week includes $65 toward a car loan, $25 for insurance and $30 for fuel. A repair adds to the cost of ownership. Only this month’s payments are modeled.',
    repair: 'car repair',
    weeks: schedule([175, 175, 155, 175], [120, 120, 120, 120], 3, 110),
  },
  {
    title: 'Credit card trap',
    topic: 'credit',
    intro:
      'A fictional $500 statement adds $10 interest at 2% for one cycle. Week 1 includes a $25 minimum payment on top of $70 essentials. Only $15 reduces the original balance. The remaining $485 is outside this cash budget. No further interest is modeled.',
    repair: 'phone repair',
    weeks: schedule([125, 100, 95, 110], [95, 70, 70, 70], 2, 65),
  },
  {
    title: 'College expenses',
    intro:
      'A $300 student loan disbursement and $100 of earnings arrive in week 1. Reserve funds for $200 books in week 2 and a $100 lab fee in week 4, plus $80 weekly living costs. The loan must be repaid later, outside this exercise.',
    repair: 'lab fee',
    weeks: schedule([400, 100, 100, 100], [80, 280, 80, 80], 4, 100),
  },
  {
    title: 'Emergency medical expense',
    topic: 'saving',
    intro:
      'Build a cash cushion while covering $70 of weekly essentials. A fictional urgent care bill arrives before the last paycheck.',
    repair: 'urgent care bill',
    weeks: schedule([125, 130, 110, 150], [70, 70, 70, 70], 3, 155),
  },
  {
    title: 'Moving into an apartment',
    intro:
      'Week 1 includes a $350 security deposit and $350 rent. Plan for another $350 rent payment in week 4. Living costs are $75 each week. The deposit stays with the landlord during this exercise.',
    repair: 'moving fee',
    weeks: schedule([850, 220, 200, 200], [775, 75, 75, 425]),
  },
  {
    title: 'Buy now, pay later',
    topic: 'credit',
    intro:
      'A $160 purchase commits you to four $40 installments. Each week includes that payment and $65 of essentials. Watch what happens when your hours drop.',
    repair: 'screen repair',
    weeks: schedule([150, 125, 65, 145], [105, 105, 105, 105], 3, 30),
  },
  {
    title: 'Saving for a laptop',
    topic: 'saving',
    goal: 20000,
    intro:
      'Aim for $200 in savings by the end of week 4 while keeping bills paid. A short deadline leaves little time to recover from investment losses. This exercise uses cash savings.',
    repair: 'charger replacement',
    weeks: schedule([130, 135, 115, 145], [70, 70, 70, 70], 2, 25),
  },
]
function schedule(
  incomes: number[],
  costs: number[],
  week = 0,
  extra = 0,
): Week[] {
  return incomes.map((income, i) => ({
    income: income * 100,
    essentials: costs[i] * 100,
    unexpected: i + 1 === week ? extra * 100 : 0,
  }))
}
