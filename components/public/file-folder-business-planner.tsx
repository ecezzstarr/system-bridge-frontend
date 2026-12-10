'use client'

import { useState } from 'react'
import { formatPreviewUsd, PLAN_WEEKS_PER_MONTH, projectFolderBusiness, readPlanNumber } from '@/lib/file-folder-business-plan'

const fields = [
  ['capacity', 'Weekly production capacity', 'units', false, 'How many you can finish without missing existing orders.'],
  ['makingCost', 'Cost to make one product (USD)', 'money', false, 'Include materials and pay for your own labour.'],
  ['sellingPrice', 'Selling price per product (USD)', 'money', false, 'What the customer pays for the product.'],
  ['monthOne', 'Month 1 paid orders', 'units', false, 'Use completed, paid orders you think you can fulfil.'],
  ['monthTwo', 'Month 2 paid orders', 'units', false, 'Do not count enquiries as sales.'],
  ['fulfilment', 'Extra cost per sale (USD)', 'money', true, 'Packaging, payment fees, commission or delivery you pay.'],
  ['monthly', 'Other monthly expenses (USD)', 'money', true, 'For example, data, promotion or an outlet fee.'],
  ['flame', 'Monthly prepaid Flame budget (USD)', 'money', true, 'Enter what you plan to spend, if needed.'],
  ['extras', 'Optional one-time parts and speed boosts (USD)', 'money', true, 'Leave at zero unless you know which extras you need.'],
  ['folder', 'Your File Folder budget (USD)', 'money', true, 'Enter your USD budget. If blank, the planner uses the starting USD estimate when available.'],
] as const

type Field = typeof fields[number][0]
const units = new Intl.NumberFormat('en-US')
const initial = Object.fromEntries(fields.map(([id]) => [id, ''])) as Record<Field, string>
const example: Record<Field, string> = {
  capacity: '8', makingCost: '6.00', sellingPrice: '9.00', monthOne: '12', monthTwo: '20',
  fulfilment: '0.50', monthly: '4.00', flame: '3.50', extras: '0', folder: '',
}

const models = {
  maker: {
    label: 'Make and sell',
    one: 'product', many: 'products',
    note: 'Start with one item you make to order, such as a bag or a baked product. Set aside cash separately if you make stock before orders come in.',
    capacity: ['Weekly production capacity', 'How many you can finish without missing existing orders.'],
    cost: ['Cost to make one bag (USD)', 'Include materials and pay for your own labour.'],
    selling: 'Selling price per bag (USD)',
    example,
  },
  resale: {
    label: 'Buy and resell',
    one: 'item', many: 'items',
    note: 'Start with one product you buy from a supplier. The projection expenses the units you sell. Budget separately for cash tied up in extra inventory, slow sales and unsold stock.',
    capacity: ['Weekly stock available to sell', 'Use the stock you can reliably buy, store and deliver each week.'],
    cost: ['Landed cost per item (USD)', 'Include supplier price, inbound transport and duties, if applicable.'],
    selling: 'Resale price per item (USD)',
    example: { ...example, capacity: '15', makingCost: '3.00', sellingPrice: '5.00', monthOne: '18', monthTwo: '30', monthly: '6.00', flame: '2.00' },
  },
  service: {
    label: 'Provide a service',
    one: 'job', many: 'jobs',
    note: 'Start with one service or package, such as repairs, tailoring or a design job. Use paid, completed jobs. Exclude quotes, cancellations and unpaid invoices.',
    capacity: ['Weekly service capacity', 'Count the jobs you can complete with your available time and staff.'],
    cost: ['Direct cost per job (USD)', 'Include labour, materials and subcontractors for one completed job.'],
    selling: 'Price charged per job (USD)',
    example: { ...example, capacity: '6', makingCost: '3.50', sellingPrice: '11.00', monthOne: '8', monthTwo: '12', fulfilment: '0.75' },
  },
} as const

type Model = keyof typeof models

export function FileFolderBusinessPlanner({ standardUsd }: { standardUsd: number | null }) {
  const [model, setModel] = useState<Model>('maker')
  const business = models[model]
  const [inputs, setInputs] = useState(initial)
  const [sample, setSample] = useState(false)
  const parsed = Object.fromEntries(fields.map(([key, , kind, optional]) =>
    [key, readPlanNumber(inputs[key], kind, optional && key !== 'folder')])) as Record<Field, number | null>
  // Blank Folder cost means unknown unless a current preview estimate is available.
  const folderCost = inputs.folder === '' ? standardUsd : parsed.folder && parsed.folder > 0 ? parsed.folder : null
  const invalid = fields.some(([key]) => inputs[key] !== '' && (parsed[key] === null || (key === 'folder' && parsed[key] === 0)))
  const result = invalid || fields.some(([key, , , optional]) => !optional && parsed[key] === null) ? null :
    projectFolderBusiness({
      capacity: parsed.capacity!, makingCost: parsed.makingCost!, sellingPrice: parsed.sellingPrice!,
      paidOrders: [parsed.monthOne!, parsed.monthTwo!], fulfilmentPerSale: parsed.fulfilment!,
      monthlyExpenses: parsed.monthly!, monthlyFlame: parsed.flame!, extras: parsed.extras!, folderCost,
    })

  return (
    <section id="plan" className="scroll-mt-6 border-t border-stone-300 py-8" aria-labelledby="plan-heading">
      <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">Standard · Business planner</p>
      <h3 id="plan-heading" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Run your numbers before you pay</h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-700">
        Choose the model closest to how you earn. Enter all costs and prices in USD, even if you pay an expense in another currency. Test one offer across two four-week months. Your figures stay on this page and are not submitted to Weave.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Business model">
        {(Object.keys(models) as Model[]).map(key => (
          <button key={key} type="button" aria-pressed={model === key}
            onClick={() => { if (model !== key) { setModel(key); setInputs(initial); setSample(false) } }}
            className="min-h-11 rounded-lg border border-stone-400 px-3 text-sm font-bold hover:bg-white aria-pressed:border-emerald-800 aria-pressed:bg-[#e3ede5]">
            {models[key].label}
          </button>
        ))}
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-700">{business.note} Changing the model clears your inputs.</p>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => { setInputs(business.example); setSample(true) }} className="min-h-11 rounded-lg border border-stone-400 px-3 text-sm font-bold hover:bg-white">Try sample numbers</button>
        <button type="button" onClick={() => { setInputs(initial); setSample(false) }} className="min-h-11 rounded-lg px-3 text-sm font-bold underline">Clear inputs</button>
      </div>
      {sample && <p className="mt-2 text-sm text-stone-700">Sample values for illustration only. Replace them with your actual costs, capacity and expected sales.</p>}
      <p className="mt-2 text-sm text-stone-700">
        {standardUsd !== null ? `Standard starts at about ${formatPreviewUsd(standardUsd)} USD. Use your own budget if you are considering a different amount.`
          : 'If no USD estimate is shown, enter your own File Folder budget to include setup.'}
      </p>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_.9fr]">
        <div>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map(([key, label, kind, optional, hint]) => {
              const fieldLabel = key === 'capacity' ? business.capacity[0] : key === 'makingCost' ? business.cost[0] : key === 'sellingPrice' ? business.selling : key === 'fulfilment' ? `Extra cost per ${business.one} (USD)` : label
              const fieldHint = key === 'capacity' ? business.capacity[1] : key === 'makingCost' ? business.cost[1] : key === 'sellingPrice' ? 'Use what you receive for a completed sale.' : hint
              const bad = inputs[key] !== '' && (parsed[key] === null || (key === 'folder' && parsed[key] === 0))
              return (
                <div key={key}>
                  <label htmlFor={`plan-${key}`} className="block text-sm font-bold">{fieldLabel}</label>
                  <input id={`plan-${key}`} type="text" inputMode={kind === 'units' ? 'numeric' : 'decimal'} maxLength={14}
                    value={inputs[key]} onChange={e => setInputs(previous => ({ ...previous, [key]: e.target.value }))}
                    aria-invalid={bad} aria-describedby={`plan-${key}-hint`}
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 bg-white px-3 text-base text-stone-950 aria-invalid:border-red-700"
                    placeholder={key === 'folder' ? 'Unknown' : optional ? '0 if not applicable' : undefined} />
                  <p id={`plan-${key}-hint`} className={`mt-1 text-xs leading-5 ${bad ? 'font-semibold text-red-700' : 'text-stone-600'}`}>
                    {bad ? (kind === 'units' ? 'Enter a whole number from 0 to 10,000.' : `Enter ${key === 'folder' ? 'a positive' : 'a non-negative'} amount up to USD 1 billion, without commas, and at most two decimal places.`) : fieldHint}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
        <div className="h-fit rounded-2xl bg-[#132c23] p-5 text-[#fbfdf8] sm:p-6" aria-label="Two-month projection">
          <h4 className="text-lg font-bold">Two-month projection</h4>
          {!result ? <p className="mt-2 text-sm leading-6 text-emerald-50">Enter capacity, cost, price and paid orders for both months to see your operating result. Add a File Folder cost to see what remains after setup.</p>
            : result.status === 'over-capacity' ? <p role="status" className="mt-2 text-sm leading-6 text-amber-100">Those orders exceed your capacity of {units.format(parsed.capacity! * PLAN_WEEKS_PER_MONTH)} {business.many} in a four-week month. Reduce orders or revise your capacity before relying on this plan.</p>
            : <>
              <p className="mt-2 text-sm text-emerald-50">{formatPreviewUsd(result.perSale)} left per paid {business.one} after direct and fulfilment costs, before monthly expenses.</p>
              {result.months.map((month, index) => (
                <dl key={index} className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-white/25 pt-3 text-sm tabular-nums">
                  <dt className="col-span-2 font-bold">Month {index + 1} · {units.format(month.orders)} {business.many}</dt>
                  <dt>Sales received</dt><dd>{formatPreviewUsd(month.revenue)}</dd>
                  <dt>Operating expenses</dt><dd>{formatPreviewUsd(month.expenses)}</dd>
                  <dt>Operating profit / loss</dt><dd>{formatPreviewUsd(month.operating)}</dd>
                </dl>
              ))}
              <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-white/25 pt-3 text-sm tabular-nums">
                <dt>Two-month operating result</dt><dd>{formatPreviewUsd(result.operating)}</dd>
                <dt>One-time setup</dt><dd>{result.setup === null ? 'Not known' : formatPreviewUsd(result.setup)}</dd>
                {result.firstMonthOutlay !== null && <><dt>Setup + first-month expenses</dt><dd>{formatPreviewUsd(result.firstMonthOutlay)}</dd></>}
                <dt className="font-bold">After setup, before tax</dt><dd className="font-bold">{result.afterSetup === null ? 'Not yet known' : formatPreviewUsd(result.afterSetup)}</dd>
                {result.noSalesAfterSetup !== null && <><dt>With no paid sales</dt><dd>{formatPreviewUsd(result.noSalesAfterSetup)}</dd></>}
              </dl>
              <p className="mt-4 text-sm leading-6 text-emerald-50">
                {result.setup === null ? 'Enter a USD Folder budget to include setup and break-even.'
                  : result.breakEven === null ? 'There is no break-even at this price and direct cost.'
                  : `Break-even: ${units.format(result.breakEven)} paid ${business.many} over eight weeks.${result.breakEven > result.twoMonthCapacity ? ' That exceeds your stated capacity.' : ''}`}
              </p>
              {result.setup !== null && <p className="mt-1 text-xs text-[#e6f2e9]">{inputs.folder === '' ? 'Uses the starting price estimate.' : 'Uses your entered File Folder budget.'} Optional one-time expenses are included if entered.</p>}
            </>}
          <p className="mt-4 text-xs leading-5 text-[#e6f2e9]">A planning scenario, not promised income. Include expected returns, fees and other costs before you rely on it.</p>
        </div>
      </div>
    </section>
  )
}
