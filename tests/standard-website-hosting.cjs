const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const crypto=require('node:crypto')
const load=(file,dependencies={})=>{
 const exports={}
 const src=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText
 new Function('exports','require',src)(exports,n=>{if(!Object.hasOwn(dependencies,n))throw Error('Unexpected dependency '+n);return dependencies[n]})
 return exports
}
const content=load('lib/file-folder-hosted-website.ts')
const pricing=load('lib/file-folder-pricing.ts')
const upgrades=load('lib/client-folder-upgrade.ts',{'@/lib/db':{},'@/lib/client-file-folder':{CJ_DORADO_FILE_NUMBER:'fixture-only'}})
const tiers=load('lib/client-file-folder-tier.ts',{'@/lib/file-folder-pricing':pricing,'@/lib/client-folder-upgrade':upgrades,'@/lib/pro-file-folder-activation':{getProActivationState:()=>assert.fail('Website inspection must use the already-read activation state')}})
const store=load('lib/file-folder-website-store.ts',{'node:crypto':crypto,'@/lib/file-folder-hosted-website':content,'@/lib/client-file-folder-tier':tiers})
const pgModule=process.env.WEAVE_DOOR_PGLITE_MODULE,uri=process.env.WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL
let db,pool,admin
async function setup(){
 if(pgModule){const {PGlite}=require(pgModule);db=new PGlite();return}
 if(!uri||new URL(uri).pathname!=='/weave_switch_test')throw Error('Disposable PostgreSQL required')
 const {Pool}=require('pg');admin=new Pool({connectionString:uri,max:1})
 await admin.query('CREATE DATABASE weave_website_studio_fixture')
 const url=new URL(uri);url.pathname='/weave_website_studio_fixture'
 pool=new Pool({connectionString:url.toString(),max:1})
 const connection=await pool.connect()
 db={exec:q=>connection.query(q),query:(...args)=>connection.query(...args),close:async()=>{connection.release();await pool.end();await admin.end()}}
}
async function main(){
 const input={name:'Fixture <script>alert(1)</script>',headline:'A website for your work',description:'PRIVATE DRAFT',theme:'studio',features:[{title:'Offer',description:'<img src=x onerror=alert(1)>'}],ctaLabel:'Visit',ctaUrl:'https://example.invalid/path'}
 const coverData='data:image/webp;base64,'+fs.readFileSync('public/weave/file-folder/assets/website-hosting-instrument.webp').toString('base64')
 assert.equal(content.validateHostedCoverImage(coverData),coverData)
 assert.equal(content.validateHostedCoverImage('https://example.invalid/photo.webp'),null)
 assert.equal(content.validateHostedCoverImage('data:image/svg+xml;base64,PHN2Zz4='),null)
 assert.equal(content.validateHostedCoverImage('data:image/webp;base64,'+Buffer.from('not webp').toString('base64')),null)
 assert.equal(content.validateHostedCoverImage(coverData.slice(0,-4)),null)
 const metadata=Buffer.concat([Buffer.from(coverData.split(',')[1],'base64'),Buffer.from('EXIF0000')]);metadata.writeUInt32LE(metadata.length-8,4)
 assert.equal(content.validateHostedCoverImage('data:image/webp;base64,'+metadata.toString('base64')),null,'extra metadata chunk is never accepted')
 const canonical=Buffer.from(coverData.split(',')[1],'base64')
 const vp8x=Buffer.alloc(18);vp8x.write('VP8X');vp8x.writeUInt32LE(10,4);vp8x[8]=32
 const profile=Buffer.alloc(12);profile.write('ICCP');profile.writeUInt32LE(4,4)
 const envelope=Buffer.concat([canonical.subarray(0,12),vp8x,profile,canonical.subarray(12)]);envelope.writeUInt32LE(envelope.length-8,4)
 const canvasEnvelope='data:image/webp;base64,'+envelope.toString('base64')
 assert.equal(content.validateHostedCoverImage(canvasEnvelope),null,'server rejects a metadata envelope')
 assert.equal(content.prepareCanvasCoverImage(canvasEnvelope),coverData,'fresh canvas ICC envelope can be stripped to the pixel chunk')
 assert.equal(content.prepareCanvasCoverImage('data:image/webp;base64,'+metadata.toString('base64')),null)


 assert.equal(content.validateHostedCoverImage('data:image/webp;base64,'+'A'.repeat(200000)),null)
 assert.equal(content.validateHostedWebsite({...input,heroImage:coverData,heroImageAlt:''}).ok,false)
 const checked=content.validateHostedWebsite({...input,privateAccount:'do not keep'})
 assert.equal(checked.ok,true);assert.equal(checked.draft.privateAccount,undefined)
 assert.equal(content.validateHostedWebsite({...input,ctaUrl:'javascript:alert(1)'}).ok,false)
 assert.equal(content.validateHostedWebsite({...input,ctaUrl:'https://user:pass@example.invalid'}).ok,false)
 assert.equal(content.validateHostedWebsite({...input,features:Array(4).fill(input.features[0])}).ok,false)
 const html=content.renderHostedWebsite(checked.draft)
 assert.ok(html.includes('&lt;script&gt;')&&html.includes('&lt;img'))
 assert.doesNotMatch(html,/<script|<img src=x/)
 assert.match(content.HOSTED_WEBSITE_CSP,/default-src 'none'/)
 assert.doesNotMatch(content.renderHostedWebsite(checked.draft,true),/href="https:\/\/example.invalid/)
 await setup()
 const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',staff='33333333-3333-4333-8333-333333333333',inactive='44444444-4444-4444-8444-444444444444',pro='55555555-5555-4555-8555-555555555555'
 const premium='60000000-0000-4000-8000-000000000001',plusTrx='60000000-0000-4000-8000-000000000002',plusUsdt='60000000-0000-4000-8000-000000000003',wrongPlus='60000000-0000-4000-8000-000000000004',pendingPremium='60000000-0000-4000-8000-000000000005',foreignPurchase='60000000-0000-4000-8000-000000000006'
 await db.exec(`
 CREATE TABLE users(id uuid PRIMARY KEY,role text,is_active boolean,file_number text);
 CREATE TABLE client_file_folders(client_id uuid,file_number text,status text);
 CREATE TABLE pro_file_folder_activations(file_number text,status text);
 CREATE TABLE client_file_folder_platform_projects(id uuid PRIMARY KEY,client_id uuid,file_number text,title text,purpose text);
 INSERT INTO client_file_folder_platform_projects VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','${a}','FF-A','Private Project Name','PRIVATE PROJECT PURPOSE'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','${b}','FF-B','Other Project','OTHER PRIVATE PURPOSE');
 INSERT INTO users VALUES ('${a}','client',true,'FF-A'),('${b}','client',true,'FF-B'),('${staff}','agent',true,'FF-S'),('${inactive}','client',false,'FF-I'),('${pro}','client',true,'FF-P');
 INSERT INTO client_file_folders VALUES ('${a}','FF-A','active'),('${b}','FF-B','active'),('${staff}','FF-S','active'),('${inactive}','FF-I','active'),('${pro}','FF-P','active');
 INSERT INTO pro_file_folder_activations VALUES ('FF-P','awaiting_signature');
 CREATE TABLE file_folder_purchases(client_id uuid,file_number text,status text,file_folder_tier text,amount_trx numeric,amount_usdt numeric,payment_method text,confirmed_at timestamptz,created_at timestamptz DEFAULT now());
 INSERT INTO users VALUES ('${premium}','client',true,'FF-PREMIUM'),('${plusTrx}','client',true,'FF-PLUS-TRX'),('${plusUsdt}','client',true,'FF-PLUS-USDT'),('${wrongPlus}','client',true,'FF-PLUS-WRONG'),('${pendingPremium}','client',true,'FF-PENDING'),('${foreignPurchase}','client',true,'FF-FOREIGN');
 INSERT INTO client_file_folders VALUES ('${premium}','FF-PREMIUM','active'),('${plusTrx}','FF-PLUS-TRX','active'),('${plusUsdt}','FF-PLUS-USDT','active'),('${wrongPlus}','FF-PLUS-WRONG','active'),('${pendingPremium}','FF-PENDING','active'),('${foreignPurchase}','FF-FOREIGN','active');
 INSERT INTO pro_file_folder_activations VALUES ('FF-PREMIUM','awaiting_signature'),('FF-PLUS-TRX','payment_required'),('FF-PLUS-USDT','pending_forensics'),('FF-PLUS-WRONG','awaiting_signature'),('FF-PENDING','awaiting_signature'),('FF-FOREIGN','awaiting_signature');
 INSERT INTO file_folder_purchases(client_id,file_number,status,file_folder_tier,amount_trx,amount_usdt,payment_method,confirmed_at) VALUES
 ('${premium}','FF-PREMIUM','confirmed','premium',35800,NULL,'trx',now()),
 ('${plusTrx}','FF-PLUS-TRX','approved','plus',59602,NULL,'trx',now()),
 ('${plusUsdt}','FF-PLUS-USDT','confirmed','plus',0,20000,'usdt',now()),
 ('${wrongPlus}','FF-PLUS-WRONG','confirmed','plus',59601,NULL,'trx',now()),
 ('${pendingPremium}','FF-PENDING','pending_admin_confirmation','premium',35800,NULL,'trx',NULL),
 ('${premium}','FF-FOREIGN','confirmed','premium',35800,NULL,'trx',now());
 `)
 await db.exec(fs.readFileSync('db/migrations/20261225_standard_website_studio.sql','utf8'))
 await db.exec(`CREATE ROLE weave_web_fixture_app LOGIN;
 GRANT USAGE ON SCHEMA public TO weave_web_fixture_app;
 GRANT SELECT ON users,client_file_folders,pro_file_folder_activations,client_file_folder_platform_projects,file_folder_purchases TO weave_web_fixture_app;
 GRANT SELECT,INSERT,UPDATE ON client_hosted_websites,client_website_member_sessions,client_website_auth_limits TO weave_web_fixture_app;
 GRANT SELECT,INSERT ON client_website_members TO weave_web_fixture_app;
 SET ROLE weave_web_fixture_app;`)
 const sql=async(strings,...values)=>(await db.query(strings.reduce((acc,part,i)=>acc+(i?'$'+i:'')+part,''),values)).rows
 const owner=await store.resolveWebsiteOwner(sql,a),other=await store.resolveWebsiteOwner(sql,b)
 assert.ok(owner&&other)
 for(const denied of [staff,inactive,pro,wrongPlus,pendingPremium,foreignPurchase])assert.equal(await store.resolveWebsiteOwner(sql,denied),null)
 // The restricted role lacks ALTER permission; all higher-tier checks must
 // read actual purchase evidence without repairing schema or writing records.
 for(const [id,fileNumber] of [[premium,'FF-PREMIUM'],[plusTrx,'FF-PLUS-TRX'],[plusUsdt,'FF-PLUS-USDT']])
   assert.deepEqual(await store.resolveWebsiteOwner(sql,id),{clientId:id,fileNumber})
 assert.equal(await store.getWebsiteDraft(sql,owner),null)
 assert.deepEqual(await store.getWebsiteOperatingStatus(sql,owner),{state:'not_started',publicPath:null,membersOpen:false,memberCount:0,unpublishedChanges:false})
 assert.deepEqual(await store.getWebsiteProjectBrief(sql,owner,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),{title:'Private Project Name',purpose:'PRIVATE PROJECT PURPOSE'})
 assert.equal(await store.getWebsiteProjectBrief(sql,owner,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),null)
 assert.equal(await store.getWebsiteProjectBrief(sql,owner,'not-an-id'),null)
 const created=await store.saveWebsiteDraft(sql,owner,checked.draft,0)
 assert.equal(created.revision,1);assert.equal(created.published,false);assert.equal(await store.getWebsiteDraft(sql,other),null)
 assert.equal(await store.readPublishedWebsite(sql,created.slug),null)
 assert.deepEqual(await store.getWebsiteOperatingStatus(sql,owner),{state:'private_draft',publicPath:null,membersOpen:false,memberCount:0,unpublishedChanges:true})
 assert.deepEqual(await store.listPublishedWebsiteDirectory(sql),[],'draft sites never appear in the public directory')
 assert.equal(await store.saveWebsiteDraft(sql,owner,checked.draft,0),null,'one site per folder')
 assert.equal(await store.changeWebsitePublication(sql,other,created.revision,true),null,'other owner cannot publish')
 const published=await store.changeWebsitePublication(sql,owner,created.revision,true)
 assert.equal(published.published,true)
 assert.deepEqual(await store.getWebsiteOperatingStatus(sql,owner),{state:'published',publicPath:'/web/'+created.slug,membersOpen:false,memberCount:0,unpublishedChanges:false})
 assert.equal((await store.getWebsiteOperatingStatus(sql,other)).state,'not_started')
 assert.equal((await store.readPublishedWebsite(sql,created.slug)).draft.description,'PRIVATE DRAFT')
 const changed=await store.saveWebsiteDraft(sql,owner,{...checked.draft,description:'UNPUBLISHED CHANGE',heroImage:coverData,heroImageAlt:'Synthetic hosting equipment photo'},published.revision)
 assert.equal(changed.unpublishedChanges,true)
 const siteDirectory=await store.listPublishedWebsiteDirectory(sql)
 assert.equal(siteDirectory.length,1)
 assert.deepEqual(Object.keys(siteDirectory[0]).sort(),['hasHeroImage','headline','membersEnabled','name','slug','theme'])
 assert.equal(siteDirectory[0].slug,created.slug);assert.equal(siteDirectory[0].hasHeroImage,false,'private photo never appears in the public directory')
 assert.doesNotMatch(JSON.stringify(siteDirectory),/UNPUBLISHED CHANGE|PRIVATE DRAFT|FF-A|11111111-1111/)
 assert.equal((await store.readPublishedWebsite(sql,created.slug)).draft.description,'PRIVATE DRAFT','private edit cannot overwrite live site')
 assert.equal(await store.changeWebsitePublication(sql,owner,published.revision,true),null,'stale revision cannot publish')
 const publicRoute=load('app/web/[slug]/route.ts',{'@/lib/client-file-folder':{getFileFolderDb:()=>sql},'@/lib/file-folder-website-store':store,'@/lib/file-folder-hosted-website':content})
 const get=slug=>publicRoute.GET(new Request('https://weave.invalid/web/'+slug),{params:Promise.resolve({slug})})
 const imageRoute=load('app/web/[slug]/image/route.ts',{'@/lib/client-file-folder':{getFileFolderDb:()=>sql},'@/lib/file-folder-website-store':store,'@/lib/file-folder-hosted-website':content})
 const getPhoto=slug=>imageRoute.GET(new Request('https://weave.invalid/web/'+slug+'/image'),{params:Promise.resolve({slug})})
 assert.equal((await getPhoto(created.slug)).status,404,'Unpublished private photo cannot be fetched publicly')
 const publicPage=await get(created.slug);assert.equal(publicPage.status,200);assert.match(publicPage.headers.get('content-security-policy'),/form-action 'none'/)
 const body=await publicPage.text();assert.ok(body.includes('PRIVATE DRAFT'));assert.doesNotMatch(body,/UNPUBLISHED CHANGE|FF-A|11111111-1111/)
 assert.equal(publicPage.headers.get('cache-control'),'no-store')
 assert.equal((await get('not-a-site')).status,404)
 // Test owner API using actual store and auth/Shield fixtures.
 let identity=null,shield=false
 const route=load('app/api/client/website-studio/route.ts',{'next/server':{NextResponse:{json:(data,opts)=>Response.json(data,opts)}},'@/lib/client-file-folder':{getFileFolderDb:()=>sql},'@/lib/client-vault':{resolveClientToken:async()=>identity},'@/lib/weave-infrastructure':{getDivineShieldState:async()=>({active:shield})},'@/lib/file-folder-hosted-website':content,'@/lib/file-folder-website-store':store})
 const req=body=>new Request('https://weave.invalid/api/client/website-studio',{method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json'},body:JSON.stringify(body)})
 assert.equal((await route.GET(new Request('https://weave.invalid/api/client/website-studio'))).status,401)
 const readOwner=q=>route.GET(new Request('https://weave.invalid/api/client/website-studio'+q,{headers:{authorization:'Bearer fixture'}}))
 assert.equal((await readOwner('?view=operating')).status,401)
 identity=staff;assert.equal((await readOwner('?view=operating')).status,403);assert.equal((await route.POST(req({action:'publish',revision:changed.revision,confirm:true}))).status,403)
 for(const id of [pro,wrongPlus,pendingPremium,foreignPurchase]){identity=id;assert.equal((await readOwner('?view=operating')).status,403)}
 for(const id of [premium,plusTrx,plusUsdt]){identity=id;const allowed=await readOwner('?view=operating');assert.equal(allowed.status,200);assert.equal((await allowed.json()).operating.state,'not_started')}
 identity=a;shield=true;assert.equal((await readOwner('?view=operating')).status,423);assert.equal((await route.POST(req({action:'publish',revision:changed.revision,confirm:true}))).status,423)
 shield=false;const summary=await (await readOwner('?view=operating')).json();assert.deepEqual(Object.keys(summary).sort(),['operating','success']);assert.equal(summary.operating.unpublishedChanges,true);assert.doesNotMatch(JSON.stringify(summary),/PRIVATE DRAFT|UNPUBLISHED CHANGE|FF-A|11111111-1111/);assert.deepEqual((await (await readOwner('?project=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')).json()).project,{title:'Private Project Name',purpose:'PRIVATE PROJECT PURPOSE'});assert.equal((await (await readOwner('?project=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')).json()).project,null);assert.equal((await route.POST(req({action:'publish',revision:changed.revision}))).status,400)
 assert.equal((await route.POST(req({action:'save',revision:changed.revision,draft:{...checked.draft,description:'a'.repeat(13000)}}))).status,400)
 assert.equal((await route.POST(req({action:'save',revision:changed.revision,draft:{...checked.draft,heroImage:'a'.repeat(206000)}}))).status,413)
 const updated=await route.POST(req({action:'publish',revision:changed.revision,confirm:true}))
 assert.equal(updated.status,200)
 const final=await updated.json()
 assert.equal((await store.readPublishedWebsite(sql,created.slug)).draft.description,'UNPUBLISHED CHANGE')
 const photo=await getPhoto(created.slug);assert.equal(photo.status,200);assert.equal(photo.headers.get('content-type'),'image/webp');assert.equal(photo.headers.get('cache-control'),'no-store')
 assert.deepEqual(Buffer.from(await photo.arrayBuffer()),Buffer.from(coverData.split(',')[1],'base64'))
 assert.equal((await store.listPublishedWebsiteDirectory(sql))[0].hasHeroImage,true)
 assert.match(await (await get(created.slug)).text(),/alt="Synthetic hosting equipment photo"/)
 const members=load('lib/file-folder-website-members.ts',{'node:crypto':crypto,'@/lib/file-folder-hosted-website':content})
 assert.equal(await members.readMemberWebsite(sql,created.slug),null)
 const enabled=await route.POST(req({action:'membership',revision:final.website.revision,enabled:true,confirm:true}))
 assert.equal(enabled.status,200)
 const enabledBody=await enabled.json()
 const site=await members.readMemberWebsite(sql,created.slug)
 assert.ok(site)
 assert.equal((await get(created.slug)).status,200)
 assert.match(await (await get(created.slug)).text(),/Member register \/ sign in/)
 const registration=await members.registerWebsiteMember(sql,site,{name:'Synthetic member',email:'fixture@example.invalid',password:'unique-test-password',consent:'yes'})
 assert.match(registration.token,/^[A-Za-z0-9_-]{43}$/)
 assert.deepEqual(await members.readWebsiteMember(sql,site,registration.token),{name:'Synthetic member'})
 assert.equal(await members.readWebsiteMember(sql,{...site,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},registration.token),null)
 const duplicate=await members.registerWebsiteMember(sql,site,{name:'Other',email:'FIXTURE@example.invalid',password:'another-password',consent:'yes'})
 assert.equal(duplicate.token,undefined)
 assert.equal((await members.loginWebsiteMember(sql,site,{email:'fixture@example.invalid',password:'wrong-test-password'})).token,undefined)
 const login=await members.loginWebsiteMember(sql,site,{email:'fixture@example.invalid',password:'unique-test-password'})
 assert.match(login.token,/^[A-Za-z0-9_-]{43}$/)
 const liveStatus=await store.getWebsiteOperatingStatus(sql,owner);assert.equal(liveStatus.membersOpen,true);assert.equal(liveStatus.memberCount,1);assert.doesNotMatch(JSON.stringify(liveStatus),/fixture@example|Synthetic member|PRIVATE/);
 const directory=await store.websiteMemberDirectory(sql,owner)
 assert.equal(directory.length,1); assert.equal(directory[0].password_digest,undefined)
 assert.equal((await store.websiteMemberDirectory(sql,other)).length,0)
 await members.logoutWebsiteMember(sql,site,login.token);assert.equal(await members.readWebsiteMember(sql,site,login.token),null)
 assert.match(members.websiteCookie(site,registration.token),/Secure; HttpOnly; SameSite=Lax/)
 // Execute Flame's actual environment adapter against the same SQL-backed owner handler.
 const phone=load('lib/weave-phone-setup.ts',{})
 const flameDirectory=[{title:'Website Studio',href:'/client/website-studio',nextStep:'Review saved website',requirements:'Client owner'}]
 const flameEnvironment=load('lib/flame-environment.ts',{'@/lib/weave-phone-setup':phone,'@/lib/weave-action-search':{getWeaveSearchDirectory:role=>role==='client'?flameDirectory:[],isWeaveSearchRole:()=>true,searchWeaveActions:()=>[]}})
 for(const command of ['check my website status','Could you inspect my member portal please?','is my website published?'])assert.equal(flameEnvironment.flameOperationIntent(command).kind,'check_website_hosting')
 assert.equal(flameEnvironment.flameOperationIntent('do not check my website'),null)
 assert.equal(flameEnvironment.flameOperationIntent('publish my website'),null)
 let websiteReads=0,websiteWrites=0
 const blockedAdapter=()=>{throw Error('An unrelated instrument was opened')}
 const flameRuntime=load('lib/flame-environment-runtime.ts',{'next/server':{NextRequest:Request},'@/lib/file-folder-capability-graph':{},'@/lib/file-folder-productive-infrastructure':{},'@/lib/workshop-auth':{},'@/lib/flame-institutional-intelligence':{},'@/app/api/bridger/daily-prospect/route':{GET:blockedAdapter,POST:blockedAdapter},'@/app/api/agent/distribution/route':{GET:blockedAdapter},'@/app/api/client/file-folder-world/route':{GET:blockedAdapter},'@/app/api/client/website-studio/route':{GET:request=>{websiteReads++;assert.equal(new URL(request.url).search,'?view=operating');return route.GET(request)},POST:request=>{websiteWrites++;assert.equal(new URL(request.url).pathname,'/api/client/website-studio');return route.POST(request)}},'@/lib/flame-client-records':{readFlameClientRecords:blockedAdapter},'@/lib/flame-environment':flameEnvironment})
 const flameRequest=new Request('https://weave.invalid/api/personal-flame',{headers:{authorization:'Bearer fixture'}})
 const preview=await flameRuntime.runFlameEnvironment(flameRequest,'client','check my website status',true)
 assert.equal(preview.state,'ready');assert.equal(websiteReads,0)
 assert.equal((await flameRuntime.runFlameEnvironment(flameRequest,'agent','check my website')).state,'blocked');assert.equal(websiteReads,0)
 const inspected=await flameRuntime.runFlameEnvironment(flameRequest,'client','check my website status')
 assert.equal(inspected.state,'verified');assert.match(inspected.summary,/published.*open.*1 registered/);assert.doesNotMatch(inspected.summary,/fixture@example|PRIVATE|Synthetic member/);assert.equal(inspected.navigate,undefined)
 identity=b;assert.match((await flameRuntime.runFlameEnvironment(flameRequest,'client','check my website')).summary,/not started.*0 registered/)
 const help='Help me host my own website'
 assert.equal(flameEnvironment.flameOperationIntent(help).kind,'website_setup')
 assert.equal(flameEnvironment.flameOperationIntent('I want to build my own platform').kind,'website_setup')
 const guide=await flameRuntime.runFlameEnvironment(flameRequest,'client',help)
 assert.equal(guide.state,'verified');assert.match(guide.summary,/Build Parts.*Part Systems/);assert.match(guide.summary,/custom domains.*not automatically configured/i)
 assert.equal(websiteWrites,0);assert.equal(await store.getWebsiteDraft(sql,other),null)
 const command='Save my private website draft: Broker Studio | Welcome to Broker Studio | Client member platform and service information | platform'
 assert.equal(flameEnvironment.flameOperationIntent(command).draft.name,'Broker Studio')
 const review=await flameRuntime.runFlameEnvironment(flameRequest,'client',command,true)
 assert.equal(review.kind,'execution');assert.equal(review.state,'ready');assert.equal(websiteWrites,0)
 assert.equal((await flameRuntime.runFlameEnvironment(flameRequest,'agent',command)).state,'blocked');assert.equal(websiteWrites,0)
 assert.equal((await flameRuntime.runFlameEnvironment(flameRequest,'client','Save my private website draft: invalid')).state,'blocked');assert.equal(websiteWrites,0)
 assert.equal(flameEnvironment.flameOperationIntent('do not save my private website draft: x | y | z | studio'),null)
 const savedByEcho=await flameRuntime.runFlameEnvironment(flameRequest,'client',command)
 assert.equal(savedByEcho.state,'verified');assert.match(savedByEcho.summary,/not public/);assert.equal(websiteWrites,1)
 const draftB=await store.getWebsiteDraft(sql,other)
 assert.equal(draftB.draft.name,'Broker Studio');assert.equal(draftB.revision,1);assert.equal(draftB.published,false);assert.equal(draftB.membersEnabled,false)
 assert.equal(await store.readPublishedWebsite(sql,draftB.slug),null)
 assert.equal((await flameRuntime.runFlameEnvironment(flameRequest,'client',command)).state,'blocked');assert.equal(websiteWrites,1)
 assert.equal((await store.getWebsiteDraft(sql,other)).draft.name,'Broker Studio')
 identity=pro;assert.equal((await flameRuntime.runFlameEnvironment(flameRequest,'client',command)).state,'blocked');assert.equal(websiteWrites,1)
 identity=a;assert.equal((await flameRuntime.runFlameEnvironment(flameRequest,'client',command)).state,'blocked');assert.equal(websiteWrites,1)

 identity=a;shield=true;assert.equal((await flameRuntime.runFlameEnvironment(flameRequest,'client','check my website')).state,'blocked');shield=false
 const memberRoute=load('app/web/[slug]/members/route.ts',{'@/lib/client-file-folder':{getFileFolderDb:()=>sql},'@/lib/request-origin':{trustedMutationOrigin:r=>r.headers.get('origin')==='https://weave.invalid'},'@/lib/weave-infrastructure':{getDivineShieldState:async()=>({active:false})},'@/lib/file-folder-website-members':members})
 const memberContext={params:Promise.resolve({slug:created.slug})}
 const memberUrl='https://weave.invalid/web/'+created.slug+'/members'
 const form=(data,origin='https://weave.invalid',cookie='')=>new Request(memberUrl,{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded',cookie},body:new URLSearchParams(data)})
 const anon=await memberRoute.GET(new Request(memberUrl),memberContext)
 assert.equal(anon.status,200);assert.match(await anon.text(),/Create member account/);assert.match(anon.headers.get('content-security-policy'),/form-action 'self'/)
 const denied=await memberRoute.POST(form({action:'register',email:'x@example.invalid',name:'X',password:'synthetic-password',consent:'yes'},'https://other.invalid'),memberContext);assert.equal(denied.status,403)
 const signedUp=await memberRoute.POST(form({action:'register',email:'route@example.invalid',name:'Route Member',password:'synthetic-route-password',consent:'yes'}),memberContext)
 assert.equal(signedUp.status,303);assert.match(signedUp.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Lax/)
 const cookie=signedUp.headers.get('set-cookie').split(';')[0]
 const loggedIn=await memberRoute.GET(new Request(memberUrl,{headers:{cookie}}),memberContext)
 assert.match(await loggedIn.text(),/Welcome, Route Member/)
 const signedOut=await memberRoute.POST(form({action:'logout'},'https://weave.invalid',cookie),memberContext)
 assert.equal(signedOut.status,303);assert.match(signedOut.headers.get('set-cookie'),/Max-Age=0/)
 const afterSignOut=await memberRoute.GET(new Request(memberUrl,{headers:{cookie}}),memberContext)
 assert.match(await afterSignOut.text(),/Create member account/)
 const unpublished=await route.POST(req({action:'unpublish',revision:enabledBody.website.revision,confirm:true}))
 assert.equal(unpublished.status,200);assert.equal((await get(created.slug)).status,404);assert.equal((await getPhoto(created.slug)).status,404);assert.equal(await members.readMemberWebsite(sql,created.slug),null);const down=await store.getWebsiteOperatingStatus(sql,owner);assert.equal(down.publicPath,null);assert.equal(down.membersOpen,false);assert.equal(down.memberCount,2)
 // A suspended owner's previously published page also fails closed.
 const saved=(await unpublished.json()).website
 await route.POST(req({action:'publish',revision:saved.revision,confirm:true}))
 await db.exec(`RESET ROLE;UPDATE users SET is_active=false WHERE id='${a}';SET ROLE weave_web_fixture_app;`)
 assert.equal((await get(created.slug)).status,404);assert.equal((await getPhoto(created.slug)).status,404)
 assert.equal(await store.resolveWebsiteOwner(sql,a),null)
 assert.equal((await readOwner('?view=operating')).status,403)
 // Incomplete owner-installed purchase metadata is not repaired by an
 // inspection request and never grants access based on an unverified amount.
 await db.exec(`RESET ROLE;ALTER TABLE file_folder_purchases DROP COLUMN amount_usdt;SET ROLE weave_web_fixture_app;`)
 await assert.rejects(store.resolveWebsiteOwner(sql,premium),/purchase schema requires Administrations review/)
 identity=premium;assert.equal((await readOwner('?view=operating')).status,503)
 const [missing]=await sql`SELECT to_regclass('file_folder_purchases') IS NOT NULL AS installed,NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('file_folder_purchases') AND attname='amount_usdt' AND NOT attisdropped) AS still_missing`
 assert.equal(missing.installed,true);assert.equal(missing.still_missing,true,'inspection never adds missing purchase column')
 console.log('Website Studio: restricted PostgreSQL owner boundaries, verified Premium/Plus with pending Pro, no DDL on missing metadata, operating summary, native Flame setup and new owner-only private draft, realistic cover publication, private project brief, private draft, explicit publish, separate live snapshot, safe HTML, stale revision, unpublish, suspended owner and maintenance passed.')
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{if(db)await db.close();else if(admin)await admin.end()})
