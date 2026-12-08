export const PLAN_WEEKS_PER_MONTH = 4
export const PLAN_MAX_NAIRA = 1_000_000_000
export const PLAN_MAX_UNITS = 10_000

export function readPlanNumber(value: string, kind: 'money' | 'units', optional = false): number | null {
  if (optional && value === '') return 0
  if (!(kind === 'money' ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(value)) return null
  const amount = Number(value)
  return amount <= (kind === 'money' ? PLAN_MAX_NAIRA : PLAN_MAX_UNITS) ? amount : null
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
  const kobo = (naira: number) => Math.round(naira * 100)
  const price = kobo(input.sellingPrice)
  const variable = kobo(input.makingCost) + kobo(input.fulfilmentPerSale)
  const recurring = kobo(input.monthlyExpenses) + kobo(input.monthlyFlame)
  const oneOff = input.folderCost === null ? null : kobo(input.folderCost) + kobo(input.extras)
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
