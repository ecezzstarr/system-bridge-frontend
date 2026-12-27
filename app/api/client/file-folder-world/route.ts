import {flameEnterprisePlan,isFlameIndustry} from '@/lib/flame-enterprise-plan'
import { withFlameUsage } from '@/lib/flame-usage'
import { FLAME_INSTITUTION, resolveFileFolderFlameAction, fileFolderFlameExecution } from '@/lib/company-flame'
import { isFileFolderPlatformKind } from '@/lib/file-folder-platform-projects'
import {getProActivationState} from '@/lib/pro-file-folder-activation'
import {resolveVerifiedClientFileFolderTier} from '@/lib/client-file-folder-tier'
import {getActiveProRegionalManager} from '@/lib/pro-regional-manager-activation'
import { equipmentClass,isInstallableEquipment,equipmentPrice } from '@/lib/file-folder-equipment'
import { allowedBuildPartSystems } from '@/lib/file-folder-build-compatibility'
import { NextRequest, NextResponse } from 'next/server'
import { issueWeaveReceipt } from '@/lib/weave-receipts'
import { getFileFolderDb, ensureClientFileFolderSchema } from '@/lib/client-file-folder'
import { resolveClientToken } from '@/lib/client-vault'
import { ensureClientMoneyEnvironment } from '@/lib/client-money-environment'
import {
  ensureFileFolderWorldSchema,
  getFileFolderWorldSnapshot,
} from '@/lib/client-file-folder-world'
import { CLIENT_BUILD_SPEED_MAX, effectiveBuildMinutes, getClientBuildEconomy } from '@/lib/client-build-economy'
import { fileFolderMotion } from '@/lib/weave-interaction-motion'
import { recordSystemEvent } from '@/lib/system-events'
import { ensureClientBusinessStoreSchema } from '@/lib/client-business-store'
import { validateFileFolderModuleConnection } from '@/lib/file-folder-module-connections'
import { ensureFileFolderModuleRuntimeSchema, getModuleRuntimeReadiness } from '@/lib/file-folder-module-runtime'

function clean(value: unknown, max = 4000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

async function resolveClientWorld(request: NextRequest) {
  const sql = getFileFolderDb()
  // Activated Pro Regional Managers keep their Agent/Bridger account and
  // privately own a File Folder. Never grant the Client route to those roles.
  if(request.nextUrl.pathname==='/api/pro-regional-manager/file-folder-world'){
    const pro=await getActiveProRegionalManager(request)
    if(!pro)return {sql,error:NextResponse.json({
      error:'An independently verified, active Pro Regional Manager File Folder is required.',
    },{status:403,headers:{'Cache-Control':'private, no-store'}})}
    await ensureFileFolderWorldSchema(sql)
    await ensureFileFolderModuleRuntimeSchema(sql)
    return {sql,
      client:{id:pro.user.id,name:pro.row.account_name,file_number:pro.row.file_number},
      folder:{file_number:pro.row.file_number,workshop_type:'formation',status:'active'},
      proRole:pro.row.source_role,proBusinessName:pro.row.business_name,error:null}
  }
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || null
  const clientId = await resolveClientToken(token, sql)
  if (!clientId) return { sql, error: NextResponse.json({ error: 'Client login required' }, { status: 401 }) }

  await ensureClientFileFolderSchema(sql)
  await ensureFileFolderWorldSchema(sql)
  await ensureFileFolderModuleRuntimeSchema(sql)
  await ensureClientMoneyEnvironment(sql, clientId)

  const [client] = await sql`
    SELECT id,name,file_number
    FROM users
    WHERE id=${clientId}::uuid
      AND role='client'
      AND COALESCE(is_active,true)=true
    LIMIT 1
  `
  if (!client?.file_number) {
    return { sql, error: NextResponse.json({ error: 'Active File Folder required' }, { status: 409 }) }
  }

  const activation=await getProActivationState(String(client.id),String(client.file_number))
  if(activation&&activation.status!=='active'){
    // The pending Pro enrollment restricts only Pro entry, not a separately
    // verified higher-tier Premium/Plus purchase already owned by this Client.
    const verifiedTier=await resolveVerifiedClientFileFolderTier(sql,{
      clientId:String(client.id),fileNumber:String(client.file_number),proActivation:activation,
    })
    if(verifiedTier!=='premium'&&verifiedTier!=='plus')
      return {sql,error:NextResponse.json({
        error:'Your private Pro File Folder requires signed agreement, business plan and verified 680 USDT TRC-20 activation.',
        gate:'construction',activation,activationUrl:'/client/pro-activation',
      },{status:423,headers:{'Cache-Control':'private, no-store'}})}
  }

  const [folder] = await sql`
    SELECT id,file_number,status,workshop_type
    FROM client_file_folders
    WHERE client_id=${client.id}::uuid
      AND file_number=${client.file_number}
      AND status='active'
    LIMIT 1
  `
  if (!folder) {
    return { sql, error: NextResponse.json({ error: 'Main File Folder is not open yet' }, { status: 409 }) }
  }

  return { sql, client, folder, proBusinessName:null, error: null }
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveClientWorld(request)
    if (ctx.error) return ctx.error

    const world = await getFileFolderWorldSnapshot(
      ctx.sql,
      String(ctx.client.id),
      String(ctx.client.file_number),
      ctx.proBusinessName,
    )
    const industry=request.nextUrl.searchParams.get('flameIndustry')
    if(industry!==null){
      if(!isFlameIndustry(industry))return NextResponse.json({error:'Choose a registered Flame industry.'},{status:400,headers:{'Cache-Control':'private, no-store'}})
      return NextResponse.json({success:true,plan:flameEnterprisePlan(industry,world)},{headers:{'Cache-Control':'private, no-store'}})
    }
    const moduleConnections=await ctx.sql`
      SELECT c.id,c.source_system_id,c.target_system_id,c.contract_key,c.status,c.created_at,
        source.title AS source_title,source.system_type AS source_type,
        target.title AS target_title,target.system_type AS target_type
      FROM client_file_folder_system_connections c
      JOIN client_built_systems source ON source.id=c.source_system_id
      JOIN client_built_systems target ON target.id=c.target_system_id
      WHERE c.client_id=${ctx.client.id}::uuid AND c.file_number=${ctx.client.file_number}
      ORDER BY c.created_at DESC
      LIMIT 100
    `
    const moduleRuntimeEvents=await ctx.sql`
      SELECT id,target_system_id,source_event_key,contract_key,event_type,title,status,received_at
      FROM client_file_folder_module_inbox
      WHERE client_id=${ctx.client.id}::uuid AND file_number=${ctx.client.file_number}
      ORDER BY received_at DESC
      LIMIT 100
    `

    return NextResponse.json({
      success: true,
      world: {...world,moduleConnections,moduleRuntimeEvents},
      flame: FLAME_INSTITUTION,
      motion:fileFolderMotion('snapshot'),
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[client/file-folder-world GET]', error)
    return NextResponse.json({ error: 'Unable to load Main File Folder world' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveClientWorld(request)
    if (ctx.error) return ctx.error

    const body = await request.json()
    const action = resolveFileFolderFlameAction(clean(body.action, 80))
    if (!action) return NextResponse.json({ error: 'Unknown File Folder Flame action' }, { status: 400 })
    return await withFlameUsage(String(ctx.client.id),'client','workshop_operation',async()=>{
    const flame = fileFolderFlameExecution(action)
    let receipt = null as Awaited<ReturnType<typeof issueWeaveReceipt>> | null

    if (action === 'connect_modules') {
      const sourceSystemId=clean(body.source_system_id,80)
      const targetSystemId=clean(body.target_system_id,80)
      if(!isUuid(sourceSystemId)||!isUuid(targetSystemId)||sourceSystemId===targetSystemId){
        return NextResponse.json({error:'Choose two different active systems from this File Folder.'},{status:400})
      }
      const systems=await ctx.sql`
        SELECT id,system_type,status
        FROM client_built_systems
        WHERE client_id=${ctx.client.id}::uuid
          AND file_number=${ctx.client.file_number}
          AND id IN (${sourceSystemId}::uuid,${targetSystemId}::uuid)
      `
      const sourceSystem=systems.find((system:any)=>String(system.id)===sourceSystemId)
      const targetSystem=systems.find((system:any)=>String(system.id)===targetSystemId)
      const validation=validateFileFolderModuleConnection({
        sourceType:String(sourceSystem?.system_type||''),
        targetType:String(targetSystem?.system_type||''),
        actorIsClientOwner:true,
        sourceIsActive:sourceSystem?.status==='active',
        targetIsActive:targetSystem?.status==='active',
      })
      if(!validation.ok){
        return NextResponse.json({error:validation.reason},{status:409})
      }
      const readiness=getModuleRuntimeReadiness(validation.contract,String(sourceSystem.system_type),String(targetSystem.system_type))
      const connectionStatus=readiness.adapterAvailable?'active':'configured_pending_runtime_adapter'
      const rows=await ctx.sql`
        INSERT INTO client_file_folder_system_connections(
          client_id,file_number,source_system_id,target_system_id,contract_key,status
        ) VALUES(
          ${ctx.client.id}::uuid,${ctx.client.file_number},
          ${sourceSystemId}::uuid,${targetSystemId}::uuid,
          ${validation.contract},${connectionStatus}
        )
        ON CONFLICT(client_id,file_number,source_system_id,target_system_id)
        DO UPDATE SET contract_key=EXCLUDED.contract_key,status=EXCLUDED.status,updated_at=NOW()
        RETURNING id,source_system_id,target_system_id,contract_key,status,created_at
      `
      return NextResponse.json({
        success:true,
        connection:rows[0],
        flame,
        runtimeNote:readiness.reason,
      },{status:201,headers:{'Cache-Control':'private, no-store'}})
    } else if (action === 'create_platform_project') {
      const kind=clean(body.kind,80)
      const title=clean(body.title,220)
      const purpose=clean(body.purpose,2000)
      if(!isFileFolderPlatformKind(kind)){
        return NextResponse.json({error:'Choose a supported platform direction.'},{status:400})
      }
      if(title.length<3){
        return NextResponse.json({error:'Name the platform you want to build (at least 3 characters).'},{status:400})
      }
      const [{project_count}]=await ctx.sql`
        SELECT COUNT(*)::int AS project_count
        FROM client_file_folder_platform_projects
        WHERE client_id=${ctx.client.id}::uuid
          AND file_number=${ctx.client.file_number}
      `
      if(Number(project_count)>=10){
        return NextResponse.json({error:'This File Folder has reached the limit of ten platform plans. Continue the existing projects before creating another.'},{status:409})
      }
      const created=await ctx.sql`
        INSERT INTO client_file_folder_platform_projects(client_id,file_number,kind,title,purpose)
        VALUES(
          ${ctx.client.id}::uuid,${ctx.client.file_number},${kind},${title},${purpose||null}
        )
        ON CONFLICT DO NOTHING
        RETURNING id
      `
      if(!created.length){
        return NextResponse.json({error:'You already own a platform project with that name.'},{status:409})
      }
    } else if (action === 'set_business_formation') {
      await ensureClientBusinessStoreSchema(ctx.sql)
      const businessName = clean(body.business_name, 220)
      const sector = clean(body.sector, 160)
      const purpose = clean(body.purpose, 2400)
      const customerDescription = clean(body.customer_description, 1600)
      const operatingModel = clean(body.operating_model, 120)

      if (!businessName) {
        return NextResponse.json({ error: 'Name the business you are forming.' }, { status: 400 })
      }

      await ctx.sql`
        INSERT INTO client_business_formations (
          client_id,file_number,business_name,sector,purpose,
          customer_description,operating_model,formation_state,updated_at
        )
        VALUES (
          ${ctx.client.id}::uuid,
          ${ctx.client.file_number},
          ${businessName},
          ${sector || null},
          ${purpose || null},
          ${customerDescription || null},
          ${operatingModel || null},
          'forming',
          NOW()
        )
        ON CONFLICT (client_id) DO UPDATE SET
          file_number=EXCLUDED.file_number,
          business_name=EXCLUDED.business_name,
          sector=EXCLUDED.sector,
          purpose=EXCLUDED.purpose,
          customer_description=EXCLUDED.customer_description,
          operating_model=EXCLUDED.operating_model,
          formation_state='forming',
          updated_at=NOW()
      `

      await ctx.sql`
        UPDATE users
        SET business_name=${businessName}
        WHERE id=${ctx.client.id}::uuid
          AND role='client'
      `

      await ctx.sql`
        UPDATE client_business_stores
        SET
          name=${businessName},
          description=COALESCE(${purpose || null},description),
          updated_at=NOW()
        WHERE client_id=${ctx.client.id}::uuid
          AND file_number=${ctx.client.file_number}
      `

      await recordSystemEvent({
        eventType: 'client_business_formation_defined',
        actorId: String(ctx.client.id),
        actorRole: ctx.proRole || 'client',
        subjectType: 'client_file_folder',
        subjectId: String(ctx.client.file_number),
        source: 'file-folder-business-formation',
        payload: {
          businessName,
          sector: sector || null,
          operatingModel: operatingModel || null,
        },
      })
    } else if (action === 'purchase_item') {
      const itemKey = clean(body.item_key, 80)
      const quantity = Math.max(1, Math.min(25, Number(body.quantity) || 1))

      const [item] = await ctx.sql`
        SELECT item_key,name,category,build_effect,price_flame_coin
        FROM weave_file_folder_items
        WHERE item_key=${itemKey}
          AND published=true
        LIMIT 1
      `
      if (!item) return NextResponse.json({ error: 'Build item not found' }, { status: 404 })

      if(equipmentClass(item)==='included')return NextResponse.json({error:'This Customer Door component is supplied with formation and is not sold separately.'},{status:409})
      const unitPrice = equipmentPrice(item.price_flame_coin)
      if(unitPrice===null)return NextResponse.json({error:'This equipment has no valid published price.'},{status:409})
      const total = unitPrice * quantity

      const rows = await ctx.sql`
        WITH debited AS (
          UPDATE wallets
          SET
            balance_trx=balance_trx-${total},
            updated_at=NOW()
          WHERE user_id=${ctx.client.id}::uuid
            AND is_primary=true
            AND balance_trx >= ${total}
          RETURNING balance_trx
        ),
        inventory AS (
          INSERT INTO client_file_folder_inventory (
            client_id,file_number,item_key,quantity,updated_at
          )
          SELECT
            ${ctx.client.id}::uuid,
            ${ctx.client.file_number},
            ${itemKey},
            ${quantity},
            NOW()
          FROM debited
          ON CONFLICT (client_id,item_key)
          DO UPDATE SET
            quantity=client_file_folder_inventory.quantity+${quantity},
            file_number=EXCLUDED.file_number,
            updated_at=NOW()
          RETURNING quantity
        ),
        purchase AS (
          INSERT INTO client_file_folder_item_orders (
            client_id,file_number,item_key,quantity,
            unit_price_flame_coin,total_price_flame_coin,
            wallet_balance_after,status
          )
          SELECT
            ${ctx.client.id}::uuid,
            ${ctx.client.file_number},
            ${itemKey},
            ${quantity},
            ${unitPrice},
            ${total},
            balance_trx,
            'completed'
          FROM debited
          RETURNING id
        )
        SELECT
          (SELECT balance_trx FROM debited LIMIT 1) AS balance_after,
          (SELECT quantity FROM inventory LIMIT 1) AS inventory_quantity,
          (SELECT id FROM purchase LIMIT 1) AS order_id
      `

      if (!rows[0]?.order_id) {
        return NextResponse.json({
          error: `Insufficient Main Client Wallet balance for ${item.name}`,
        }, { status: 409 })
      }
      receipt = await issueWeaveReceipt({
        userId: String(ctx.client.id),
        kind: 'purchase',
        source: 'file_folder_build_market',
        sourceId: String(rows[0].order_id),
        amount: total,
        currency: 'Flame Coin',
        status: 'completed',
        description: `${quantity} × ${item.name}`,
        metadata: { itemKey, quantity, unitPrice, balanceAfter: Number(rows[0].balance_after || 0), fileNumber: ctx.client.file_number },
        sql: ctx.sql,
      })
    } else if (action === 'start_build') {
      const blueprintKey = clean(body.blueprint_key, 80)
      const customTitle = clean(body.title, 220)
      const purpose = clean(body.purpose, 2000)

      const [formation] = await ctx.sql`
        SELECT business_name,sector,purpose AS business_purpose
        FROM client_business_formations
        WHERE client_id=${ctx.client.id}::uuid
        LIMIT 1
      `

      const [blueprint] = await ctx.sql`
        SELECT *
        FROM weave_file_folder_blueprints
        WHERE blueprint_key=${blueprintKey}
          AND published=true
        LIMIT 1
      `
      if (!blueprint) return NextResponse.json({ error: 'Blueprint not found' }, { status: 404 })

      const economy = await getClientBuildEconomy(ctx.sql, String(ctx.client.id), String(ctx.client.file_number))
      const [doorGate] = await ctx.sql`
        SELECT id,status,completes_at
        FROM client_file_folder_builds
        WHERE client_id=${ctx.client.id}::uuid
          AND file_number=${ctx.client.file_number}
          AND blueprint_key='customer_door'
        ORDER BY created_at DESC
        LIMIT 1
      `
      if (!economy.publicDoorUnlocked && doorGate && (doorGate.status === 'funding_gate' || new Date(doorGate.completes_at).getTime() <= Date.now())) {
        return NextResponse.json({
          error: `Build funding gate: deposit ${economy.requiredToOpenPublicDoorFlameCoin.toLocaleString()} more System Switch to open the first Customer Door and continue new construction.`,
          gate: 'build_funding',
          buildFunding: economy,
        }, { status: 409 })
      }

      if (blueprint.blueprint_key === 'customer_door') {
        const [existingDoor] = await ctx.sql`
          SELECT id,status
          FROM client_file_folder_builds
          WHERE client_id=${ctx.client.id}::uuid
            AND file_number=${ctx.client.file_number}
            AND blueprint_key='customer_door'
          ORDER BY created_at DESC
          LIMIT 1
        `
        const [activeDoor] = await ctx.sql`
          SELECT id
          FROM client_built_systems
          WHERE client_id=${ctx.client.id}::uuid
            AND file_number=${ctx.client.file_number}
            AND system_type='customer_door'
            AND status='active'
          LIMIT 1
        `
        if (existingDoor || activeDoor) {
          return NextResponse.json({ error: 'Your Customer Door is already forming or active.' }, { status: 409 })
        }
      }

      const constructionRequirements:Record<string,{
        systems:Array<{systemType:string;label:string}>
        enterpriseApproval?:boolean
      }> = {
        commerce_storefront:{systems:[{systemType:'customer_door',label:'Customer Door'}]},
        marketplace_network:{systems:[{systemType:'commerce_storefront',label:'Commerce Storefront'}]},
        route_station:{systems:[{systemType:'customer_door',label:'Customer Door'}]},
        creator_booth:{systems:[{systemType:'customer_door',label:'Customer Door'}]},
        broadcast_studio:{systems:[{systemType:'creator_booth',label:'Creator Booth'}]},
        animation_studio:{systems:[{systemType:'creator_booth',label:'Creator Booth'}]},
        music_studio:{systems:[{systemType:'creator_booth',label:'Creator Booth'}]},
        streaming_gate:{systems:[{systemType:'broadcast_studio',label:'Broadcast Studio'}]},
        media_network:{systems:[{systemType:'streaming_gate',label:'Streaming Open Gate'}]},
        enterprise_door:{
          systems:[{systemType:'marketplace_network',label:'Marketplace Network'}],
          enterpriseApproval:true,
        },
        enterprise_hall:{systems:[{systemType:'enterprise_door',label:'Enterprise Door'}],enterpriseApproval:true},
        legion_quarters:{systems:[{systemType:'enterprise_door',label:'Enterprise Door'}],enterpriseApproval:true},
        operations_command:{systems:[{systemType:'enterprise_hall',label:'Enterprise Hall'}],enterpriseApproval:true},
        enterprise_treasury:{systems:[{systemType:'enterprise_hall',label:'Enterprise Hall'}],enterpriseApproval:true},
        distribution_network:{
          systems:[
            {systemType:'operations_command',label:'Operations Command'},
            {systemType:'route_station',label:'Business Route Station'},
          ],
          enterpriseApproval:true,
        },
        enterprise_operating_system:{
          systems:[
            {systemType:'enterprise_hall',label:'Enterprise Hall'},
            {systemType:'operations_command',label:'Operations Command'},
            {systemType:'enterprise_treasury',label:'Enterprise Treasury'},
            {systemType:'distribution_network',label:'Distribution Network'},
          ],
          enterpriseApproval:true,
        },
      }
      const requirement=constructionRequirements[String(blueprint.blueprint_key)]
      if(requirement?.enterpriseApproval){
        const [application]=await ctx.sql`
          SELECT status
          FROM enterprise_applications
          WHERE client_id=${ctx.client.id}::uuid
          LIMIT 1
        `
        if(application?.status!=='approved'){
          return NextResponse.json({
            error:`Administrations must approve Lord/Lady enterprise elevation before ${blueprint.name} can begin.`,
            gate:'enterprise_approval',
          },{status:409})
        }
      }
      for(const dependency of requirement?.systems||[]){
        const [requiredStructure]=await ctx.sql`
          SELECT id
          FROM client_built_systems
          WHERE client_id=${ctx.client.id}::uuid
            AND file_number=${ctx.client.file_number}
            AND system_type=${dependency.systemType}
            AND status='active'
          LIMIT 1
        `
        if(!requiredStructure){
          return NextResponse.json({
            error:`${dependency.label} must finish construction before ${blueprint.name} can begin.`,
            gate:'construction_dependency',
            requiredSystem:dependency.systemType,
          },{status:409})
        }
      }

      const singleInstanceBlueprints=new Set([
        'commerce_storefront','marketplace_network','route_station',
        'creator_booth','broadcast_studio','animation_studio','music_studio','streaming_gate','media_network',
        'enterprise_door','enterprise_hall','legion_quarters','operations_command',
        'enterprise_treasury','distribution_network',
      ])
      if(singleInstanceBlueprints.has(String(blueprint.blueprint_key))){
        const [existingStructure]=await ctx.sql`
          SELECT id,status
          FROM client_file_folder_builds
          WHERE client_id=${ctx.client.id}::uuid
            AND file_number=${ctx.client.file_number}
            AND blueprint_key=${blueprint.blueprint_key}
          ORDER BY created_at DESC
          LIMIT 1
        `
        const [liveStructure]=await ctx.sql`
          SELECT id
          FROM client_built_systems
          WHERE client_id=${ctx.client.id}::uuid
            AND file_number=${ctx.client.file_number}
            AND system_type=${blueprint.system_type}
            AND status='active'
          LIMIT 1
        `
        if(existingStructure||liveStructure){
          return NextResponse.json({error:`${blueprint.name} is already forming or active in this File Folder.`},{status:409})
        }
      }

      const title = customTitle || blueprint.name
      const requiredQty = Number(blueprint.required_item_quantity || 0)
      const requiredItemKey = blueprint.required_item_key || null
      const durationHours = Math.max(1, Number(blueprint.build_hours || 1))
      const { baseMinutes, effectiveMinutes } = effectiveBuildMinutes(durationHours, economy.buildSpeedMultiplier)

      if (requiredItemKey && requiredQty > 0) {
        const started = await ctx.sql`
          WITH consumed AS (
            UPDATE client_file_folder_inventory
            SET
              quantity=quantity-${requiredQty},
              updated_at=NOW()
            WHERE client_id=${ctx.client.id}::uuid
              AND item_key=${requiredItemKey}
              AND quantity >= ${requiredQty}
            RETURNING quantity
          ),
          build AS (
            INSERT INTO client_file_folder_builds (
              client_id,file_number,blueprint_key,title,purpose,
              system_type,status,duration_hours,base_duration_minutes,duration_minutes,speed_multiplier,started_at,completes_at
            )
            SELECT
              ${ctx.client.id}::uuid,
              ${ctx.client.file_number},
              ${blueprint.blueprint_key},
              ${title},
              ${purpose || `Built by ${formation?.business_name || ctx.client.name || 'Client Business'}: ${blueprint.description}`},
              ${blueprint.system_type},
              'building',
              ${durationHours},
              ${baseMinutes},
              ${effectiveMinutes},
              ${economy.buildSpeedMultiplier},
              NOW(),
              NOW() + make_interval(mins => ${effectiveMinutes})
            FROM consumed
            RETURNING id
          )
          SELECT id FROM build
        `

        if (!started[0]?.id) {
          return NextResponse.json({
            error: `This blueprint requires ${requiredQty} × ${blueprint.required_item_key}. Acquire it in the Materials Depot first.`,
          }, { status: 409 })
        }
      } else {
        await ctx.sql`
          INSERT INTO client_file_folder_builds (
            client_id,file_number,blueprint_key,title,purpose,
            system_type,status,duration_hours,base_duration_minutes,duration_minutes,speed_multiplier,started_at,completes_at
          )
          VALUES (
            ${ctx.client.id}::uuid,
            ${ctx.client.file_number},
            ${blueprint.blueprint_key},
            ${title},
            ${purpose || `Built by ${formation?.business_name || ctx.client.name || 'Client Business'}: ${blueprint.description}`},
            ${blueprint.system_type},
            'building',
            ${durationHours},
            ${baseMinutes},
            ${effectiveMinutes},
            ${economy.buildSpeedMultiplier},
            NOW(),
            NOW() + make_interval(mins => ${effectiveMinutes})
          )
        `
      }
    } else if (action === 'apply_build_item') {
      const buildId = clean(body.build_id, 80)
      const itemKey = clean(body.item_key, 80)
      if (!isUuid(buildId) || !itemKey) {
        return NextResponse.json({ error: 'Active build and build item are required' }, { status: 400 })
      }

      const [item] = await ctx.sql`
        SELECT item_key,name,category,build_effect,effect_value
        FROM weave_file_folder_items
        WHERE item_key=${itemKey}
          AND published=true
        LIMIT 1
      `
      if (!item) return NextResponse.json({ error: 'Build item not found' }, { status: 404 })

      if(!isInstallableEquipment(item))return NextResponse.json({error:'Only optional capability modules and boosters can be installed. Required kits are consumed at construction start; Customer Door parts are supplied with formation.'},{status:409})

      const [activeBuild] = await ctx.sql`
        SELECT id,title,status,system_type
        FROM client_file_folder_builds
        WHERE id=${buildId}::uuid
          AND client_id=${ctx.client.id}::uuid
          AND file_number=${ctx.client.file_number}
          AND status='building'
        LIMIT 1
      `
      if (!activeBuild) {
        return NextResponse.json({ error: 'That build is no longer active' }, { status: 409 })
      }

      const effectType = String(item.build_effect || 'component')
      const compatibleSystems=allowedBuildPartSystems(effectType)
      if(compatibleSystems && !compatibleSystems.includes(String(activeBuild.system_type))){
        return NextResponse.json({
          error:`${item.name} is not compatible with ${activeBuild.title}. Install it during a compatible ${effectType.replaceAll('_',' ')} build.`,
          gate:'module_compatibility',
          effectType,
          compatibleSystems,
        },{status:409})
      }
      const effectFactor = effectType === 'speed_boost'
        ? Math.max(1, Number(item.effect_value) || 1)
        : 1

      const applied = await ctx.sql`
        WITH consumed AS (
          UPDATE client_file_folder_inventory
          SET quantity=quantity-1,updated_at=NOW()
          WHERE client_id=${ctx.client.id}::uuid
            AND file_number=${ctx.client.file_number}
            AND item_key=${itemKey}
            AND quantity >= 1
          RETURNING item_key
        ),
        part AS (
          INSERT INTO client_file_folder_build_parts (
            build_id,client_id,file_number,item_key,quantity,effect_type,effect_value,applied_at
          )
          SELECT
            ${buildId}::uuid,
            ${ctx.client.id}::uuid,
            ${ctx.client.file_number},
            ${itemKey},
            1,
            ${effectType},
            ${Number(item.effect_value) || 0},
            NOW()
          FROM consumed
          RETURNING id
        ),
        build_update AS (
          UPDATE client_file_folder_builds
          SET
            purchase_speed_multiplier=CASE
              WHEN ${effectType}='speed_boost'
              THEN LEAST(
                ${CLIENT_BUILD_SPEED_MAX},
                COALESCE(purchase_speed_multiplier,1) * ${effectFactor}
              )
              ELSE COALESCE(purchase_speed_multiplier,1)
            END,
            speed_multiplier=CASE
              WHEN ${effectType}='speed_boost'
              THEN LEAST(
                ${CLIENT_BUILD_SPEED_MAX},
                COALESCE(speed_multiplier,1) * ${effectFactor}
              )
              ELSE COALESCE(speed_multiplier,1)
            END,
            completes_at=CASE
              WHEN ${effectType}='speed_boost' AND completes_at>NOW()
              THEN NOW() + make_interval(secs => GREATEST(60,CEIL(EXTRACT(EPOCH FROM (completes_at-NOW())) / ${effectFactor})::int))
              ELSE completes_at
            END,
            updated_at=NOW()
          WHERE id=${buildId}::uuid
            AND EXISTS (SELECT 1 FROM part)
          RETURNING purchase_speed_multiplier
        )
        SELECT
          (SELECT id FROM part LIMIT 1) AS part_id,
          (SELECT purchase_speed_multiplier FROM build_update LIMIT 1) AS purchase_speed_multiplier
      `

      if (!applied[0]?.part_id) {
        return NextResponse.json({
          error: `Purchase ${item.name} in the Materials Depot or Acceleration Bay before attaching it to this build.`,
        }, { status: 409 })
      }
    } else if (action === 'library_start' || action === 'library_complete') {
      const entryKey = clean(body.entry_key, 80)
      const [entry] = await ctx.sql`
        SELECT entry_key
        FROM client_library_catalog
        WHERE entry_key=${entryKey}
          AND published=true
        LIMIT 1
      `
      if (!entry) return NextResponse.json({ error: 'Library movement not found' }, { status: 404 })

      if (action === 'library_start') {
        await ctx.sql`
          INSERT INTO client_library_progress (client_id,entry_key,status,started_at,updated_at)
          VALUES (${ctx.client.id}::uuid,${entryKey},'in_progress',NOW(),NOW())
          ON CONFLICT (client_id,entry_key)
          DO UPDATE SET
            status=CASE WHEN client_library_progress.status='complete' THEN 'complete' ELSE 'in_progress' END,
            started_at=COALESCE(client_library_progress.started_at,NOW()),
            updated_at=NOW()
        `
      } else {
        await ctx.sql`
          INSERT INTO client_library_progress (client_id,entry_key,status,started_at,completed_at,updated_at)
          VALUES (${ctx.client.id}::uuid,${entryKey},'complete',NOW(),NOW(),NOW())
          ON CONFLICT (client_id,entry_key)
          DO UPDATE SET
            status='complete',
            started_at=COALESCE(client_library_progress.started_at,NOW()),
            completed_at=COALESCE(client_library_progress.completed_at,NOW()),
            updated_at=NOW()
        `
      }
    } else if (action === 'add_system_entry') {
      const systemId = clean(body.system_id, 80)
      const title = clean(body.title, 220)
      const entryBody = clean(body.body, 4000)
      const moduleKey = clean(body.module_key, 120)
      const evidenceType = ['internal','customer_use','visitor_use','fulfilment','delivery','service','revenue'].includes(String(body.evidence_type)) ? String(body.evidence_type) : 'internal'
      const evidenceValue = Number.isFinite(Number(body.evidence_value)) ? Math.max(0,Number(body.evidence_value)) : null
      const evidenceUnit = clean(body.evidence_unit,40)
      if (!systemId || !title) {
        return NextResponse.json({ error: 'System and entry title are required' }, { status: 400 })
      }

      const [system] = await ctx.sql`
        SELECT id,system_type
        FROM client_built_systems
        WHERE id=${systemId}::uuid
          AND client_id=${ctx.client.id}::uuid
          AND status='active'
        LIMIT 1
      `
      if (!system) return NextResponse.json({ error: 'Built system not found' }, { status: 404 })

      await ctx.sql`
        INSERT INTO client_built_system_entries (
          system_id,client_id,entry_type,title,body,status,
          evidence_type,evidence_value,evidence_unit,metadata
        )
        VALUES (
          ${system.id}::uuid,
          ${ctx.client.id}::uuid,
          ${moduleKey || system.system_type},
          ${title},
          ${entryBody || null},
          'open',
          ${evidenceType},
          ${evidenceValue},
          ${evidenceUnit || null},
          ${JSON.stringify({ moduleKey: moduleKey || null, source: 'file_folder_system_host' })}::jsonb
        )
      `
    } else if (action === 'toggle_system_entry') {
      const entryId = clean(body.entry_id, 80)
      const status = body.status === 'done' ? 'done' : 'open'
      const rows = await ctx.sql`
        UPDATE client_built_system_entries
        SET status=${status},completed_at=CASE WHEN ${status}='done' THEN COALESCE(completed_at,NOW()) ELSE NULL END,updated_at=NOW()
        WHERE id=${entryId}::uuid
          AND client_id=${ctx.client.id}::uuid
        RETURNING id
      `
      if (!rows.length) return NextResponse.json({ error: 'System entry not found' }, { status: 404 })
    } else {
      return NextResponse.json({ error: 'Unknown File Folder action' }, { status: 400 })
    }

    const world = await getFileFolderWorldSnapshot(
      ctx.sql,
      String(ctx.client.id),
      String(ctx.client.file_number),
      ctx.proBusinessName,
    )

    return NextResponse.json({
      success: true,
      world,
      motion:fileFolderMotion(action),
      flame,
    }, { headers: { 'Cache-Control': 'private, no-store' } })
    },body=>body.success===true)
  } catch (error) {
    console.error('[client/file-folder-world POST]', error)
    return NextResponse.json({ error: 'File Folder movement failed' }, { status: 500 })
  }
}
