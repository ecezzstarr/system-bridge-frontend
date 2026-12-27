import { NextRequest, NextResponse } from 'next/server'
import { getFileFolderDb, ensureClientFileFolderSchema, CJ_DORADO_FILE_NUMBER } from '@/lib/client-file-folder'
import { resolveClientToken, ensureClientVaultSchema } from '@/lib/client-vault'
import { ensureClientWorkshopSchema,ensureCjDoradoWorkshop } from '@/lib/client-system-workshop'
import { ensureClientBusinessStore } from '@/lib/client-business-store'
import { ensureClientVaultLedgerSchema } from '@/lib/client-vault-ledger'
import { ensureClientInternationalPaymentProfile } from '@/lib/client-international-payments'
import { ensureEnterpriseDreamSchema, getEnterpriseDream } from '@/lib/enterprise-dream'
import { ensureClientMoneyEnvironment } from '@/lib/client-money-environment'
import { getFileFolderWorldSnapshot } from '@/lib/client-file-folder-world'
import { resolveVerifiedClientFileFolderTier } from '@/lib/client-file-folder-tier'
import {getProActivationState} from '@/lib/pro-file-folder-activation'
import {getPublishedFileFolderRelease} from '@/lib/file-folder-world-release'

export async function GET(request: NextRequest) {
  try {
    const sql = getFileFolderDb()
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || null
    const clientId = await resolveClientToken(token, sql)
    if (!clientId) return NextResponse.json({ error: 'Client login required' }, { status: 401 })

    await ensureClientFileFolderSchema(sql)
    await ensureClientVaultSchema(sql)
    await ensureClientWorkshopSchema(sql)
    await ensureEnterpriseDreamSchema(sql)

    const [client] = await sql`
      SELECT
        id,
        name,
        email,
        whatsapp_number AS phone,
        business_name,
        file_number,
        COALESCE(referred_by, referred_by_bridger_id) AS assigned_bridger_id
      FROM users
      WHERE id = ${clientId}::uuid
      LIMIT 1
    `

    if (!client) return NextResponse.json({ error: 'Client record not found' }, { status: 404 })

    const proGate=client.file_number
      ? await getProActivationState(String(client.id),String(client.file_number)) : null
    // A pending Pro application may not close a previously verified Premium or
    // Plus File Folder. It only gates the specific Pro enrollment.
    if(proGate&&proGate.status!=='active'){
      const existingTier=await resolveVerifiedClientFileFolderTier(sql,{
        clientId:String(client.id),fileNumber:String(client.file_number),proActivation:proGate,
      })
      if(existingTier!=='premium'&&existingTier!=='plus')
        return NextResponse.json({error:'Pro activation is incomplete. Visit the activation workspace.',
          gate:'construction',activation:proGate,activationUrl:'/client/pro-activation'},
          {status:423,headers:{'Cache-Control':'private, no-store'}})
    }

    if (!client.file_number) {
      return NextResponse.json(
        { error: 'File Folder movement required', gate: 'bridge_file_folder' },
        { status: 409 }
      )
    }

    // Both values must match. A File Number or user ID alone never authorizes
    // somebody else's private environment, even after legacy repair.
    const [folder] = await sql`
      SELECT *
      FROM client_file_folders
      WHERE client_id = ${client.id}::uuid
        AND file_number = ${client.file_number}
      LIMIT 1
    `

    if (!folder) {
      // The Client already has a File Number. Do not send an established owner
      // back to purchase: request an ownership reconciliation instead.
      return NextResponse.json(
        {
          error: 'Your File Number is recorded, but the private File Folder ownership record needs Administrations reconciliation. No second purchase is required.',
          gate: 'administration',
          recovery: 'file_folder_ownership_review',
        },
        { status: 409, headers: { 'Cache-Control': 'private, no-store' } }
      )
    }

    if (folder.status !== 'active' || !folder.client_id || String(folder.client_id) !== String(client.id)) {
      return NextResponse.json(
        {
          error: 'Your File Folder exists but System Switch has not been opened for this Client.',
          gate: 'administration',
        },
        { status: 409 }
      )
    }

    if (client.file_number === CJ_DORADO_FILE_NUMBER) await ensureCjDoradoWorkshop(sql)

    const [workshop] = await sql`
      SELECT id, workshop_type, title, description
      FROM client_system_workshops
      WHERE client_id = ${client.id}::uuid
        AND file_number = ${client.file_number}
      LIMIT 1
    `

    if (!workshop || folder.workshop_type === 'pending_personalization') {
      return NextResponse.json(
        {
          error: 'Your first workshop is still being formed from your own interaction.',
          gate: 'personalization',
        },
        { status: 409 }
      )
    }

    // Only an owner with the exact active folder and workshop can initialize
    // their own workspace. The entrance never changes another Client's folder.
    await ensureClientVaultLedgerSchema(sql)
    const money = await ensureClientMoneyEnvironment(sql, client.id)

    const [bridge] = await sql`
      SELECT u.id,u.name,u.username
      FROM users u
      WHERE u.id=${client.assigned_bridger_id || '00000000-0000-0000-0000-000000000000'}::uuid
        AND u.role='bridger'
        AND u.is_active=true
      LIMIT 1
    `
    const agents = await sql`
      SELECT u.id,u.name,u.username,u.departmental_code
      FROM client_workshop_agents a
      JOIN users u ON u.id=a.agent_id
      WHERE a.workshop_id=${workshop.id}::uuid
        AND a.active=true
        AND u.role='agent'
        AND u.is_active=true
      ORDER BY u.name
    `
    const [report] = await sql`
      SELECT id,summary,insights,recommended_actions,source_message_count,created_at
      FROM bridge_ai_reports
      WHERE client_id=${client.id}::uuid
      ORDER BY created_at DESC
      LIMIT 1
    `
    const store = await ensureClientBusinessStore(sql,client.id,client.file_number,client.business_name||client.name,workshop.workshop_type==='crypto_exchange')
    const items=store?await sql`SELECT id,name,description,price,currency,offer_type,enabled FROM client_store_items WHERE store_id=${store.id}::uuid ORDER BY created_at DESC`:[]
    const privateDrafts=store?await sql`
      SELECT i.id,i.name,i.description,i.price,i.currency,i.offer_type,i.created_at FROM client_store_items i
      WHERE i.store_id=${store.id}::uuid AND i.enabled=false AND to_jsonb(i)->>'echo_private_draft'='true'
      ORDER BY i.created_at DESC LIMIT 50
    `:[]
    const orders=store?await sql`SELECT id,item_id,customer_name,customer_contact,customer_wallet,payment_reference,amount,currency,status,payment_status,created_at FROM client_store_orders WHERE store_id=${store.id}::uuid ORDER BY created_at DESC LIMIT 20`:[]
    const customerDoorSystems=store?await sql`
      SELECT
        s.id AS system_id,s.system_type,s.title,s.status,
        COALESCE(p.public_label,s.title) AS public_label,
        p.public_summary,
        COALESCE(p.enabled,false) AS public_enabled,
        p.published_at
      FROM client_built_systems s
      LEFT JOIN client_customer_door_systems p
        ON p.system_id=s.id
       AND p.store_id=${store.id}::uuid
      WHERE s.client_id=${client.id}::uuid
        AND s.file_number=${client.file_number}
        AND s.status='active'
        AND s.system_type<>'customer_door'
      ORDER BY COALESCE(p.enabled,false) DESC,s.activated_at DESC
    `:[]
    const internationalPayments=await ensureClientInternationalPaymentProfile(sql,client.id)
    const withdrawals=await sql`SELECT id,amount,currency,destination,status,COALESCE(created_at,requested_at) AS created_at FROM client_vault_withdrawals WHERE client_id=${client.id}::uuid ORDER BY COALESCE(created_at,requested_at) DESC LIMIT 20`
    const enterpriseState=await getEnterpriseDream(sql,client.id)
    const fileFolderWorld=await getFileFolderWorldSnapshot(sql,client.id,client.file_number)

    // A single owner-scoped resolver is shared by the private File Folder,
    // tier themes and Client employment environments. Older folder_issued
    // purchases and verified higher tiers can no longer silently fall back to
    // Standard or be downgraded by a later Pro activation.
    const fileFolderTier=await resolveVerifiedClientFileFolderTier(sql,{
      clientId:String(client.id),
      fileNumber:String(client.file_number),
      fallbackFlameCoin:Number(fileFolderWorld.buildFunding.initialFileFolderFlameCoin),
      proActivation:proGate,
    })

    const workshopType=workshop.workshop_type
    const isCrypto=workshopType==='crypto_exchange'
    const isEnterprise=workshopType==='enterprise_dream'
    const modules=isCrypto
      ? ['Market','Buy','Sell','Holdings','Orders','Activity','Business Store','International Payments','Business Formation','Technology']
      : isEnterprise
        ? ['Enterprise Dream','Legions','Profit & Livelihood','Sector Movement','Business Store','International Payments','Business','Technology']
        : ['Interaction','Formation','Business Store','International Payments','Business','Technology','Productivity']

    const enterprise={
      position:folder.weave_position||'client',
      enterprise_status:folder.enterprise_status||enterpriseState.application?.status||'none',
      workshop_type:workshopType,
      enterprise_name:folder.enterprise_name||enterpriseState.application?.enterprise_name||null,
      sector:folder.enterprise_sector||enterpriseState.application?.sector||null,
      application:enterpriseState.application,
      legions:enterpriseState.legions,
    }

    const globalRelease=await getPublishedFileFolderRelease()
    return NextResponse.json({
      success:true,
      verified:true,
      file_folder_world_release:{version:Number(globalRelease.version),config:globalRelease.config},
      client:{id:client.id,name:client.name,email:client.email,business_name:client.business_name,file_number:client.file_number},
      file_folder:folder,
      file_folder_world:fileFolderWorld,
      build_funding:fileFolderWorld.buildFunding,
      file_folder_tier:fileFolderTier,
      premium_dj_enabled:fileFolderTier==='premium'||fileFolderTier==='plus',
      vault:{
        balance:money.vault.balance,
        currency:money.vault.currency,
        withdrawals,
        siblings_funds:money.siblingsFunds,
        main_wallet:money.mainWallet,
      },
      workshop:{
        type:workshopType,
        title:workshop.title,
        status:folder.status,
        purpose:workshop.description || 'This workshop continues the specific movement recognized from this Client’s own interaction.',
        modules
      },
      enterprise,
      business_store:store?{...store,items,orders,private_drafts:privateDrafts,customer_door_systems:customerDoorSystems,public_url:`/market/${store.public_slug}`} : null,
      international_payments:internationalPayments,
      bridge:bridge||null,
      approved_agents:agents,
      bridge_ai:{available:true,name:'Bridge AI',purpose:'Your Client AI support continuing from the crossing into this File Folder, your builds and your live systems.',continuity:'crossing_to_client',last_report:report||null}
    }, {headers:{'Cache-Control':'private, no-store'}})
  } catch(error){
    console.error('[client/system-switch] error:',error instanceof Error?error.message:'unknown error')
    const code=typeof error==='object'&&error!==null&&'code' in error?String(error.code):''
    if(['42501','42P01','42703'].includes(code)||error instanceof Error&&/schema requires Administrations review/.test(error.message))
      return NextResponse.json({error:'The File Folder workspace is temporarily unavailable while Administrations restores its system access. Your recorded ownership remains; do not purchase another File Folder.',code:'FILE_FOLDER_WORKSPACE_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'private, no-store'}})
    return NextResponse.json({error:'Unable to open System Switch'},{status:500,headers:{'Cache-Control':'private, no-store'}})
  }
}