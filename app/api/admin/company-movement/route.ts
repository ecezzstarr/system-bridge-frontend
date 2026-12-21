import {NextRequest, NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {readStabilityWorkYield,validYieldOperation} from '@/lib/stability-work-yield'
import {getPool} from '@/lib/db'
import {BURNING_RIVER_MANIFESTO,companyTimeNextMovements,manifestoEvidenceState} from '@/lib/burning-river-company-time'

export const dynamic = 'force-dynamic'
const headers = {'Cache-Control':'private, no-store', 'Vary':'Authorization'}
const since = "NOW() - ($1::int * INTERVAL '1 day')"

type Section = {available:boolean; rows:Record<string,unknown>[]; note?:string}
type Sources = Record<string,boolean>

/**
 * Read-only Administrations report. Each metric comes from its owning operational
 * record. Missing tables / failed queries are unavailable, NEVER counted as zero.
 * Pending payment, paid inventory, agent-reported sales and fulfilled orders are
 * intentionally distinct. This endpoint does not move money or approve work.
 */
export async function GET(request:NextRequest) {
  const user=await getAuthUser(request)
  if (!user || user.role!=='admin') return NextResponse.json({error:'Administrations access required'},{status:403,headers})
  const params=new URL(request.url).searchParams
  if(params.get('view')==='stability-work-yield'){
    const operation=params.get('operation')
    if(operation!==null&&!validYieldOperation(operation))return NextResponse.json({error:'Select one regional operation.'},{status:400,headers})
    try{
      const data=await readStabilityWorkYield(getPool(),operation)
      return data?NextResponse.json(data,{headers}):NextResponse.json({error:'Regional operation not found.'},{status:404,headers})
    }catch(error){
      console.error('[Stability Work Yield]',error)
      return NextResponse.json({error:'Work Yield records are unavailable.'},{status:503,headers})
    }
  }
  const value=Number(params.get('days')||7)
  const days=[1,7,30,90].includes(value)?value:7
  try {
    const pool=getPool()
    const names=['market_prospect_packages','market_prospect_contacts','market_prospect_outreach',
      'agility_agent_sales','agility_stock_orders','carrier_food_orders','carrier_cake_orders',
      'file_folder_purchases','bridge_deposits','deposits','ledger_entries',
      'weave_regional_daily_checkins','client_file_folders','weave_hope_video_filter_purchases','weave_hope_video_bundle_purchases']
    const available=await pool.query(
      "SELECT "+names.map((_,i)=>"to_regclass('public."+names[i]+"') IS NOT NULL AS t"+i).join(", ")
    )
    const sources:Sources=Object.fromEntries(names.map((n,i)=>[n,available.rows[0]?.['t'+i]===true]))
    const missing:string[]=[]
    async function read(name:string, required:string[], query:string, args:unknown[]=query.includes('$1')?[days]:[]):Promise<Section>{
      if(required.some(n=>!sources[n])){
        const absent=required.filter(n=>!sources[n]).join(', ')
        missing.push(name+': '+absent+' not installed')
        return {available:false,rows:[],note:'Source unavailable: '+absent}
      }
      try {return {available:true,rows:(await pool.query(query,args)).rows}}
      catch(error){
        console.error('[Administrations movement report: '+name+']',error)
        missing.push(name+': query failed')
        return {available:false,rows:[],note:'Report query unavailable; inspect server logs'}
      }
    }

    // A sold package represents one charged purchase; contacts inside it are
    // candidate records, never promises of reachable or interested prospects.
    const prospects=await read('prospects',['market_prospect_packages'],
      "SELECT COUNT(*)::int AS packages, COUNT(DISTINCT purchased_by)::int AS purchasing_bridgers, "+
      "COALESCE(SUM(price_trx),0)::numeric AS spent_flame_coin "+
      "FROM market_prospect_packages WHERE status='sold' AND purchased_at >= "+since)
    const bridgerLeaders=await read('bridgerLeaders',['market_prospect_packages'],
      "SELECT p.purchased_by AS user_id, COALESCE(u.name,'Bridger') AS name, "+
      "COUNT(*)::int AS packages, COALESCE(SUM(p.price_trx),0)::numeric AS spent_flame_coin "+
      "FROM market_prospect_packages p JOIN users u ON u.id=p.purchased_by "+
      "WHERE p.status='sold' AND p.purchased_at >= "+since+
      " GROUP BY p.purchased_by,u.name ORDER BY packages DESC,spent_flame_coin DESC LIMIT 20")
    const prospectContacts=await read('prospectContacts',['market_prospect_packages','market_prospect_contacts'],
      "SELECT COUNT(c.id)::int AS candidates_in_sold_packages "+
      "FROM market_prospect_contacts c JOIN market_prospect_packages p ON p.id=c.package_id "+
      "WHERE p.status='sold' AND p.purchased_at >= "+since)
    const outreach=await read('outreach',['market_prospect_outreach'],
      "SELECT COUNT(*) FILTER (WHERE status IN ('sent','opened','responded','converted'))::int AS attempted, "+
      "COUNT(*) FILTER (WHERE status IN ('responded','converted'))::int AS responded "+
      "FROM market_prospect_outreach WHERE last_activity_at >= "+since)

    // This table is self-reported stock resale. Do not call it a verified
    // bank-receipt or combine its NGN value with company cash settlement.
    const agility=await read('agility',['agility_agent_sales'],
      "SELECT COUNT(*)::int AS recorded_sales, COALESCE(SUM(quantity_packages),0)::int AS recorded_units, "+
      "COALESCE(SUM(total_revenue_ngn),0)::numeric AS recorded_revenue_ngn "+
      "FROM agility_agent_sales WHERE sold_at >= "+since)
    const agentLeaders=await read('agentLeaders',['agility_agent_sales'],
      "SELECT s.agent_id AS user_id,COALESCE(u.name,'Agent') AS name, "+
      "COUNT(*)::int AS recorded_sales,COALESCE(SUM(s.quantity_packages),0)::int AS units "+
      "FROM agility_agent_sales s JOIN users u ON u.id=s.agent_id "+
      "WHERE s.sold_at >= "+since+" GROUP BY s.agent_id,u.name ORDER BY units DESC LIMIT 20")
    const food=await read('carrierFood',['carrier_food_orders'],
      "SELECT COUNT(*) FILTER (WHERE payment_status='paid' AND status='fulfilled')::int AS fulfilled_orders, "+
      "COALESCE(SUM(quantity_packages) FILTER (WHERE payment_status='paid' AND status='fulfilled'),0)::int AS fulfilled_units, "+
      "COALESCE(SUM(food_subtotal_ngn) FILTER (WHERE payment_status='paid' AND status='fulfilled'),0)::numeric AS fulfilled_value_ngn, "+
      "COUNT(*) FILTER (WHERE payment_status='paid' AND status<>'fulfilled' AND status<>'cancelled')::int AS paid_unfulfilled, "+
      "COUNT(*) FILTER (WHERE payment_status='proof_submitted')::int AS payment_proofs_pending "+
      "FROM carrier_food_orders WHERE (fulfilled_at >= "+since+
      " OR created_at >= "+since+")")
    const agentFoodLeaders=await read('agentFoodLeaders',['carrier_food_orders'],
      "SELECT o.agent_id AS user_id,COALESCE(u.name,'Agent') AS name, "+
      "COUNT(*)::int AS fulfilled_orders, COALESCE(SUM(o.quantity_packages),0)::int AS units "+
      "FROM carrier_food_orders o JOIN users u ON u.id=o.agent_id "+
      "WHERE o.payment_status='paid' AND o.status='fulfilled' AND o.fulfilled_at >= "+since+
      " GROUP BY o.agent_id,u.name ORDER BY units DESC LIMIT 20")
    const paidFoodProducts=await read('paidFoodProducts',['carrier_food_orders'],
      "SELECT variant_id AS product, COUNT(*)::int AS orders, "+
      "COALESCE(SUM(quantity_packages),0)::int AS units "+
      "FROM carrier_food_orders WHERE payment_status='paid' AND status='fulfilled' "+
      "AND fulfilled_at >= "+since+" GROUP BY variant_id ORDER BY units DESC LIMIT 20")
    const recordedStockProducts=await read('recordedStockProducts',['agility_agent_sales','agility_stock_orders'],
      "SELECT o.variant_id AS product, COUNT(*)::int AS sales, "+
      "COALESCE(SUM(s.quantity_packages),0)::int AS units "+
      "FROM agility_agent_sales s JOIN agility_stock_orders o ON o.id=s.order_id "+
      "WHERE s.sold_at >= "+since+" GROUP BY o.variant_id ORDER BY units DESC LIMIT 20")
    const foodQueue=await read('foodQueue',['carrier_food_orders'],
      "SELECT COUNT(*) FILTER (WHERE payment_status='paid' AND status NOT IN ('fulfilled','cancelled'))::int AS paid_unfulfilled, "+
      "COUNT(*) FILTER (WHERE payment_status='proof_submitted')::int AS payment_proofs_pending "+
      "FROM carrier_food_orders")
    const cakeQueue=await read('cakeQueue',['carrier_cake_orders'],
      "SELECT COUNT(*) FILTER (WHERE payment_status='paid' AND status NOT IN ('completed','cancelled'))::int AS paid_unfulfilled, "+
      "COUNT(*) FILTER (WHERE payment_status='proof_submitted')::int AS payment_proofs_pending "+
      "FROM carrier_cake_orders")
    const cakes=await read('cakes',['carrier_cake_orders'],
      "SELECT COUNT(*) FILTER (WHERE status='completed' AND payment_status='paid')::int AS fulfilled_orders, "+
      "COALESCE(SUM(quoted_price_ngn) FILTER (WHERE status='completed' AND payment_status='paid'),0)::numeric AS fulfilled_value_ngn, "+
      "COUNT(*) FILTER (WHERE payment_status='paid' AND status NOT IN ('completed','cancelled'))::int AS paid_unfulfilled, "+
      "COUNT(*) FILTER (WHERE payment_status='proof_submitted')::int AS payment_proofs_pending "+
      "FROM carrier_cake_orders WHERE (completed_at >= "+since+" OR created_at >= "+since+")")
    const stock=await read('stock',['agility_stock_orders'],
      "SELECT COUNT(*)::int AS verified_stock_orders, COALESCE(SUM(total_ngn),0)::numeric AS verified_stock_value_ngn "+
      "FROM agility_stock_orders WHERE payment_status='paid' AND COALESCE(payment_verified_at,paid_at) >= "+since)

    // Two historical purchase rails can reference the same File Number.
    // Choose one verified purchase per File Number, favoring the newer rail.
    const parts:string[]=[]
    if(sources.file_folder_purchases)parts.push(
      "SELECT COALESCE(NULLIF(file_number,''),id::text) AS sale_key, amount_trx::numeric AS amount, "+
      "COALESCE(file_folder_tier,'unknown') AS tier, COALESCE(confirmed_at,created_at) AS sold_at, "+
      "bridger_id, 1 AS priority FROM file_folder_purchases WHERE status='confirmed'")
    if(sources.bridge_deposits)parts.push(
      "SELECT COALESCE(NULLIF(file_number,''),id::text) AS sale_key, tier_trx::numeric AS amount, "+
      "'legacy'::text AS tier, COALESCE(verified_at,created_at) AS sold_at, "+
      "bridger_id, 2 AS priority FROM bridge_deposits WHERE status='approved'")
    const folders=parts.length
      ? await read('folders',[],
        "WITH sales AS ("+parts.join(" UNION ALL ")+"), "+
        "deduplicated AS (SELECT *,ROW_NUMBER() OVER (PARTITION BY sale_key ORDER BY priority) AS rn FROM sales) "+
        "SELECT COUNT(*)::int AS confirmed_folders,COUNT(DISTINCT bridger_id)::int AS referring_bridgers, "+
        "COUNT(*) FILTER (WHERE tier='plus')::int AS plus_folders "+
        "FROM deduplicated WHERE rn=1 AND sold_at >= "+since)
      : {available:false,rows:[],note:'No File Folder purchase source installed'} as Section
    if(!parts.length)missing.push('folders: no purchase table installed')
    const folderQueue=await read('folderQueue',['file_folder_purchases'],
      "SELECT COUNT(*) FILTER (WHERE status='pending_admin_confirmation')::int AS awaiting_administration, "+
      "COUNT(*) FILTER (WHERE status='pending_payment')::int AS awaiting_payment "+
      "FROM file_folder_purchases")
    const folderActivation=await read('folderActivation',['file_folder_purchases','client_file_folders'],
      "SELECT COUNT(*)::int AS confirmed_without_client "+
      "FROM file_folder_purchases p LEFT JOIN client_file_folders f ON f.file_number=p.file_number "+
      "WHERE p.status='confirmed' AND p.client_id IS NULL AND f.client_id IS NULL")
    const regionalSupport=await read('regionalSupport',['weave_regional_daily_checkins'],
      "SELECT COUNT(*) FILTER (WHERE support_status IN ('open','acknowledged'))::int AS needs_help "+
      "FROM weave_regional_daily_checkins")
    const wallet=await read('wallet',['deposits'],
      "SELECT COUNT(*) FILTER (WHERE status='approved' AND verified_at >= "+since+")::int AS approved_deposits, "+
      "COALESCE(SUM(amount_trx) FILTER (WHERE status='approved' AND verified_at >= "+since+"),0)::numeric AS credited_flame_coin, "+
      "COUNT(*) FILTER (WHERE status='pending')::int AS pending_deposits, "+
      "COUNT(*) FILTER (WHERE status='rejected')::int AS rejected_deposits "+
      "FROM deposits")
    // Settled System Switch wallet purchases for permanent Hope video filters.
    // This is earned platform credit, not independently reconciled NGN cash.
    const videoFilters=await read('videoFilters',['weave_hope_video_filter_purchases'],
      "SELECT COUNT(*)::int AS licenses,COUNT(DISTINCT bridger_id)::int AS paying_bridgers, "+
      "COALESCE(SUM(price_system_switch),0)::numeric AS earned_system_switch "+
      "FROM weave_hope_video_filter_purchases WHERE purchased_at >= "+since)
    const videoFilterBreakdown=await read('videoFilterBreakdown',['weave_hope_video_filter_purchases'],
      "SELECT filter_id,COUNT(*)::int AS licenses, "+
      "COALESCE(SUM(price_system_switch),0)::numeric AS earned_system_switch "+
      "FROM weave_hope_video_filter_purchases WHERE purchased_at >= "+since+
      " GROUP BY filter_id ORDER BY licenses DESC,filter_id LIMIT 20")
    const videoBundles=await read('videoBundles',['weave_hope_video_bundle_purchases'],
      "SELECT COUNT(*)::int AS packages,COUNT(DISTINCT bridger_id)::int AS paying_bridgers, "+
      "COALESCE(SUM(price_system_switch),0)::numeric AS earned_system_switch "+
      "FROM weave_hope_video_bundle_purchases WHERE purchased_at >= "+since)
    const videoBundleBreakdown=await read('videoBundleBreakdown',['weave_hope_video_bundle_purchases'],
      "SELECT bundle_id,COUNT(*)::int AS packages, "+
      "COALESCE(SUM(price_system_switch),0)::numeric AS earned_system_switch "+
      "FROM weave_hope_video_bundle_purchases WHERE purchased_at >= "+since+
      " GROUP BY bundle_id ORDER BY packages DESC,bundle_id LIMIT 10")
    const ledger=await read('ledger',['ledger_entries'],
      "SELECT entry_type, currency, COUNT(*)::int AS events "+
      "FROM ledger_entries WHERE created_at >= "+since+
      " GROUP BY entry_type,currency ORDER BY events DESC LIMIT 16")
    const recent=await read('recent',['ledger_entries'],
      "SELECT entry_type, currency, amount, created_at "+
      "FROM ledger_entries WHERE created_at >= "+since+
      " ORDER BY created_at DESC LIMIT 15")
    const sections={prospects,bridgerLeaders,prospectContacts,outreach,agility,agentLeaders,
      food,cakes,foodQueue,cakeQueue,stock,agentFoodLeaders,paidFoodProducts,recordedStockProducts,
      folders,folderQueue,folderActivation,regionalSupport,wallet,videoFilters,videoFilterBreakdown,videoBundles,videoBundleBreakdown,ledger,recent}
    return NextResponse.json({
      success:true,days,generatedAt:new Date().toISOString(),sources,missing,
      companyTime:{
        manifesto:BURNING_RIVER_MANIFESTO,
        earnings:manifestoEvidenceState(),
        nextMovements:companyTimeNextMovements(sections),
      },
      sections,
      definitions:{
        prospect:'Completed package purchases, not verified human responses',
        agility:'Agent-recorded stock resale; payment is not independently verified by this record',
        fulfilled:'Agent-confirmed paid status plus completed orders only; values exclude delivery fees and are not independently bank reconciled by this report',
        folders:'Confirmed unique File Folder sale keys across current and historical rails',
        wallet:'Approved deposits with verified_at in selected period; pending is the current all-time queue',
        ledger:'Entry counts by type and currency, not revenue or cash balances',
        videoFilters:'Settled individual Hope video-filter wallet purchases denominated in System Switch; not cash reconciliation',
        videoBundles:'Settled Hope Studio bundle purchases denominated in System Switch, with permanent grants; not bank-cash reconciliation'
      }
    },{headers})
  }catch(error){
    console.error('[Administrations movement report]',error)
    return NextResponse.json({error:'Movement records could not be retrieved; no totals have been assumed'},
      {status:503,headers})
  }
}
