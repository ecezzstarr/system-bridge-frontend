const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

async function test(ownerManaged = false) {
  const listeners = {}, shown = [], navigated = [], opened = []
  const self = {
    addEventListener: (name, fn) => { listeners[name] = fn },
    location: { origin: 'https://weavingsystem.online' },
    registration: { showNotification: async (...args) => shown.push(args) },
    clients: {
      matchAll: async () => [{ url: 'https://weavingsystem.online/agent', navigate: async url => navigated.push(url), focus: async () => {} }],
      openWindow: async url => opened.push(url),
    },
  }
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, URL, caches: {} })
  async function event(name, data) {
    let work
    listeners[name]({ ...data, waitUntil: promise => { work = promise } })
    await work
  }
  await event('push', { data: { json: () => ({ id: 'message-1', title: 'Deposit confirmed', body: 'Your wallet is credited' }) } })
  assert.equal(shown[0][0], 'Deposit confirmed')
  assert.equal(shown[0][1].tag, 'message-1')
  assert.equal(shown[0][1].silent, false)
  assert.equal(shown[0][1].renotify, false)
  await event('push', {data:{json:()=>({id:'message-1',title:'Deposit confirmed',body:'Your wallet is credited'})}})
  assert.equal(shown[1][1].tag,shown[0][1].tag,'Provider retry replaces the same system card')
  assert.equal(shown[1][1].renotify,false,'Replacement never requests another ring')
  assert.equal(shown[0][1].data.url, '/notifications?open=message-1')
  await event('push', { data: { json: () => { throw Error('invalid') } } })
  assert.equal(shown[2][0], 'WEAVE')
  await event('notificationclick', { notification: { close() {}, data: { url: '/notifications?open=message-1' } } })
  assert.equal(navigated[0], 'https://weavingsystem.online/notifications?open=message-1')
  await event('notificationclick', { notification: { close() {}, data: { url: 'https://evil.example' } } })
  assert.equal(navigated.length, 1)
  self.clients.matchAll = async () => []
  await event('notificationclick', { notification: { close() {} } })
  assert.equal(opened[0], 'https://weavingsystem.online/notifications')

  const queries = [], sent = []
  let batch = [], failure
  const client = { query: async (query, args) => {
    queries.push({ query, args })
    if (query.includes('SELECT public_key')) return { rows: [{ public_key: 'public', private_key: 'private' }] }
    if (query.includes('FOR UPDATE OF q')) return { rows: batch }
    return { rows: [] }
  }, release() {} }
  const push = { generateVAPIDKeys: () => ({ publicKey: 'public', privateKey: 'private' }),
    sendNotification: async (...args) => { sent.push(args); if (failure) throw failure } }
  const module = { exports: {} }
  const js = ts.transpileModule(fs.readFileSync('lib/web-push.ts','utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText
  vm.runInNewContext(js, { module, exports: module.exports, URL, console, setInterval, process: { env: ownerManaged ? { WEAVE_PUSH_OWNER_SCHEMA: "1", WEAVE_DISABLE_PUSH_WORKER: "0" } : {} },
    require: name => name === 'web-push' ? push : { getPool: () => ({ connect: async () => client }) } })
  const { validPushEndpoint, ensurePush, deliverPushBatch } = module.exports
  for (const endpoint of ['http://fcm.googleapis.com/push','https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.test/x', 'https://user:pass@fcm.googleapis.com/x']) assert.equal(validPushEndpoint(endpoint), false)
  assert.equal(validPushEndpoint('https://fcm.googleapis.com/fcm/send/test'), true)
  await ensurePush()
  assert.equal(queries.some(q => q.query.includes('AFTER INSERT ON notifications')), !ownerManaged)
  const row = { notification_id: 'id', endpoint: 'https://fcm.googleapis.com/fcm/send/test', title: 'Hello', content: 'World', owner_matches: true, attempts: 0 }
  batch = [row]
  await deliverPushBatch()
  assert.equal(sent.length, 1)
  assert.deepEqual(JSON.parse(sent[0][1]), ownerManaged
    ? { id:'id', title: 'WEAVE', body: 'You have a new notification. Open your Weave inbox to read it.' }
    : { id: 'id', title: 'Hello', body: 'World' })
  assert(queries.some(q => q.query.startsWith('DELETE FROM weave_push_queue')))
  failure = { statusCode: 410 }
  await deliverPushBatch()
  assert(queries.some(q => q.query.startsWith('DELETE FROM weave_push_subscriptions')))
  failure = { statusCode: 503 }
  await deliverPushBatch()
  assert(queries.some(q => q.query.includes('attempts=attempts+1')))
  batch = [{ ...row, owner_matches: false }, { ...row, is_read: true }]
  const count = sent.length
  await deliverPushBatch()
  assert.equal(sent.length, count, 'Read messages and previous account messages must not be delivered')
  failure = undefined
  batch = [{ ...row, stale: true }]
  await deliverPushBatch()
  assert.equal(sent.length, count + (ownerManaged ? 0 : 1), 'Windows queue drops old device work, not inbox records')
  console.log('Phone push worker, retries, stale subscriptions, ownership and service worker tests passed')
}
async function health() {
  const source = ts.transpileModule(fs.readFileSync('app/api/admin/notification-health/route.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  for (const configured of [false, true]) {
    const module = { exports: {} }
    let role = 'agent'
    let queries = 0
    const requireModule = name => ({
      'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } },
      '@/lib/auth-api': { getAuthUser: async () => ({ id: 'fixture-admin', role }) },
      '@/lib/web-push': { phonePushWorkerConfigured: () => configured },
      '@/lib/db': { getPool: () => ({ query: async sql => {
        queries++
        assert.doesNotMatch(sql, /public_key|private_key|p256dh|\bs\.auth\b/)
        return { rows: sql.includes('to_regclass') ? [{ subscriptions: 'exists', queue: 'exists' }] : [] }
      } }) },
    })[name]
    vm.runInNewContext(source, { module, exports: module.exports, console, require: requireModule })
    assert.equal((await module.exports.GET({})).status, 403)
    assert.equal(queries, 0)
    role = 'admin'
    const output = await module.exports.GET({})
    assert.equal(output.status, 200)
    assert.equal(output.body.push.workerConfigured, configured)
    assert.equal(output.body.push.initialized, true)
  }
}

async function foregroundAndOwnership(){
  const tsOptions={compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}
  const module={exports:{}}
  let permission='granted', subscription={endpoint:'https://fcm.googleapis.com/fcm/send/test'}, ownerRegistered=true, hostEnabled=true, requests=0
  const navigator={serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>subscription}})}}
  const Notification={get permission(){return permission}}
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/phone-alerts.ts','utf8'),tsOptions).outputText,
    {module,exports:module.exports,window:{PushManager:class{},Notification},navigator,Notification,AbortController,setTimeout,clearTimeout,
      require:()=>({forgetPhoneSubscription(){},rememberPhoneSubscription:async()=>{},waitForPhoneLogout:async()=>{}}),
      fetch:async(url,options)=>{requests++;assert.equal(options.headers.Authorization,'Bearer a-time-token');assert.equal(options.headers['X-Weave-Push-Endpoint'],subscription.endpoint)
        return hostEnabled?{ok:true,json:async()=>({registered:ownerRegistered})}:{ok:false,status:503,json:async()=>({error:'Phone notifications are not enabled on this host'})}}})
  const {inspectPhoneAlerts,collectNewUnread,claimForegroundAlerts}=module.exports
  assert.equal((await inspectPhoneAlerts('a-time-token')).mode,'system')
  ownerRegistered=false
  assert.equal((await inspectPhoneAlerts('a-time-token')).mode,'foreground','A shared device is not proof of this account registration')
  hostEnabled=false
  assert.equal((await inspectPhoneAlerts('a-time-token')).mode,'foreground','Disabled host uses foreground fallback')
  permission='denied';const baseline=requests
  assert.equal((await inspectPhoneAlerts('a-time-token')).mode,'foreground')
  assert.equal(requests,baseline,'No network status request for blocked device permission')
  permission='granted';subscription=undefined
  assert.equal((await inspectPhoneAlerts('a-time-token')).mode,'foreground')
  assert.equal(requests,baseline,'No network work when there is no subscription')
  let seen=new Set()
  const initial={id:'old',is_read:false},loan={id:'entry-loan-1',is_read:false,type:'entry_loan',title:'Entry loan awaiting A Time manual reason'}
  assert.equal(collectNewUnread(seen,false,[initial]).length,0,'No ring for existing inbox on login')
  const fresh=collectNewUnread(seen,true,[loan,initial])
  assert.equal(fresh.length,1)
  assert.equal(collectNewUnread(seen,true,[loan,initial]).length,0,'Same poll never rings twice')
  assert.equal(collectNewUnread(seen,true,[initial]).length,0)
  assert.equal(collectNewUnread(seen,true,[loan,initial]).length,0,'Temporarily omitted page record cannot replay')
  const memory=new Map(),storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}
  assert.equal(claimForegroundAlerts(storage,'a-time',fresh,'system',true).length,0,'Confirmed native push uses OS popup/ring, not app popup')
  assert.equal(claimForegroundAlerts(storage,'a-time',fresh,'checking',true).length,0,'Uncertain subscription does not double-ring')
  assert.equal(claimForegroundAlerts(storage,'a-time',fresh,'foreground',false).length,0,'No in-app alert in the background')
  assert.equal(claimForegroundAlerts(storage,'a-time',fresh,'foreground',true).length,1)
  assert.equal(claimForegroundAlerts(storage,'a-time',fresh,'foreground',true).length,0,'Same foreground event cannot ring in second focused instance')
  assert.equal(claimForegroundAlerts(storage,'other-account',fresh,'foreground',true).length,1,'Claims are account scoped')
  assert.doesNotMatch([...memory.values()].join(''),/Entry loan awaiting A Time manual reason/)
  assert.match(fs.readFileSync('lib/auth-provider.tsx','utf8'),/localStorage.removeItem\('weave_foreground_notice_ids:'\+user.id\)/,'Logout clears current account popup claims')
  const server={exports:{}}, sqlCalls=[]
  let activeUser={id:'a-time'}
  const query=async(sql,args)=>{sqlCalls.push({sql,args});return {rows:args[1]==='a-time'?[{}]:[]}}
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/api/notifications/push/route.ts','utf8'),tsOptions).outputText,{
    module:server,exports:server.exports,
    require:name=>({
      'next/server':{NextResponse:{json:(body,options)=>({body,status:options?.status??200})}},
      '@/lib/auth-api':{getAuthUser:async()=>activeUser},'@/lib/db':{getPool:()=>({query})},
      '@/lib/web-push':{ensurePush:async()=>({publicKey:'public-only'}),phonePushEnabled:()=>true,validPushEndpoint:ep=>ep==='https://fcm.googleapis.com/fcm/send/test'}
    })[name]})
  const request={headers:{get:()=> 'https://fcm.googleapis.com/fcm/send/test'}}
  assert.equal((await server.exports.GET(request)).body.registered,true)
  assert.equal(sqlCalls[0].args[1],'a-time')
  assert.match(sqlCalls[0].sql,/WHERE endpoint=\$1 AND user_id=\$2::uuid/)
  activeUser={id:'bridger'}
  assert.equal((await server.exports.GET(request)).body.registered,false,'Other account cannot inspect prior account registration')
  activeUser=null
  assert.equal((await server.exports.GET(request)).status,401)
  assert.equal(sqlCalls.length,2)
  console.log('Foreground popup claim, native channel, stale-list dedupe, logout, consent and scoped A Time/Bridger status tests passed')
}


async function phoneLogout(){
 const opts={compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}
 const state=new Map([['ssb_auth_token','a-time-token']]), fetches=[]
 const storage={getItem:key=>state.get(key)||null,setItem:(key,value)=>state.set(key,value),removeItem:key=>state.delete(key)}
 const sub=(device)=>({endpoint:'https://fcm.googleapis.com/fcm/send/'+device,toJSON:()=>({keys:{p256dh:'public-key-'+device,auth:'secret-'+device}}),
   unsubscribe:async()=>{unsubscribed.push(device);return true}})
 const unsubscribed=[]
 let activeSub=sub('phone-one'),slowLookup=false,networkDown=false
 const navigator={serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>{if(slowLookup)await new Promise(r=>setTimeout(r,100));return activeSub}}})}}
 const helper={exports:{}}
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/phone-alert-device.ts','utf8'),opts).outputText,
  {module:helper,exports:helper.exports,localStorage:storage,navigator,TextEncoder,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout,
   fetch:async(url,args)=>{fetches.push({url,args});if(networkDown)throw Error('offline');return {ok:true}}})
 const {phoneSubscriptionFingerprint,rememberPhoneSubscription,startPhoneLogout,waitForPhoneLogout,replacePhoneSubscription}=helper.exports
 const marker=await phoneSubscriptionFingerprint(activeSub)
 assert.match(marker,/^[a-f0-9]{64}$/)
 await rememberPhoneSubscription('a-time','a-time-token',activeSub)
 assert.equal(state.get('weave_phone_push_fingerprint:a-time'),marker)
 assert.doesNotMatch(JSON.stringify([...state]),/fcm.googleapis.com|secret-phone-one|public-key-phone-one/)
 startPhoneLogout('a-time-token','a-time')
 state.delete('ssb_auth_token')
 assert.equal(state.has('weave_phone_push_fingerprint:a-time'),false)
 assert.equal(fetches.length,1,'Cached marker starts keepalive synchronously')
 assert.equal(fetches[0].args.keepalive,true);assert.equal(fetches[0].args.headers['X-Weave-Push-Fingerprint'],marker)
 assert.equal(fetches[0].args.headers.Authorization,'Bearer a-time-token')
 assert.doesNotMatch(JSON.stringify(fetches[0]),/secret-phone-one|public-key-phone-one|fcm.googleapis.com/)
 await waitForPhoneLogout();assert.deepEqual(unsubscribed,['phone-one'])
 // Existing legacy browser with no marker still captures this device before bounded keepalive.
 activeSub=sub('legacy');networkDown=true
 startPhoneLogout('old-token','legacy-account')
 await waitForPhoneLogout()
 assert.deepEqual(unsubscribed,['phone-one','legacy'],'Local revocation still attempted despite offline host')
 assert.equal(fetches[1].args.headers['X-Weave-Push-Fingerprint'],await phoneSubscriptionFingerprint(activeSub))
 // Account switched while old lookup pending: the old task must not unsubscribe the new device.
 activeSub=sub('old');slowLookup=true;networkDown=false
 state.set('ssb_auth_token','old-token')
 startPhoneLogout('old-token','old-account')
 state.set('ssb_auth_token','new-token');activeSub=sub('new-device')
 await waitForPhoneLogout()
 assert.deepEqual(unsubscribed,['phone-one','legacy'],'Newly signed-in device is not unsubscribed by old task')
 // An explicit new registration rotates the previous identity; a late old same-user
 // logout fingerprint cannot delete the newly registered endpoint/key tuple.
 let previous=sub('previous'), supplied
 const registration={pushManager:{getSubscription:async()=>previous,subscribe:async options=>{supplied=options;return sub('new-rotated')}}}
 previous.unsubscribe=async()=>{previous=null;return true}
 const rotated=await replacePhoneSubscription(registration,'fixture-key')
 assert.equal(rotated.endpoint,'https://fcm.googleapis.com/fcm/send/new-rotated')
 assert.equal(supplied.userVisibleOnly,true)
 assert.notEqual(await phoneSubscriptionFingerprint(rotated),marker)
 // The remote call still has the old bearer and must delete only old user's matching registration.
 assert.equal(fetches[2].args.headers.Authorization,'Bearer old-token')
 const server={exports:{}},revokedTokens=[],removed=[]
 let failPush=false
 const owners=new Map([['valid-token','a-time'],['other-token','bridger'],['malformed-marker-token','admin'],['push-fails-token','admin']])
 const registrations=[{user_id:'a-time',fingerprint:marker,device:'phone-one'},{user_id:'a-time',fingerprint:'a'.repeat(64),device:'phone-two'},{user_id:'bridger',fingerprint:marker,device:'bridger-phone'}]
 const sql=async(parts,...values)=>{
   const query=parts.join('?')
   if(query.includes('DELETE FROM sessions')){revokedTokens.push(values[0]);const id=owners.get(values[0]);owners.delete(values[0]);return id?[{user_id:id}]:[]}
   assert.match(query,/DELETE FROM weave_push_subscriptions/);assert.match(query,/WHERE user_id=\?::uuid/)
   assert.match(query,/encode\(sha256\(convert_to\(endpoint \|\| chr\(10\) \|\| p256dh \|\| chr\(10\) \|\| auth,'UTF8'\)\),'hex'\)/)
   if(failPush)throw Error('schema missing')
   for(let i=registrations.length-1;i>=0;i--)if(registrations[i].user_id===values[0]&&registrations[i].fingerprint===values[1])removed.push(registrations.splice(i,1)[0].device)
   return []
 }
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/api/auth/logout/route.ts','utf8'),opts).outputText,
    {module:server,exports:server.exports,console:{warn(){},error(){}},require:id=>id==='next/server'?{NextResponse:{json:(body,options)=>({body,status:options?.status??200})}}:{sql}})
 const request=(token,fingerprint)=>({headers:{get:key=>key==='authorization'?token?'Bearer '+token:null:key==='X-Weave-Push-Fingerprint'?fingerprint:null}})
 assert.equal((await server.exports.POST(request(null,marker))).status,401)
 assert.equal((await server.exports.POST(request('valid-token',marker))).status,200)
 assert.deepEqual(removed,['phone-one'])
 assert.deepEqual(registrations.map(r=>r.device),['phone-two','bridger-phone'],'No other device/account removal')
 assert.equal((await server.exports.POST(request('valid-token',marker))).body.pushRevoked,false,'Revoked bearer cannot revoke any device')
 assert.equal((await server.exports.POST(request('malformed-marker-token','raw-secret-endpoint'))).status,200)
 assert.deepEqual(removed,['phone-one'])
 failPush=true
 assert.equal((await server.exports.POST(request('push-fails-token',marker))).status,200,'Push schema failure never prevents bearer revocation')
 assert.deepEqual(revokedTokens,['valid-token','valid-token','malformed-marker-token','push-fails-token'])
 console.log('Device-specific logout tests passed: immediate keepalive, offline unsubscribe, account-switch race, exact other-device/recipient preservation, and no credential leakage')
}

test().then(() => test(true)).then(health).then(foregroundAndOwnership).then(phoneLogout).catch(error => { console.error(error); process.exitCode = 1 })
