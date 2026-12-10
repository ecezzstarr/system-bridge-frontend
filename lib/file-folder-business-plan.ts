export const PLAN_WEEKS_PER_MONTH = 4
export const PLAN_MAX_USD = 1_000_000_000
export const PLAN_MAX_UNITS = 10_000

const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function formatPreviewUsd(amount: number) {
  return usdFormatter.format(amount)
}

export function previewUsdFromTrx(amountTrx: number, rate: unknown): number | null {
  if (!Number.isFinite(amountTrx) || amountTrx <= 0 ||
    typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null
  const amountUsd = Math.round(amountTrx * rate * 100) / 100
  return amountUsd > 0 && amountUsd <= PLAN_MAX_USD ? amountUsd : null
}

export function readPlanNumber(value: string, kind: 'money' | 'units', optional = false): number | null {
  if (optional && value === '') return 0
  if (!(kind === 'money' ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(value)) return null
  const amount = Number(value)
  return amount <= (kind === 'money' ? PLAN_MAX_USD : PLAN_MAX_UNITS) ? amount : null
}

export function projectFolderBusiness(input: {
  capacity: number
  makingCost: number
  sellingPrice: number
  fulfilmentPerSale: number
  paidOrders: readonly [number, number]
  monthlyExpenses: number
  monthlyFlame: number
  extras: number
  folderCost: number | null
}) {
  const cents = (usd: number) => Math.round(usd * 100)
  const price = cents(input.sellingPrice)
  const variable = cents(input.makingCost) + cents(input.fulfilmentPerSale)
  const recurring = cents(input.monthlyExpenses) + cents(input.monthlyFlame)
  const oneOff = input.folderCost === null ? null : cents(input.folderCost) + cents(input.extras)
  const capacity = input.capacity * PLAN_WEEKS_PER_MONTH
  if (input.paidOrders.some(n => n > capacity)) return { status: 'over-capacity' } as const
  const months = input.paidOrders.map(orders => ({
    orders,
    revenue: price * orders / 100,
    expenses: (variable * orders + recurring) / 100,
    operating: ((price - variable) * orders - recurring) / 100,
  }))
  const twoMonthOperating = (price - variable) * (input.paidOrders[0] + input.paidOrders[1]) - 2 * recurring

  return {
    status: 'ok',
    months,
    perSale: (price - variable) / 100,
    operating: twoMonthOperating / 100,
    setup: oneOff === null ? null : oneOff / 100,
    firstMonthOutlay: oneOff === null ? null : (oneOff + variable * input.paidOrders[0] + recurring) / 100,
    afterSetup: oneOff === null ? null : (twoMonthOperating - oneOff) / 100,
    noSalesAfterSetup: oneOff === null ? null : -(oneOff + 2 * recurring) / 100,
    breakEven: oneOff === null ? null :
      oneOff + 2 * recurring === 0 ? 0 :
      price <= variable ? null : Math.ceil((oneOff + 2 * recurring) / (price - variable)),
    twoMonthCapacity: capacity * 2,
  } as const
}
