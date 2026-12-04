import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { companyGroundsDirectory, findCompanyGroundsLinks } from '../lib/weave-company-grounds-directory'
const guest=companyGroundsDirectory()
assert.equal(guest.department,undefined)
assert.ok(guest.links.some(x=>x.href==='/client/login'))
assert.ok(guest.links.some(x=>x.href==='/login'))
assert.ok(!guest.links.some(x=>x.href==='/admin/dashboard'||x.href==='/flame'))
assert.equal(guest.links.find(x=>x.id==='events')?.href,'/flame-event')
for(const [role,href] of Object.entries({client:'/client/dashboard',admin:'/admin/dashboard',agent:'/agent/dashboard',bridger:'/bridger/dashboard'})){
  const d=companyGroundsDirectory(role)
  assert.equal(d.department?.href,href)
  assert.equal(d.links.filter(x=>x.href.endsWith('/dashboard')).length,1)
  assert.equal(d.links.find(x=>x.id==='events')?.href,role==='client'?'/client/event':'/event')
}
assert.equal(companyGroundsDirectory('__proto__').department,undefined)
assert.equal(findCompanyGroundsLinks(guest.links,'  file   folder ').some(x=>x.href==='/file-folder-preview'),true)
assert.deepEqual(findCompanyGroundsLinks(guest.links,'undefined national launch'),[])
assert.deepEqual(findCompanyGroundsLinks(guest.links,'   '),guest.links)
const ui=readFileSync('components/weave/company-grounds-interface.tsx','utf8')
const css=readFileSync('components/weave/company-grounds-interface.module.css','utf8')
assert.ok(ui.includes('prefetch={false}')&&ui.includes('aria-live="polite"')&&ui.includes('aria-controls={resultsId}'))
assert.doesNotMatch(ui,/canvas|requestAnimationFrame|beforeinstallprompt|onPointerMove/)
assert.doesNotMatch(css,/url\(|animation:/)
assert.ok(css.includes('min-block-size:44px')&&css.includes(':focus-visible')&&css.includes('max-width:46rem'))
const home=readFileSync('app/page.tsx','utf8')
assert.ok(home.includes("process.env.WEAVE_NATIVE_GROUNDS === '1'")&&home.includes('return <CompanyGrounds />'))
console.log('PASS: role-aware directory, search, lightweight entry and protected launch switch')
