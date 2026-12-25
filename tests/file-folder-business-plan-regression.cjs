const assert = require('node:assert/strict')
const fs = require('node:fs')
const { transpile, ModuleKind } = require('typescript')
const planModule = { exports: {} }
new Function('exports', transpile(fs.readFileSync('lib/file-folder-business-plan.ts', 'utf8'), {
  module: ModuleKind.CommonJS,
}))(planModule.exports)

const { readPlanNumber, projectFolderBusiness, previewUsdFromTrx, formatPreviewUsd } = planModule.exports
const base = {
  capacity: 8, makingCost: 8500, sellingPrice: 12000, paidOrders: [12, 20],
  fulfilmentPerSale: 500, monthlyExpenses: 6000, monthlyFlame: 5000, extras: 0, folderCost: 65000,
}
const result = projectFolderBusiness(base)
assert.deepEqual(result.months, [
  { orders: 12, revenue: 144000, expenses: 119000, operating: 25000 },
  { orders: 20, revenue: 240000, expenses: 191000, operating: 49000 },
])
assert.equal(result.perSale, 3000)
assert.equal(result.firstMonthOutlay, 184000)
assert.equal(result.afterSetup, 9000)
assert.equal(result.noSalesAfterSetup, -87000)
assert.equal(result.breakEven, 29)
assert.equal(projectFolderBusiness({ ...base, folderCost: null }).afterSetup, null)
assert.equal(projectFolderBusiness({ ...base, extras: 9001 }).afterSetup, -1)
assert.equal(projectFolderBusiness({ ...base, paidOrders: [0, 0] }).afterSetup, -87000)
assert.equal(projectFolderBusiness({ ...base, sellingPrice: 9000 }).breakEven, null)
assert.equal(projectFolderBusiness({ ...base, paidOrders: [33, 20] }).status, 'over-capacity')
assert.equal(projectFolderBusiness({ ...base, capacity: 7, paidOrders: [28, 28] }).status, 'ok')
assert.equal(projectFolderBusiness({
  ...base, paidOrders: [1, 0], makingCost: 0.1, fulfilmentPerSale: 0.2, sellingPrice: 0.31,
  monthlyExpenses: 0.01, monthlyFlame: 0, folderCost: 1.21,
}).afterSetup, -1.22)
assert.equal(readPlanNumber('', 'money'), null)
assert.equal(readPlanNumber('', 'money', true), 0)
assert.equal(readPlanNumber('0', 'units'), 0)
assert.equal(readPlanNumber('250.25', 'money'), 250.25)
for (const value of ['1e3', 'Infinity', '-1', '1.009', '1,000']) assert.equal(readPlanNumber(value, 'money'), null)
for (const value of ['0.5', '10001']) assert.equal(readPlanNumber(value, 'units'), null)

// Fixture rate only. A TRX-sized number must never be relabelled as USD.
assert.equal(previewUsdFromTrx(180, 0.2837), 51.07)
assert.equal(previewUsdFromTrx(35800, 0.2837), 10156.46)
assert.equal(previewUsdFromTrx(59602, 0.2837), 16909.09)
assert.equal(formatPreviewUsd(previewUsdFromTrx(180, 0.2837)), '$51.07')
for (const rate of [null, undefined, 0, -1, NaN, Infinity, '0.28']) {
  assert.equal(previewUsdFromTrx(180, rate), null)
}
const usdSample = { capacity: 8, makingCost: 6, sellingPrice: 9, paidOrders: [12, 20],
  fulfilmentPerSale: 0.50, monthlyExpenses: 4, monthlyFlame: 3.50, extras: 0 }
assert.equal(projectFolderBusiness({ ...usdSample, folderCost: 51.07 }).afterSetup, 13.93)
assert.equal(projectFolderBusiness({ ...usdSample, folderCost: null }).breakEven, null)
assert.equal(projectFolderBusiness({ ...usdSample, folderCost: 75 }).afterSetup, -10)

const preview = fs.readFileSync('app/file-folder-preview/page.tsx', 'utf8')
const planner = fs.readFileSync('components/public/file-folder-business-planner.tsx', 'utf8')
const checkout = fs.readFileSync('app/file-folder/page.tsx', 'utf8')
assert.match(preview, /fetch\('\/api\/rate\/trx-usd'/)
assert.match(preview, /<FileFolderBusinessPlanner standardUsd=\{standardUsd\}/)
assert.match(preview, /USD estimate unavailable/)
assert.doesNotMatch(preview, /₦|Plan costs in naira/)
assert.doesNotMatch(planner, /₦|NGN|naira|standard-estimate/)
assert.doesNotMatch(checkout, /Paystack/)
assert.match(checkout, /TRON receiving address/)

console.log('File Folder two-month planning, costs and break-even: OK')
