const assert = require('node:assert/strict')
const fs = require('node:fs')
const { transpile, ModuleKind } = require('typescript')
const planModule = { exports: {} }
new Function('exports', transpile(fs.readFileSync('lib/file-folder-business-plan.ts', 'utf8'), {
  module: ModuleKind.CommonJS,
}))(planModule.exports)

const { readPlanNumber, projectFolderBusiness } = planModule.exports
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

console.log('File Folder two-month planning, costs and break-even: OK')
