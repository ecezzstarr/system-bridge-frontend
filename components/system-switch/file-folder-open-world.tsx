'use client'
import {openEchoInWorkspace} from '@/lib/echo-workspace'
import {FlameSubscriptionPanel,notifyFlameUsage} from '@/components/flame-subscription'
import { FlameInfrastructureCore } from '@/components/flame-infrastructure-core'
import { deriveProductiveInfrastructure } from '@/lib/file-folder-productive-infrastructure'
import { UsdValue, useUsdValue } from '@/components/usd-value'
import { equipmentClass,isInstallableEquipment,equipmentPrice } from '@/lib/file-folder-equipment'
import { equipmentPurchaseQuote,equipmentPurchaseTotal,exactCommittedPurchase,pendingEquipmentPurchaseKey,readPendingEquipmentPurchase,type EquipmentPurchaseRequest } from '@/lib/file-folder-purchase-continuity'
import { EquipmentRender } from './file-folder-equipment-render'
import { isBuildPartCompatible } from '@/lib/file-folder-build-compatibility'
import { quoteFileFolderBlueprint } from '@/lib/file-folder-build-quote'
import GenerativeFormationWorkshop from './generative-formation-workshop'
import WebsiteOperatingInstrument from './website-operating-instrument'
import FileFolderPlatformProjectStudio from './file-folder-platform-project-studio'
import FileFolderProOperatingWorld from './file-folder-pro-operating-world'
import FileFolderPlusRadiantWorld from './file-folder-plus-radiant-world'
import FileFolderStandardLivingWorld from './file-folder-standard-living-world'
import FileFolderPremiumWorld from './file-folder-premium-world'
import {resolveFileFolderAppearance,type FileFolderWorldAppearance} from '@/lib/file-folder-world-presets'
import { type FileFolderPlatformKind } from '@/lib/file-folder-platform-projects'
import { buildFormationProgress } from '@/lib/file-folder-world-runtime'
import { visiblePoll } from '@/lib/visible-poll'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Boxes,
  ChevronRight,
  Clock3,
  Coins,
  Hammer,
  Library,
  PackageOpen,
  Plus,
  Store,
  Workflow,
  CheckCircle2,
  Zap,
} from 'lucide-react'
import Link from 'next/link'
import {fileFolderWorkshopNextStep,WEAVE_INDUSTRY_PURPOSE} from '@/lib/weave-workshop-purpose'
import { getClientToken } from '@/lib/client-auth'
import { usePresenceCamera } from '@/components/world/presence-camera'
import { useEnvironmentOrganizer } from '@/components/world/environment-organizer-provider'
import { emitWeaveMotion,fileFolderMotion } from '@/lib/weave-interaction-motion'
import { WEAVE_AI_FILE_FOLDERS,aiFileFolderTerritory,type AiFileFolderIdentity } from '@/lib/file-folder-multiplayer-world'

type Props = {
  clientName: string
  fileNumber: string
  workshopTitle: string
  workshopPurpose?: string | null
  initialWorld: any
  onWorldChange?: (world: any) => void
  onOpenCustomerDoor?: () => void
  initialDistrict?: string
  initialBuildId?: string
  formationTools?: {active:boolean;openBuild:(id:string)=>void;openSystem:(id:string)=>void}
  initialAiFileFolders?: AiFileFolderIdentity[]
  pollWorld?: boolean
  pollAi?: boolean
  fileFolderTier?: string
  worldAppearance?: FileFolderWorldAppearance
  embedded?: boolean
  initialInstrument?: string
  mechanizedConsole?: boolean
  worldApiPath?: string
}

const districts = [
  { key: 'workshop_core', label: 'Command Core', icon: Workflow, detail: 'Hold the purpose, authority, resources and next movement of this territory in one command position.' },
  { key: 'blueprint_foundry', label: 'Blueprint Foundry', icon: Boxes, detail: 'Turn an intended capability into a buildable system with defined functions, dependencies and consequence.' },
  { key: 'build_market', label: 'Materials Depot', icon: Store, detail: 'Acquire the primary kits that supply a blueprint before construction begins.' },
  { key: 'parts_workshop', label: 'Parts Workshop', icon: Boxes, detail: 'Acquire capability modules and attach compatible parts to structures while they form.' },
  { key: 'formation_yard', label: 'Formation Yard', icon: Hammer, detail: 'Form the technology through time, install capability parts and watch the territory change with the build.' },
  { key: 'boost_bay', label: 'Boost Bay · Acceleration Bay', icon: Zap, detail: 'Optionally buy and install speed boosters on an active build.' },
  { key: 'active_systems', label: 'Systems in Motion', icon: PackageOpen, detail: 'Operate completed technologies, connect their outputs and preserve the movement they produce.' },
  { key: 'library_district', label: 'Formation Intelligence', icon: Library, detail: 'Understand why each system works, what it can connect to and what larger capability can emerge.' },
]

export { districts as FILE_FOLDER_WORKSHOP_DISTRICTS }

function duration(seconds: number) {
  if (seconds <= 0) return 'Completing…'
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

function branchLabel(district: string) {
  const labels: Record<string,string> = {
    market_district: 'Market Expansion',
    streaming_district: 'Streaming',
    network_district: 'Business Network',
    enterprise_district: 'Enterprise',
    technology_district: 'Technology',
    formation_yard: 'Operations',
    library_district: 'Intelligence',
  }
  return labels[district] || 'System'
}

const CUSTOMER_DOOR_FORMATION=[
  {at:0,label:'Foundation Frame',detail:'Public entrance structure anchored to the Client territory.'},
  {at:15,label:'Client Identity Facade',detail:'Company/platform identity takes its public position.'},
  {at:32,label:'Customer Intake Interface',detail:'Visitor requests and order intent gain an entry path.'},
  {at:50,label:'Service Interface',detail:'Customer movement connects to the Client operation behind the Door.'},
  {at:68,label:'Fulfilment Interface',detail:'Delivery and fulfilment movement gains a recorded path.'},
  {at:88,label:'Public Commissioning',detail:'Door is verified for open-internet visitors.'},
] as const

function customerDoorFormation(progress:number){
  return CUSTOMER_DOOR_FORMATION.map((part,index)=>({...part,state:progress>=part.at?'formed':index===0||progress>=CUSTOMER_DOOR_FORMATION[index-1].at?'forming':'waiting'}))
}

function buildProgress(build:any,now:number){
  return buildFormationProgress(build,now)
}

function operatingEffect(item: any) {
  const value = Number(item.effect_value || 0)
  const effects: Record<string,string> = {
    route_capacity: `Adds ${value || 1} persistent Business Route slot after installation into compatible network infrastructure.`,
    legion_capacity: `Adds ${value || 1} Legion operating positions after installation into compatible enterprise infrastructure.`,
    stream_capacity: `Adds ${value || 1} simultaneous scheduled/live program slots after installation into compatible streaming infrastructure.`,
    audience_capacity: `Adds ${value || 0} points of public audience infrastructure to the Client streaming environment.`,
    ai_node: 'Adds one persistent AI Flame capability node to the completed system.',
    automation: 'Adds one persistent automation capability node to the completed system.',
    verification: 'Adds one persistent verification/testing capability to the completed system.',
    component: 'Becomes a recorded functional part of the completed system.',
  }
  return effects[String(item.build_effect || 'component')] || 'Becomes recorded capability inside a compatible completed Client system.'
}

export default function FileFolderOpenWorld({
  clientName,
  fileNumber,
  workshopTitle,
  workshopPurpose,
  initialWorld,
  onWorldChange,
  onOpenCustomerDoor,
  initialDistrict = 'workshop_core',
  initialBuildId = '',
  formationTools,
  initialAiFileFolders,
  pollWorld = true,
  pollAi = true,
  fileFolderTier = 'standard',
  worldAppearance,
  embedded = false,
  initialInstrument,
  mechanizedConsole = false,
  worldApiPath = '/api/client/file-folder-world',
}: Props) {
  const { orderFor } = useEnvironmentOrganizer()
  const usd = useUsdValue()
  const [world, setWorld] = useState(initialWorld)
  const [aiFileFolders,setAiFileFolders]=useState<AiFileFolderIdentity[]>(initialAiFileFolders || WEAVE_AI_FILE_FOLDERS)
  const [district, setDistrict] = useState(initialDistrict)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [purchaseReview,setPurchaseReview]=useState<EquipmentPurchaseRequest|null>(null)
  const [pendingPurchase,setPendingPurchase]=useState<EquipmentPurchaseRequest|null>(null)
  const [purchaseStorageError,setPurchaseStorageError]=useState(false)
  const purchaseBusy=useRef(false)
  const purchaseReviewRef=useRef<HTMLDivElement>(null)
  const pendingPurchaseRef=useRef<HTMLDivElement>(null)
  const purchaseStorageKey=pendingEquipmentPurchaseKey(fileNumber,worldApiPath)
  useEffect(()=>{
    setPurchaseReview(null);setPendingPurchase(null);setPurchaseStorageError(false)
    try{setPendingPurchase(readPendingEquipmentPurchase(window.localStorage,purchaseStorageKey))}
    catch{setPurchaseStorageError(true)}
  },[purchaseStorageKey])
  useEffect(()=>{
    const sync=(event:StorageEvent)=>{if(event.key===purchaseStorageKey)try{setPendingPurchase(readPendingEquipmentPurchase(window.localStorage,purchaseStorageKey));setPurchaseReview(null)}catch{setPurchaseStorageError(true)}}
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[purchaseStorageKey])
  useEffect(()=>{
    if(purchaseReview){purchaseReviewRef.current?.scrollIntoView({block:'center',behavior:'auto'});purchaseReviewRef.current?.querySelector('button')?.focus({preventScroll:true})}
    else if(pendingPurchase&&!busy)pendingPurchaseRef.current?.scrollIntoView({block:'center',behavior:'auto'})
  },[purchaseReview,pendingPurchase,busy])


  const [now, setNow] = useState(Date.now())
  const [systemDrafts, setSystemDrafts] = useState<Record<string, string>>({})
  const [systemEvidence, setSystemEvidence] = useState<Record<string, string>>({})
  const [formationDraft,setFormationDraft]=useState({
    business_name:String(initialWorld?.businessFormation?.business_name||workshopTitle||''),
    sector:String(initialWorld?.businessFormation?.sector||''),
    purpose:String(initialWorld?.businessFormation?.purpose||''),
    customer_description:String(initialWorld?.businessFormation?.customer_description||''),
    operating_model:String(initialWorld?.businessFormation?.operating_model||''),
  })
  const [blueprintSearch,setBlueprintSearch]=useState(initialDistrict==='blueprint_foundry'?initialInstrument||'':'')
  const [premiumFocusBlueprint,setPremiumFocusBlueprint]=useState('')
  const [premiumFocusMaterial,setPremiumFocusMaterial]=useState('')
  const [premiumShowAllMaterials,setPremiumShowAllMaterials]=useState(false)
  const [boostTargetId,setBoostTargetId]=useState('')
  const [partTargetId,setPartTargetId]=useState('')
  const [partSearch,setPartSearch]=useState('')
  const [partSelection,setPartSelection]=useState(initialDistrict==='parts_workshop'?initialInstrument||'':'')
  const [focusItem,setFocusItem]=useState(initialInstrument)
  const focusCatalog=(items:any[])=>focusItem&&items.some(item=>item.item_key===focusItem)
    ? items.filter(item=>item.item_key===focusItem) : items
  const clearFocus=focusItem&&<button type="button" className="my-2 min-h-11 underline" onClick={()=>setFocusItem(undefined)}>Show all items</button>
  const [buildDrafts,setBuildDrafts]=useState<Record<string,{title:string;purpose:string}>>({})
  const { recordOutput } = usePresenceCamera()
  const buildStateRef=useRef<Map<string,string>>(new Map())

  useEffect(() => {
    const id = visiblePoll(() => setNow(Date.now()), 5000)
    return () => id()
  }, [])

  useEffect(()=>{
    setWorld(initialWorld)
  },[initialWorld])

  // A physical site tap enters its matching persistent construction record.
  // Keep this panel mounted when navigating so drafts and inventory do not reset.
  useEffect(()=>{
    setDistrict(initialBuildId ? 'formation_yard' : initialDistrict)
  },[initialBuildId,initialDistrict])

  useEffect(()=>{
    if(initialAiFileFolders)setAiFileFolders(initialAiFileFolders)
  },[initialAiFileFolders])

  useEffect(()=>{
    if(!pollAi)return
    const refreshAiWorld=async(signal:AbortSignal)=>{
      try{
        const response=await fetch('/api/world/ai-file-folders',{cache:'no-store',signal})
        const body=await response.json()
        if(!signal.aborted&&response.ok&&Array.isArray(body.agents))setAiFileFolders(body.agents)
      }catch{
        // Preserve the last live directory if the public AI world refresh is interrupted.
      }
    }
    const stop=visiblePoll(refreshAiWorld,15000,true)
    return ()=>stop()
  },[pollAi])

  useEffect(()=>{
    const next=new Map<string,string>()
    for(const build of world?.builds||[]){
      const id=String(build.id||build.blueprint_key||'')
      if(!id)continue
      const status=String(build.status||'')
      const previous=buildStateRef.current.get(id)
      if(previous&&previous!=='complete'&&status==='complete'){
        emitWeaveMotion({
          kind:'emergence',
          label:`${build.title||build.blueprint_name||'System'} commissioned and live`,
          intensity:1.8,
          confirmed:true,
          source:'file-folder-build-completion',
        })
      }
      next.set(id,status)
    }
    buildStateRef.current=next
  },[world?.builds])

  useEffect(() => {
    if(!pollWorld)return
    const refresh = async (signal:AbortSignal) => {
      try {
        const token = getClientToken()
        const response = await fetch(worldApiPath, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',signal,
        })
        const body = await response.json()
        if (!signal.aborted && response.ok && body.world) {
          setWorld(body.world)
          onWorldChange?.(body.world)
        }
      } catch {
        // Keep the current world visible if a background refresh fails.
      }
    }

    const id = visiblePoll(refresh, 20000, false)
    return () => id()
  }, [onWorldChange, pollWorld, worldApiPath])

  const inventory = useMemo(
    () => new Map((world?.inventory || []).map((item: any) => [item.item_key, Number(item.quantity || 0)])),
    [world?.inventory],
  )
  const materialPurpose = useMemo(()=>{
    const map=new Map<string,string[]>()
    for(const blueprint of world?.blueprints||[]){
      if(!blueprint.required_item_key)continue
      const current=map.get(blueprint.required_item_key)||[]
      current.push(blueprint.name)
      map.set(blueprint.required_item_key,current)
    }
    return map
  },[world?.blueprints])

  const recoverPurchase=async(request:EquipmentPurchaseRequest,checkOnly:boolean)=>{
    if(purchaseBusy.current)return false
    purchaseBusy.current=true;setBusy(request.item_key);setMessage('')
    try{
      const token=getClientToken()
      if(!token)throw new Error('Client login required. The saved purchase has not been removed.')
      const response=await fetch(checkOnly?worldApiPath+'?purchaseRequestId='+encodeURIComponent(request.request_id):worldApiPath,{
        method:checkOnly?'GET':'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        ...(checkOnly?{cache:'no-store'}:{body:JSON.stringify(request)}),
      })
      const body=await response.json()
      if(response.ok&&exactCommittedPurchase(body.purchase,request)){
        // Clear only this exact acknowledged purchase. A different tab may
        // have replaced the stored operation; never remove its reference.
        const current=readPendingEquipmentPurchase(window.localStorage,purchaseStorageKey)
        if(current?.request_id===request.request_id)window.localStorage.removeItem(purchaseStorageKey)
        setPendingPurchase(null)
        setMessage('Equipment purchase recorded. Receipt '+body.purchase.receiptNumber+'. No repeat charge.')
        if(body.world){setWorld(body.world);onWorldChange?.(body.world)}
        else{
          try{const r=await fetch(worldApiPath,{headers:{Authorization:'Bearer '+token},cache:'no-store'});const b=await r.json();if(r.ok&&b.world){setWorld(b.world);onWorldChange?.(b.world)}}catch{}
        }
        return true
      }
      if(!checkOnly&&body.purchaseState==='not_committed'){
        const current=readPendingEquipmentPurchase(window.localStorage,purchaseStorageKey)
        if(current?.request_id===request.request_id)window.localStorage.removeItem(purchaseStorageKey)
        setPendingPurchase(null)
        setMessage(body.error||'Purchase did not commit. Review before buying again.')
      }else setMessage(body.error||'Purchase not yet confirmed. Check the original receipt or retry this exact request; do not buy again.')
      return false
    }catch{
      setMessage('Connection interrupted. Your original purchase reference is saved. Check its status or retry the same request.')
      return false
    }finally{purchaseBusy.current=false;setBusy('');notifyFlameUsage()}
  }
  const confirmEquipmentPurchase=async()=>{
    if(!purchaseReview||purchaseBusy.current||purchaseStorageError)return
    const persist=async()=>{try{
      const existing=readPendingEquipmentPurchase(window.localStorage,purchaseStorageKey)
      if(existing){setPendingPurchase(existing);setPurchaseReview(null);setMessage('An earlier purchase is awaiting confirmation.');return}
      window.localStorage.setItem(purchaseStorageKey,JSON.stringify(purchaseReview))
      setPendingPurchase(purchaseReview);setPurchaseReview(null)
    }catch{setPurchaseStorageError(true);setMessage('Cannot safely save the purchase reference. No payment was sent.');return}
    await recoverPurchase(purchaseReview,false)}
    // Where available, serialize confirmation across tabs for this File Folder.
    if(navigator.locks)await navigator.locks.request(purchaseStorageKey,persist);else await persist()
  }
  const act = async (payload: any, key: string, reportError?:(message:string)=>void) => {
    if(payload.action==='purchase_item'){
      if(purchaseBusy.current||purchaseStorageError)return false
      try{
        const previous=readPendingEquipmentPurchase(window.localStorage,purchaseStorageKey)
        if(previous){setPendingPurchase(previous);setMessage('Resolve the original purchase before starting a new one.');return false}
      }catch{setPurchaseStorageError(true);return false}
      const item=(world?.items||[]).find((row:any)=>row.item_key===payload.item_key)
      const quote=equipmentPurchaseQuote(item?.price_flame_coin)
      if(quote===null||!Number.isInteger(payload.quantity)||payload.quantity<1||payload.quantity>25){setMessage('Review a valid equipment price and quantity.');return false}
      setPurchaseReview({action:'purchase_item',item_key:payload.item_key,quantity:payload.quantity,quoted_price:quote,request_id:crypto.randomUUID()})
      return false
    }

    setBusy(key)
    setMessage('')
    try {
      const token = getClientToken()
      if(!token)throw new Error('Client login required.')
      const response = await fetch(worldApiPath, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Movement failed')
      if(!body.world)throw new Error('No updated records returned. Check the File Folder before trying again.')
      setWorld(body.world)
      onWorldChange?.(body.world)
      emitWeaveMotion(body.motion||fileFolderMotion(String(payload?.action||'')))
      setMessage(body.flame?.execution === 'native' ? 'WEAVE Flame recorded your authorized movement.' : 'Movement recorded in the Main File Folder.')
      return true
    } catch (error: any) {
      const label=error?.message||'Movement failed'
      emitWeaveMotion({kind:'interruption',label,intensity:.65,confirmed:true,source:'file-folder'})
      setMessage(label)
      reportError?.(label)
      return false
    } finally {
      setBusy('');notifyFlameUsage()
    }
  }

  // A hidden organizer preference must not erase a Client's working district.
  // Preserve Administration's ordering while keeping every built-in station reachable.
  const visibleDistricts = [...districts].sort((a,b)=>{
    if(a.key==='workshop_core')return -1
    if(b.key==='workshop_core')return 1
    return orderFor(`/client/system-switch#studio:${a.key}`)-orderFor(`/client/system-switch#studio:${b.key}`)
  })
  const enterDistrict=(key:string,target?:string)=>{
    setDistrict(key)
    window.requestAnimationFrame(()=>{
      const workspace=document.getElementById('file-folder-workspace')
      const element=(target&&document.getElementById(target))||workspace
      element?.focus({preventScroll:true})
      element?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})
    })
  }
  useEffect(()=>{
    if(!districts.some(item=>item.key===district))setDistrict('workshop_core')
  },[district])

  const infrastructure=deriveProductiveInfrastructure(world)
  const activeBuilds = (world?.builds || []).filter((build: any) => build.status === 'building')
  const boostTarget=activeBuilds.find((build:any)=>build.id===boostTargetId)||activeBuilds[0]||null
  const orderedBuilds = initialBuildId
    ? [...activeBuilds].sort((a:any,b:any)=>Number(b.id===initialBuildId)-Number(a.id===initialBuildId))
    : activeBuilds
  const buildFunding = world?.buildFunding || null
  const fundingGateLocked = Boolean(buildFunding && !buildFunding.publicDoorUnlocked && world?.customerDoor?.formation_status === 'funding_gate')
  const completedBuilds = (world?.builds || []).filter((build: any) => build.status === 'complete')
  const hasOperatingSystem = (world?.systems || []).some((system: any) => system.status === 'active' && system.system_type !== 'customer_door')
  const hasCustomerDoor = (world?.systems || []).some((system: any) => system.status === 'active' && system.system_type === 'customer_door')
  const hasPurpose = Boolean(String(world?.businessFormation?.purpose || '').trim())
  const nextStep = fileFolderWorkshopNextStep({
    hasPurpose,
    building: activeBuilds.some((build: any) => build.system_type !== 'customer_door' || hasPurpose || hasOperatingSystem),
    hasOperatingSystem,
    hasCustomerDoor,
    customerDoorOpen: hasCustomerDoor && world?.customerDoor?.formation_status === 'selling',
    customerDoorNeedsAttention: fundingGateLocked,
    canOpenCustomerDoor: Boolean(onOpenCustomerDoor),
  })
  const continueBusiness = () => {
    if (nextStep.destination === 'customer_door') {
      onOpenCustomerDoor?.()
      return
    }
    if (nextStep.destination === 'business_formation') {
      document.getElementById('file-folder-business-name')?.focus()
      return
    }
    enterDistrict(nextStep.destination)
  }
  const catalogItems=(world?.items||[]) as any[]
  const itemByKey=new Map(catalogItems.map(item=>[String(item.item_key),item]))
  const availableBuildItems = (world?.inventory || []).filter((item: any) => Number(item.quantity || 0) > 0 && itemByKey.has(String(item.item_key)) && isInstallableEquipment(itemByKey.get(String(item.item_key))))
  const buildPartItems = catalogItems.filter(item=>equipmentClass(item)==='part')
  const includedDoorParts = catalogItems.filter(item=>equipmentClass(item)==='included')
  const focusedDoorPart=includedDoorParts.some(item=>item.item_key===focusItem)
  const buildMarketItems = catalogItems.filter(item=>equipmentClass(item)==='kit')
    .sort((a:any,b:any)=>fileFolderTier==='premium'?Number(b.item_key===premiumFocusMaterial)-Number(a.item_key===premiumFocusMaterial):0)
  const partTarget=activeBuilds.find((build:any)=>build.id===partTargetId)||null
  const filteredParts=buildPartItems.filter(item=>[item.name,item.item_key,item.category,item.description].some(value=>String(value||'').toLowerCase().includes(partSearch.trim().toLowerCase())))
  const selectedPart=filteredParts.find(item=>item.item_key===partSelection)||filteredParts[0]||null
  const partFits=Boolean(partTarget&&selectedPart&&isBuildPartCompatible(String(selectedPart.build_effect||'component'),String(partTarget.system_type)))
  const partCompatibleBlueprints=selectedPart?(world?.blueprints||[]).filter((blueprint:any)=>isBuildPartCompatible(String(selectedPart.build_effect||'component'),String(blueprint.system_type))):[]
  const selectedPartPrice=equipmentPrice(selectedPart?.price_flame_coin)
  const premiumFocusRecord=(world?.blueprints||[]).find((item:any)=>item.blueprint_key===premiumFocusBlueprint)
  const boostItems = (world?.items || []).filter((item: any) => item.build_effect === 'speed_boost')
  const filteredBlueprints = (world?.blueprints || []).filter((blueprint:any)=>{
    const query=blueprintSearch.trim().toLowerCase()
    if(!query)return true
    if(initialInstrument&&blueprintSearch===initialInstrument)return blueprint.blueprint_key===initialInstrument
    return [blueprint.blueprint_key,blueprint.name,blueprint.description,blueprint.district,blueprint.system_type]
      .some(value=>String(value||'').toLowerCase().includes(query))
  })

  return (
    <section className="overflow-clip rounded-[1.35rem] border border-amber-200/10 bg-[#02080d] shadow-[0_30px_100px_rgba(0,0,0,.42)] md:rounded-[2rem]" data-construction-workspace="progressive-site">
      {formationTools&&<GenerativeFormationWorkshop
        key={fileNumber} active={formationTools.active} world={world} now={now} busy={Boolean(busy)}
        theme={(worldAppearance||resolveFileFolderAppearance('standard')).theme}
        onStart={act} onOpenSystem={formationTools.openSystem}
        onOpenBuild={id=>{formationTools.openBuild(id);enterDistrict('formation_yard','ff-build-'+id)}}
        onMaterial={(blueprint,key)=>{
          if(fileFolderTier==='premium'){
            setPremiumFocusBlueprint(blueprint)
            setPremiumFocusMaterial(key)
            setPremiumShowAllMaterials(false)
          }
          enterDistrict('build_market','ff-material-'+key)
        }}
      />}
      <div className="space-y-2 px-4 pt-3">
        <div data-file-folder-flame-access="owner-workspace">
          <FlameInfrastructureCore compact state="linked" detail="Your private File Folder · Owner-authorized systems and workshop operations"/>
          {infrastructure?<div className="mt-2 rounded-xl border border-amber-200/25 bg-[#1b1b18] p-3 text-xs text-amber-100" aria-label="Recorded File Folder formation">
            <p className="mb-2 font-semibold uppercase tracking-wider text-amber-200">Productive infrastructure</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                ['Systems recorded active',infrastructure.activeSystems,'active_systems'],
                ['Builds in formation',infrastructure.formingBuilds,'formation_yard'],
                ['Funding-gated builds',infrastructure.fundingGatedBuilds,'formation_yard'],
                ['Connections recorded active',infrastructure.activeConnections,null],
                ['Awaiting runtime adapter',infrastructure.pendingConnections,null],
                ['Recent runtime inbox events',infrastructure.recentRuntimeEvents,null],
              ].map(([label,value,destination])=>{
                const surface='min-w-0 rounded-lg border border-amber-200/20 bg-white/5 p-2 text-left'
                const contents=<><span className="block text-lg font-semibold tabular-nums">{value??'—'}</span><span className="block leading-4">{label}</span></>
                return typeof destination==='string'?<button key={String(label)} type="button" onClick={()=>enterDistrict(destination)} className={surface+' focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-200'}>{contents}</button>:<div key={String(label)} className={surface}>{contents}</div>
              })}
            </div>
            <div className="mt-3 border-t border-amber-200/20 pt-2">
              <p className="font-semibold">Customer Door · {infrastructure.doorState}</p>
              <p className="mt-1">Active offers: {infrastructure.activeOffers??'Not retrieved'} · Recorded orders: {infrastructure.recordedOrders??'Not retrieved'}</p>
              {onOpenCustomerDoor&&<button type="button" onClick={onOpenCustomerDoor} className="mt-2 min-h-11 rounded-lg border border-amber-200/30 px-3 font-medium">Inspect Customer Door</button>}
            </div>
            <p className="mt-2 leading-5 text-amber-100/80">Records indicate formation, not verified service health, settled payments or profit. A dash means not retrieved.</p>
          </div>:<p className="mt-2 text-xs text-amber-100">Infrastructure records not retrieved.</p>}
          <Link href="/flame" onClick={event=>{if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&openEchoInWorkspace())event.preventDefault()}} className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-amber-200/40 px-4 text-sm font-semibold text-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-200">Talk to Echo</Link>
        </div>
        <FlameSubscriptionPanel />
      </div>
      <details className="ff-construction-overview">
        <summary>Territory overview <span>Identity, network &amp; resources</span></summary>
      <header className="border-b border-amber-100/10 bg-[radial-gradient(circle_at_18%_0%,rgba(249,115,22,.11),transparent_30%),linear-gradient(180deg,rgba(73,45,24,.22),rgba(2,8,13,.02))] px-4 py-4 md:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[8px] font-black uppercase tracking-[0.22em] text-amber-200 md:text-[9px] md:tracking-[0.28em]">Main File Folder · Client-owned enterprise · WEAVE Flame operations</p>
            <h2 className="mt-1 truncate text-lg font-black text-white md:mt-2 md:text-4xl">{world?.businessFormation?.business_name || workshopTitle}</h2>
            <p className="mt-1 truncate text-[9px] font-mono text-slate-500 md:mt-2 md:text-[10px]">{clientName} · {fileNumber}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <span className="rounded-full border border-emerald-300/20 bg-emerald-400/5 px-2.5 py-1 text-[8px] font-black uppercase tracking-[.12em] text-emerald-200">Client control</span>
            <Link href="/flame-event/world" className="text-[10px] font-black text-cyan-200 underline">Return to Weave Open World</Link>
          </div>
        </div>

        <p className="mt-3 hidden max-w-3xl text-xs leading-6 text-slate-400 md:block">{world?.businessFormation?.purpose || workshopPurpose || 'You own the business and decide what to build. WEAVE owns Flame, which operates the authorized technical functions through your Customer Door.'}</p>
        <div className="mt-4 border-y border-cyan-300/10 py-3" data-file-folder-multiplayer-world="human-and-weave-ai">
          <div className="flex items-center justify-between gap-4"><div><p className="text-[8px] font-black uppercase tracking-[.2em] text-cyan-200">File Folder Formation Network</p><p className="mt-1 text-[10px] leading-5 text-slate-400">This private Client formation view can show clearly identified WEAVE AI-operated demonstration territories for reference. Public visitors do not enter this File Folder; outward visibility begins at an opened Customer Door.</p></div><span className="shrink-0 text-[8px] font-black uppercase tracking-wider text-emerald-300">World active</span></div>
          <div className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {aiFileFolders.map(ai=>{const territory=aiFileFolderTerritory(ai);return <div key={territory.territoryId} className="min-w-[min(15rem,82vw)] snap-start border-l border-cyan-300/25 bg-cyan-400/[.025] px-3 py-2" data-ai-demonstration-territory={territory.territoryId}><p className="text-[7px] font-black uppercase tracking-[.16em] text-cyan-300">{territory.operatorLabel}</p><p className="mt-1 text-xs font-black text-white">{territory.publicName}</p><p className="mt-1 text-[8px] text-slate-500">{territory.fileNumber} · {territory.activity}</p><p className="mt-2 text-[9px] leading-4 text-slate-400">{territory.products.join(' · ')}</p><p className="mt-1 text-[8px] font-black text-amber-200">Generated for WEAVE · {territory.generatedSalesFlameCoin.toLocaleString()} FC</p></div>})}
          </div>
        </div>

        <div className="mt-3 flex gap-4 overflow-x-auto border-y border-amber-100/10 py-2.5 text-[8px] uppercase tracking-wider text-stone-500 md:mt-5 md:grid md:grid-cols-4 md:gap-2 md:border-0 md:py-0 md:text-center md:text-[10px]">
          <div className="flex shrink-0 items-baseline gap-1.5 md:block md:rounded-xl md:border md:border-amber-300/15 md:bg-amber-400/5 md:px-4 md:py-3">
            <span className="text-base font-black text-amber-100 md:mt-1 md:block md:text-xl">{activeBuilds.length}</span><span className="text-amber-300">Building</span>
          </div>
          <div className="flex shrink-0 items-baseline gap-1.5 md:block md:rounded-xl md:border md:border-emerald-300/15 md:bg-emerald-400/5 md:px-4 md:py-3">
            <span className="text-base font-black text-emerald-100 md:mt-1 md:block md:text-xl">{world?.systems?.length || 0}</span><span className="text-emerald-300">Live</span>
          </div>
          <div className="flex shrink-0 items-baseline gap-1.5 md:block md:rounded-xl md:border md:border-violet-300/15 md:bg-violet-400/5 md:px-4 md:py-3">
            <span className="text-[10px] font-black uppercase text-white md:mt-1 md:block md:text-xs">{world?.customerDoor?.formation_status || 'forming'}</span><span className="text-violet-300">Door</span>
          </div>
          <div className="flex shrink-0 items-baseline gap-1.5 md:block md:rounded-xl md:border md:border-cyan-300/15 md:bg-cyan-400/5 md:px-4 md:py-3">
            <span className="text-base font-black text-cyan-100 md:mt-1 md:block md:text-xl">×{Number(buildFunding?.buildSpeedMultiplier || 1).toFixed(2)}</span><span className="text-cyan-300">Power</span>
          </div>
        </div>

        <div className="mt-3 hidden rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-[10px] leading-5 text-slate-400 md:block">
          {world?.guarantee?.hasActiveBuild
            ? 'Formation guarantee: at least one real build is currently moving through time.'
            : world?.guarantee?.hasReadyBlueprint
              ? 'Formation guarantee: no build is running yet, but buildable blueprints are available now.'
              : 'No buildable blueprint is currently published.'}
        </div>

        {buildFunding && !buildFunding.grandfathered && !buildFunding.publicDoorUnlocked && (
          <div className={`mt-3 flex items-center justify-between gap-3 border-l-2 px-3 py-2 text-[9px] leading-4 md:rounded-xl md:border md:px-4 md:py-3 md:text-[10px] md:leading-5 ${buildFunding.publicDoorUnlocked ? 'border-emerald-300/25 bg-emerald-400/[.035] text-emerald-200' : 'border-amber-300/30 bg-amber-400/[.035] text-amber-100'}`}>
            <div className="min-w-0">
              <span className="font-black uppercase tracking-wider">Funding · </span>
              <span className="md:hidden">{Number(buildFunding.totalParticipationFlameCoin || 0).toLocaleString()} / {Number(buildFunding.publicDoorThresholdFlameCoin || 0).toLocaleString()} TRX</span>
              <span className="hidden md:inline">{Number(buildFunding.totalParticipationFlameCoin || 0).toLocaleString()} / {Number(buildFunding.publicDoorThresholdFlameCoin || 0).toLocaleString()} TRX for the first public door.{!buildFunding.publicDoorUnlocked && <> Add {usd(buildFunding.requiredToOpenPublicDoorFlameCoin)} more before the Customer Door can open and new construction can continue after that gate.</>}</span>
            </div>
            {!buildFunding.publicDoorUnlocked && (
              <Link href="/client/deposit" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-300 px-2.5 py-1.5 font-black uppercase tracking-wider text-slate-950 md:px-3">
                <Zap className="h-3 w-3"/><span className="hidden sm:inline">Review TRX funding</span><span className="sm:hidden">Funding</span>
              </Link>
            )}
          </div>
        )}
      </header>
      </details>

      {fileFolderTier==='standard'&&<section data-standard-website-entry className="border-b border-stone-300/40 bg-[linear-gradient(135deg,#e0e7df,#f7f4eb)] p-4 text-stone-900 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-900">Standard File Folder · Website & platform hosting</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Establish your presence on the web.</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-700">Design your own business, portfolio or technology website. Keep a private draft, preview it and publish at a Weave-managed public address. Build more advanced systems in App &amp; Platform as your idea develops.</p>
        <div className="mt-4 flex flex-wrap gap-3"><Link href="/client/website-studio" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white">Open Website Studio <ChevronRight className="h-4 w-4"/></Link><button onClick={()=>enterDistrict('blueprint_foundry')} className="min-h-12 rounded-xl border border-teal-700/40 bg-white/70 px-4 py-3 text-sm font-semibold text-teal-900">Plan a custom platform</button></div>
        <p className="mt-3 text-xs text-stone-600">Your existing Customer Door construction and other workshops remain available. Hosted websites depend on the Weave server connection.</p>
      </section>}

      {fileFolderTier!=='pro'&&<section data-file-folder-career-journey="choose-acquire-build-parts-boost-operate-earn" className="border-b border-amber-300/25 bg-[radial-gradient(ellipse_at_top_left,rgba(183,134,65,.16),transparent_72%)] p-4 text-white sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-amber-200">Build your online career · Company of Time</p>
        <h2 className="mt-2 text-2xl font-black leading-tight sm:text-3xl">Choose a job. Build its system. Start serving customers.</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-stone-200">Every blueprint is a working capability you can turn into a paid service. See the exact material price and build time before buying. The system builds over real time; Boost Bay is optional. Customers pay for work only after you offer and deliver a real service.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            {step:'01',name:'Choose a career',desc:String((world?.blueprints||[]).length)+' available systems',goto:'blueprint_foundry'},
            {step:'02',name:'Get materials',desc:'See actual parts and prices',goto:'build_market'},
            {step:'03',name:'Build over time',desc:activeBuilds.length+' real builds in progress',goto:'formation_yard'},
            {step:'04',name:'Add capability parts',desc:'Extend what your system can do',goto:'parts_workshop'},
            {step:'05',name:'Boost Bay',desc:'Optional paid acceleration',goto:'boost_bay'},
            {step:'06',name:'Operate your system',desc:String((world?.systems||[]).length)+' systems on record',goto:'active_systems'},
            {step:'07',name:'Earn from customers',desc:'Work, quote, deliver and record',goto:'workshop_core'},
          ].map(item=><button type="button" key={item.step} onClick={()=>{if(item.step==='07'&&onOpenCustomerDoor)onOpenCustomerDoor();else enterDistrict(item.goto)}} className="min-h-28 rounded-2xl border border-[#c49b5f]/30 bg-[#12141b]/85 p-4 text-left hover:border-[#efd2a0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-200">
            <span className="text-xs font-bold text-amber-300">{item.step}</span>
            <strong className="mt-2 block text-base leading-5 text-white">{item.name}</strong>
            <span className="mt-2 block text-sm leading-5 text-stone-300">{item.desc}</span>
          </button>)}
        </div>
        <p className="mt-4 text-xs leading-6 text-stone-300">The company supplies buildable systems and charges only displayed fees. Actual earnings depend on verified customer jobs, agreed prices and genuine operating costs, not on purchasing a blueprint.</p>
      </section>}

      <div className={mechanizedConsole?"min-h-0":"min-h-[520px] sm:min-h-[650px]"}>
        {mechanizedConsole?null:fileFolderTier==='standard'
          ? <FileFolderStandardLivingWorld appearance={worldAppearance||resolveFileFolderAppearance('standard')}
              districts={visibleDistricts} active={district} onEnter={enterDistrict}
              systems={world?.systems?.length||0} building={activeBuilds.length} builds={activeBuilds}
              operatingSystems={world?.systems||[]} customerDoor={world?.customerDoor} now={now}/>
          : fileFolderTier==='plus'&&!embedded
          ? <FileFolderPlusRadiantWorld appearance={worldAppearance||resolveFileFolderAppearance('plus')}
              districts={visibleDistricts} onEnter={enterDistrict}
              builds={Array.isArray(world?.builds)?world.builds:[]}
              systemRecords={Array.isArray(world?.systems)?world.systems:[]}
              now={now}/>
          : fileFolderTier==='plus'&&embedded
          ? null
          : fileFolderTier==='premium'&&embedded
          ? <div className="border-b border-[#c59b5c]/30 bg-[#251e21] px-4 py-4 text-[#f5dfc2]" data-premium-workshop-interior="true">
              <p className="text-xs font-bold uppercase tracking-widest text-[#f2c67d]">Premium File Folder · Operating Workshop</p>
              <p className="mt-2 text-sm">You entered this workshop from your Premium world. Select a station below to choose a system, acquire materials, build, or operate. Your work remains attached to your Client File Folder.</p>
              <p className="mt-2 text-xs text-[#d8bea0]">Your interactive Premium citadel remains outside this panel; this view is for doing the work.</p>
            </div>
          : fileFolderTier==='premium'
          ? <FileFolderPremiumWorld appearance={worldAppearance||resolveFileFolderAppearance('premium')}
              districts={visibleDistricts} active={district} onEnter={enterDistrict}
              builds={Array.isArray(world?.builds)?world.builds:[]}
              systemRecords={Array.isArray(world?.systems)?world.systems:[]}
              blueprints={Array.isArray(world?.blueprints)?world.blueprints:[]}
              inventory={Array.isArray(world?.inventory)?world.inventory:[]}
              customerDoor={world?.customerDoor} now={now}/>
          : <FileFolderProOperatingWorld
              appearance={worldAppearance||resolveFileFolderAppearance('pro')}
              businessName={world?.businessFormation?.business_name||workshopTitle}
              businessPurpose={world?.businessFormation?.purpose||workshopPurpose}
              districts={visibleDistricts} active={district} onEnter={enterDistrict}
              onOpenCustomerDoor={onOpenCustomerDoor}
              onAction={act} busy={Boolean(busy)}
              blueprints={Array.isArray(world?.blueprints)?world.blueprints:[]}
              items={Array.isArray(world?.items)?world.items:[]}
              inventory={Array.isArray(world?.inventory)?world.inventory:[]}
              buildFunding={world?.buildFunding}
              builds={Array.isArray(world?.builds)?world.builds:[]}
              systemRecords={Array.isArray(world?.systems)?world.systems:[]}
              platformProjects={Array.isArray(world?.platformProjects)?world.platformProjects:[]}
              customerDoor={world?.customerDoor} now={now}/>} 



        <nav aria-label="Walk the build site" className="sticky top-0 z-30 border-b border-amber-100/10 bg-[#17100b]/94 backdrop-blur-xl" data-build-site-awareness="compact-sticky-rail">
          <div className="ff-workspace-picker"><label htmlFor="ff-build-district">Build workspace</label><select id="ff-build-district" aria-label="Choose build workspace" value={district} onChange={e=>{setDistrict(e.target.value);recordOutput({type:'action',label:`File Folder district: ${e.target.value}`,toScene:'file-folder'})}}>{visibleDistricts.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></div>
          <div className="ff-build-rail flex h-12 items-center gap-2 px-3 md:h-auto md:px-4 md:py-3">
            <div className="min-w-0 shrink-0 border-r border-amber-100/10 pr-3">
              <p className="text-[7px] font-black uppercase tracking-[.16em] text-stone-600">Build site</p>
              <p className="mt-0.5 max-w-[112px] truncate text-[9px] font-black uppercase tracking-[.08em] text-amber-100">
                {visibleDistricts.find(item=>item.key===district)?.label || 'Command Core'}
              </p>
            </div>
            <div className="flex min-w-0 flex-1 snap-x snap-mandatory gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {visibleDistricts.map((item,index) => {
                const Icon=item.icon
                const selected=district===item.key
                return <button
                  key={item.key}
                  aria-current={selected?'location':undefined}
                  onClick={()=>{
                    setDistrict(item.key)
                    recordOutput({type:'action',label:`File Folder district: ${item.label}`,toScene:'file-folder'})
                  }}
                  className={`group flex h-8 shrink-0 snap-start items-center gap-1.5 rounded-full border px-2.5 transition md:h-auto md:min-w-[138px] md:rounded-xl md:px-3 md:py-2 md:text-left ${selected?'border-amber-300/35 bg-amber-300/[.08] text-amber-100':'border-white/[.06] bg-white/[.02] text-stone-500 hover:border-stone-600 hover:text-stone-300'}`}
                >
                  <span className="text-[7px] font-black text-amber-300/60">{String(index+1).padStart(2,'0')}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0"/>
                  <span className="whitespace-nowrap text-[8px] font-black uppercase tracking-[.06em] md:text-[9px]">{item.label}</span>
                  <span className="hidden text-[7px] leading-3 text-stone-600 md:block">{item.detail}</span>
                </button>
              })}
            </div>
          </div>
        </nav>

        <div id="file-folder-workspace" tabIndex={-1} className="scroll-mt-28 p-3 sm:p-4 md:p-6">
          {fileFolderTier==='premium'&&<div className="mb-5 rounded-xl border border-[#d6ab67]/35 bg-[#b58a4f]/[.085] p-4 text-sm leading-6 text-[#eddbbf]" data-premium-workshop-guidance="active-step">
            <p className="font-bold text-[#f5d6a0]">Premium · {visibleDistricts.find(item=>item.key===district)?.label||'Your Workshop'}</p>
            <p className="mt-1">{district==='blueprint_foundry'?'Choose a blueprint and inspect its full Acquire & Build Price. Purchase kits only if your inventory lacks them.'
              :district==='build_market'?'Purchase the exact required kit below. Then return to your chosen blueprint to begin building.'
              :district==='formation_yard'?'Your confirmed builds form here in real time. Install compatible purchased parts or boosts on a selected live build.'
              :district==='active_systems'?'Completed systems appear here. Operate them and record genuine outputs.'
              :district==='parts_workshop'?'Parts extend the capabilities of an active build. Purchase compatible parts, then install them in Construction Yard.'
              :district==='boost_bay'?'Boosts change time on an active build. Purchase here, install in Construction Yard.'
              :district==='workshop_core'?'Recognize the business you own before choosing the technology you need.'
              :'This area supports the Premium File Folder you own. Continue from your active build or choose another system.'}</p>
            {premiumFocusRecord&&<div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#d6ab67]/20 pt-3 text-xs">
              <span>Chosen blueprint: <strong>{premiumFocusRecord.name}</strong></span>
              <button type="button" onClick={()=>enterDistrict('blueprint_foundry')} className="rounded-lg border border-[#d6ab67]/50 px-3 py-2 font-bold">Return to chosen blueprint →</button>
            </div>}
          </div>}
          {purchaseStorageError&&<div role="alert" className="mb-3 rounded-xl border border-amber-400/50 p-3 text-sm text-amber-100">Purchase reference storage is unavailable. Do not start another equipment purchase until this is resolved.</div>}
          {purchaseReview&&!pendingPurchase&&<div ref={purchaseReviewRef} role="region" aria-label="Review equipment purchase" className="mb-3 rounded-xl border border-emerald-300/40 bg-[#132820] p-3 text-sm text-white">
            <p className="font-bold">Review equipment purchase</p>
            <p className="mt-1 break-words">{purchaseReview.quantity} × {catalogItems.find(item=>item.item_key===purchaseReview.item_key)?.name||purchaseReview.item_key}</p>
            <p className="mt-1">{purchaseReview.quoted_price} TRX each · {equipmentPurchaseTotal(purchaseReview.quoted_price,purchaseReview.quantity)} TRX total · 2 Flame units</p>
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={Boolean(busy)} onClick={()=>void confirmEquipmentPurchase()} className="min-h-11 rounded-lg bg-emerald-200 px-3 font-bold text-slate-950">Confirm purchase</button><button type="button" onClick={()=>setPurchaseReview(null)} className="min-h-11 rounded-lg border border-white/30 px-3">Cancel</button></div>
          </div>}
          {pendingPurchase&&<div ref={pendingPurchaseRef} role="region" aria-label="Pending equipment purchase" className="mb-3 rounded-xl border border-amber-300/40 bg-[#342718] p-3 text-sm text-white">
            <p className="font-bold">Original purchase awaiting confirmation</p>
            <p className="mt-1 break-words">{pendingPurchase.quantity} × {pendingPurchase.item_key} · {pendingPurchase.quoted_price} TRX each. Do not start a second payment.</p>
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={Boolean(busy)} onClick={()=>void recoverPurchase(pendingPurchase,true)} className="min-h-11 rounded-lg border border-white/40 px-3">Check receipt</button><button type="button" disabled={Boolean(busy)} onClick={()=>void recoverPurchase(pendingPurchase,false)} className="min-h-11 rounded-lg bg-amber-200 px-3 font-bold text-slate-950">Retry original purchase</button></div>
          </div>}
          {message && <div role="status" aria-live="polite" className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-slate-300">{message}</div>}

          {district==='workshop_core'&&(
            <div className="space-y-5">
              <div className="border-l-2 border-amber-300/30 pl-4">
                <p className="text-[9px] font-black uppercase tracking-[.22em] text-amber-200">Business Formation</p>
                <h3 className="mt-2 text-2xl font-black text-white">{world?.businessFormation?.business_name || workshopTitle}</h3>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-stone-400">This business belongs to you. WEAVE supplies the hosting, technology infrastructure, organization and public integration; you decide what the business becomes and which systems it needs.</p>
              </div>
              {world&&<div className="rounded-xl border border-cyan-200/25 bg-cyan-300/[.05] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-100">Your next business step</p>
                <p className="mt-2 text-xs leading-5 text-slate-200">{nextStep.detail}</p>
                <button type="button" onClick={continueBusiness} className="mt-3 min-h-11 rounded-lg border border-cyan-200/40 px-3 text-xs font-bold text-cyan-100">{nextStep.label}</button>
                <details className="mt-3 text-xs leading-5 text-slate-300">
                  <summary className="cursor-pointer font-semibold">How this work belongs in Weave</summary>
                  <p className="mt-2">{WEAVE_INDUSTRY_PURPOSE}</p>
                  <p className="mt-2">Bridgers help people find the work, Agents support approved operations and delivery, and Administrations keep the systems and records in order.</p>
                </details>
              </div>}
              <div className="border-y border-amber-100/10 py-4" data-client-business-formation="owner-controlled">
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-[9px] font-black uppercase tracking-[.12em] text-stone-500">Business name<input id="file-folder-business-name" value={formationDraft.business_name} onChange={event=>setFormationDraft({...formationDraft,business_name:event.target.value})} className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm normal-case tracking-normal text-white outline-none" placeholder="Name your business"/></label>
                  <label className="text-[9px] font-black uppercase tracking-[.12em] text-stone-500">Sector<input value={formationDraft.sector} onChange={event=>setFormationDraft({...formationDraft,sector:event.target.value})} className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm normal-case tracking-normal text-white outline-none" placeholder="Commerce, media, services, technology…"/></label>
                  <label className="text-[9px] font-black uppercase tracking-[.12em] text-stone-500 md:col-span-2">What the business does<textarea value={formationDraft.purpose} onChange={event=>setFormationDraft({...formationDraft,purpose:event.target.value})} rows={3} className="mt-2 w-full resize-none rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm normal-case tracking-normal text-white outline-none" placeholder="Describe the value this business creates."/></label>
                  <label className="text-[9px] font-black uppercase tracking-[.12em] text-stone-500">Who it serves<input value={formationDraft.customer_description} onChange={event=>setFormationDraft({...formationDraft,customer_description:event.target.value})} className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm normal-case tracking-normal text-white outline-none" placeholder="Customers, companies, communities…"/></label>
                  <label className="text-[9px] font-black uppercase tracking-[.12em] text-stone-500">Operating model<input value={formationDraft.operating_model} onChange={event=>setFormationDraft({...formationDraft,operating_model:event.target.value})} className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-3 text-sm normal-case tracking-normal text-white outline-none" placeholder="Store, service, marketplace, subscription…"/></label>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button disabled={busy==='business-formation'} onClick={()=>act({action:'set_business_formation',...formationDraft},'business-formation')} className="rounded-full bg-amber-300 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-slate-950 disabled:opacity-40">{busy==='business-formation'?'Saving…':'Save business formation'}</button>
                  <span className="text-[9px] text-slate-500">Ownership: Client · Host: WEAVE · Public boundary: Customer Door</span>
                </div>
              </div>
              <div className="rounded-2xl border border-cyan-200/20 bg-cyan-300/[.045] p-4" data-file-folder-platform-entry="client-projects">
                <p className="text-[9px] font-black uppercase tracking-[.18em] text-cyan-200">Build your own technology platform</p>
                <h4 className="mt-2 text-base font-black text-white">Your idea can begin here.</h4>
                <p className="mt-2 text-xs leading-5 text-slate-300">Create your own video platform, social network, conversation service, marketplace or entirely new software project. Choose its name, build the underlying systems and keep its development inside your File Folder.</p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-[10px] text-cyan-100">{(world?.platformProjects||[]).length} owned platform projects</span>
                  <button type="button" onClick={()=>setDistrict('blueprint_foundry')} className="rounded-lg border border-cyan-200/45 bg-cyan-200/10 px-3 py-2 text-[10px] font-black text-cyan-100">Start platform project →</button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-0 overflow-hidden border-y border-amber-100/10 md:grid-cols-4">
                {[
                  ['Blueprints ready',world?.blueprints?.length||0,'DESIGN'],
                  ['Finished builds',completedBuilds.length,'STRUCTURES'],
                  ['Build intelligence',(world?.library||[]).filter((x:any)=>x.status==='complete').length+'/'+(world?.library?.length||0),'KNOWLEDGE'],
                  ['Outside customers',world?.customerDoor?.order_count||0,'MARKET'],
                ].map(([label,value,state],index)=><div key={String(label)} className={`relative px-3 py-4 md:px-4 md:py-5 ${index>0?'border-amber-100/10':''} ${index%2===1?'border-l':''} ${index>1?'border-t':''} md:border-t-0 md:[&:not(:first-child)]:border-l`}>
                  <p className="text-[7px] font-black uppercase tracking-[.16em] text-stone-600">{state}</p>
                  <p className="mt-2 text-2xl font-black text-white">{String(value)}</p>
                  <p className="mt-1 text-[8px] uppercase tracking-wider text-stone-500">{label}</p>
                </div>)}
              </div>
              <div className="flex flex-wrap gap-3 text-[9px] font-black uppercase tracking-[.12em]">
                <button onClick={()=>setDistrict('blueprint_foundry')} className="border-b border-violet-300/40 px-1 py-2 text-violet-200">Choose next blueprint →</button>
                <button onClick={()=>setDistrict('formation_yard')} className="border-b border-amber-300/40 px-1 py-2 text-amber-200">Walk to construction →</button>
                {world?.customerDoor?.public_slug&&<a href={`/market/${world.customerDoor.public_slug}`} target="_blank" rel="noreferrer" className="border-b border-emerald-300/40 px-1 py-2 text-emerald-200">Open Customer Door →</a>}
              </div>
            </div>
          )}

          {district === 'formation_yard' && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-300">Construction Yard</p>
              <h3 className="mt-2 text-2xl font-black">Construction continues while you are away.</h3>
              <div className="mt-5 space-y-3">
                {activeBuilds.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-slate-500">Nothing is constructing yet. Travel to Blueprint Foundry to choose the next system, then supply it through Materials Depot.</p>}
                {orderedBuilds.map((build:any) => {
                  const compatibleBuildItems=availableBuildItems.filter((item:any)=>isBuildPartCompatible(String(item.build_effect||'component'),String(build.system_type||'')))
                  const remaining = Math.max(0, Math.floor((new Date(build.completes_at).getTime() - now) / 1000))
                  const progress = buildProgress(build,now)
                  return <div key={build.id} id={'ff-build-'+build.id} tabIndex={-1} data-file-folder-active-build={build.id} className={`rounded-2xl border p-5 ${initialBuildId===build.id?'border-amber-200/60 bg-amber-400/[0.09]':'border-amber-300/15 bg-amber-400/[0.04]'}`}>
                    <div className="flex items-start justify-between gap-4"><div>{initialBuildId===build.id&&<p className="mb-2 text-[9px] font-black uppercase tracking-wide text-amber-200">Structure selected from your world</p>}<p className="text-xs font-bold text-white">{build.title}</p><p className="mt-1 text-[10px] text-slate-500">{build.system_type.replaceAll('_',' ')}</p></div><div className="flex items-center gap-1 text-[10px] text-amber-300"><Clock3 className="h-3.5 w-3.5"/>{duration(remaining)}</div></div>
                    <div className="mt-4"><EquipmentRender item={build} mode="build" progress={progress} installed={(build.applied_parts||[]).length}/></div>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/40"><div className="h-full rounded-full bg-amber-300/80" style={{width:`${progress}%`}} /></div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[9px]">
                      <span className="rounded-full border border-amber-300/15 bg-amber-400/5 px-2.5 py-1 font-black uppercase tracking-wider text-amber-200">Live speed ×{Number(build.speed_multiplier || 1).toFixed(2)}</span>
                      <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-400">{(build.applied_parts || []).length} attached parts</span>
                    </div>
                    <div className="mt-3 rounded-xl border border-amber-200/20 bg-black/25 p-3 text-sm leading-6 text-slate-200">
                      <p>Build progress: <strong className="text-amber-100">{Math.round(progress)}%</strong> · Time remaining: <strong className="text-amber-100">{duration(remaining)}</strong></p>
                      <p>Scheduled completion: <strong>{new Date(build.completes_at).toLocaleString()}</strong></p>
                      <p className="mt-1 text-xs text-stone-400">This countdown uses the recorded completion time. Purchased boosts only take effect after installation and a confirmed server update.</p>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-slate-300">{build.purpose}</p>
                    {(build.applied_parts || []).length > 0 && <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
                      <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-600">Installed during this build</p>
                      <div className="mt-2 flex flex-wrap gap-2">{(build.applied_parts || []).map((part:any)=><span key={part.id} className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[9px] text-slate-300">{part.name}{part.effect_type==='speed_boost' ? ` · ×${Number(part.effect_value || 1).toFixed(2)}` : ''}</span>)}</div>
                    </div>}
                    <div className="mt-4 rounded-xl border border-sky-300/10 bg-sky-400/[0.025] p-3">
                      <div className="flex items-center justify-between gap-3"><div><p className="text-[8px] font-black uppercase tracking-[0.18em] text-sky-300">Continue building live</p><p className="mt-1 text-[9px] text-slate-500">Attach purchased parts to this active build. Speed boosts immediately change its live formation time.</p></div><Zap className="h-4 w-4 text-sky-300"/></div>
                      {build.system_type==='customer_door'&&<div className="mt-4 border-y border-emerald-300/10 py-3" data-customer-door-formation="72-hour-cycle">
                        <p className="text-[8px] font-black uppercase tracking-[.16em] text-emerald-300">Standard formation · 72 real hours · acceleration optional</p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">{customerDoorFormation(buildProgress(build,now)).map(part=><div key={part.label} className="border-l border-emerald-300/15 pl-3"><p className={`text-[9px] font-black ${part.state==='formed'?'text-emerald-200':part.state==='forming'?'text-amber-200':'text-slate-600'}`}>{part.label} · {part.state}</p><p className="mt-1 text-[8px] leading-4 text-slate-500">{part.detail}</p></div>)}</div>
                      </div>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {compatibleBuildItems.length === 0 && <span className="text-[9px] text-slate-400">No compatible purchased parts or boosts for this build. Purchase the correct item, then install it here.</span>}
                        {compatibleBuildItems.map((item:any)=>{const actionKey=`apply:${build.id}:${item.item_key}`;return <button key={item.item_key} disabled={busy===actionKey} onClick={()=>act({action:'apply_build_item',build_id:build.id,item_key:item.item_key},actionKey)} className="rounded-full border border-sky-300/15 bg-sky-400/5 px-3 py-1.5 text-[9px] font-black text-sky-100 disabled:opacity-40">{busy===actionKey?'Applying…':`${item.name} ×${item.quantity}`}</button>})}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={()=>setDistrict('parts_workshop')} className="rounded-full border border-sky-300/20 px-3 py-2 text-[10px] font-black text-sky-200">Purchase parts</button>
                        <button type="button" onClick={()=>{setBoostTargetId(build.id);enterDistrict('boost_bay')}} className="min-h-11 rounded-xl border border-amber-300/35 bg-amber-300/[.09] px-4 py-2 text-sm font-bold text-amber-100">Boost this build (optional)</button>
                      </div>
                    </div>
                  </div>
                })}
              </div>
            </div>
          )}

          {district === 'blueprint_foundry' && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-violet-300">Blueprint Foundry</p>
              <h3 className="mt-2 text-2xl font-black">Choose a career system your business can operate.</h3>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-300">Choose the service you want to provide. Each system shows the material cost, the parts it needs and its real construction duration. After commissioning, use it to serve customers. You set a genuine customer quote for the work you can deliver.</p>
              <div className="mt-5">
                <FileFolderPlatformProjectStudio
                  projects={world?.platformProjects||[]}
                  blueprints={world?.blueprints||[]}
                  busy={busy==='create_platform_project'}
                  websiteBriefEnabled={worldApiPath==='/api/client/file-folder-world'}
                  onCreate={async(kind:FileFolderPlatformKind,title:string,purpose:string)=>{await act({action:'create_platform_project',kind,title,purpose},'create_platform_project')}}
                  onChooseBlueprint={key=>{setBlueprintSearch(key);window.requestAnimationFrame(()=>document.getElementById('ff-blueprint-list')?.scrollIntoView({behavior:'smooth',block:'start'}))}}
                />
              </div>
              <input aria-label="Search blueprints" value={blueprintSearch} onChange={event=>setBlueprintSearch(event.target.value)} className="mt-4 w-full rounded-xl border border-violet-300/15 bg-black/25 px-4 py-3 text-sm text-white outline-none" placeholder="Search store, payments, AI, streaming, operations, marketplace…"/>
              {filteredBlueprints.length===0&&<p role="status" className="mt-5 rounded-xl border border-white/10 p-4 text-sm text-slate-300">No blueprints match this search. <button type="button" onClick={()=>setBlueprintSearch('')} className="mt-2 block text-sky-200">Clear search</button></p>}
              <div id="ff-blueprint-list" className="mt-5 scroll-mt-28 grid gap-3 md:grid-cols-2">
                {filteredBlueprints.map((blueprint:any) => {
                  const owned = Number(inventory.get(blueprint.required_item_key) || 0)
                  const quote=quoteFileFolderBlueprint(blueprint,owned)
                  const hasComponents=quote.materialMissing===0
                  const canStart = hasComponents && !fundingGateLocked
                  const effectiveMinutes = Math.max(15, Math.ceil(Number(blueprint.build_hours || 1) * 60 / Number(buildFunding?.buildSpeedMultiplier || 1)))
                  const effectiveLabel = effectiveMinutes >= 1440
                    ? `${(effectiveMinutes / 1440).toFixed(effectiveMinutes % 1440 === 0 ? 0 : 1)}d`
                    : effectiveMinutes >= 60
                      ? `${(effectiveMinutes / 60).toFixed(effectiveMinutes % 60 === 0 ? 0 : 1)}h`
                      : `${effectiveMinutes}m`
                  return <div key={blueprint.blueprint_key} className="rounded-2xl border border-white/15 bg-white/[0.035] p-5">
                    <div className="flex items-start justify-between gap-3"><div><p className="text-[8px] font-black uppercase tracking-[0.14em] text-violet-300">{branchLabel(blueprint.district)}</p><h4 className="mt-1 text-lg font-bold text-white">{blueprint.name}</h4></div><span className="shrink-0 rounded-lg border border-amber-200/25 bg-amber-300/[.07] px-3 py-2 text-xs font-semibold text-amber-100">Real build: {effectiveLabel} · base {blueprint.build_hours}h</span></div>
                    <div className="mt-3"><EquipmentRender item={blueprint} mode="blueprint"/></div>
                    <div className="mt-3 rounded-xl border border-cyan-300/15 bg-cyan-400/[.035] p-3" data-file-folder-career-service={blueprint.blueprint_key}>
                      <p className="text-xs font-bold uppercase tracking-wide text-cyan-200">The job this system supports</p>
                      <p className="mt-2 text-sm leading-6 text-slate-200">{blueprint.description||'A digital service defined by this blueprint and its actual functions.'}</p>
                      <p className="mt-2 text-sm leading-6 text-stone-300">Customer price: agree a real service quote when the system is ready. Your earnings are customer payments received minus genuine delivery costs; buying a blueprint does not guarantee income.</p>
                    </div>
                    <div data-file-folder-build-quote={blueprint.blueprint_key} className="mt-3 rounded-xl border border-violet-300/20 bg-violet-400/[.04] p-3 text-[11px] leading-6 text-slate-200">
                      <p className="font-black text-amber-100">Acquire &amp; Build Price</p>
                      <p>Materials: {quote.materialRequired} × {quote.materialName} · {quote.materialOwned} owned</p>
                      <p>Compatible optional modules: <strong>{buildPartItems.filter(item=>isBuildPartCompatible(String(item.build_effect||'component'),String(blueprint.system_type))).length}</strong> · <button type="button" className="underline text-sky-200" onClick={()=>{setPartSearch('');enterDistrict('parts_workshop')}}>Inspect parts</button></p>
                      {quote.priceAvailable ? <>
                        <p>Kit price: <strong>{quote.unitPrice.toLocaleString()} TRX · <UsdValue trx={quote.unitPrice} /> each</strong> · Full requirement: <UsdValue trx={quote.requiredMaterialCost} /></p>
                        <p className="font-black text-emerald-200">Still to acquire: {quote.materialMissing} kit(s) · <UsdValue trx={quote.acquireCost} /></p>
                      </> : <p role="alert" className="font-bold text-amber-200">Kit pricing is unavailable. Administrations must publish this item before acquisition.</p>}
                      {quote.materialMissing>0&&!quote.purchaseAvailable&&<p role="alert" className="text-amber-200">Required kit is not currently published for purchase.</p>}
                      <p className="mt-2 text-sm">Start construction: <strong>No separate charge</strong> once required kits are owned. Formation time: <strong>{effectiveLabel}</strong>. Optional Boost Bay purchases can shorten an active build after installation.</p>
                    </div>
                    <div className="mt-4 grid gap-2">
                      <input value={buildDrafts[blueprint.blueprint_key]?.title||''} onChange={event=>setBuildDrafts(current=>({...current,[blueprint.blueprint_key]:{title:event.target.value,purpose:current[blueprint.blueprint_key]?.purpose||''}}))} className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs text-white outline-none" placeholder={`Business name for this system · ${blueprint.name}`}/>
                      <textarea value={buildDrafts[blueprint.blueprint_key]?.purpose||''} onChange={event=>setBuildDrafts(current=>({...current,[blueprint.blueprint_key]:{title:current[blueprint.blueprint_key]?.title||'',purpose:event.target.value}}))} rows={2} className="resize-none rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs text-white outline-none" placeholder="How should this system serve your business?"/>
                    </div>
                    {fundingGateLocked ? <Link href="/client/deposit" className="mt-4 inline-flex items-center rounded-full bg-amber-300 px-4 py-3 text-sm font-semibold text-slate-950">Add Flame Credits</Link> : !hasComponents ? <button type="button" onClick={()=>{if(fileFolderTier==='premium'){setPremiumFocusBlueprint(blueprint.blueprint_key);setPremiumFocusMaterial(blueprint.required_item_key);setPremiumShowAllMaterials(false)}enterDistrict('build_market');setMessage(`Required material: ${blueprint.required_item_name||blueprint.required_item_key}. ${quote.purchaseAvailable?'Acquire it here, then return to Blueprint Foundry.':'This kit is unavailable for purchase. Administrations needs to publish it.'} Your system name and purpose are kept.`)}} className="mt-4 inline-flex items-center gap-2 rounded-full border border-violet-300/40 px-4 py-3 text-sm text-violet-100"><Store className="h-4 w-4"/>Get required material</button> : <button disabled={busy===blueprint.blueprint_key || !canStart} onClick={async()=>{if(fileFolderTier==='premium'){setPremiumFocusBlueprint(blueprint.blueprint_key);setPremiumFocusMaterial(blueprint.required_item_key)}const started=await act({action:'start_build',blueprint_key:blueprint.blueprint_key,title:buildDrafts[blueprint.blueprint_key]?.title||'',purpose:buildDrafts[blueprint.blueprint_key]?.purpose||''},blueprint.blueprint_key);if(started&&fileFolderTier==='premium')enterDistrict('formation_yard')}} className="mt-4 inline-flex items-center gap-2 rounded-full bg-violet-500 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-white disabled:opacity-35"><Hammer className="h-3.5 w-3.5"/>{busy===blueprint.blueprint_key?'Starting…':fundingGateLocked?'Add Flame Credits':hasComponents?'Build this system':'Acquire Component'}</button>}
                  </div>
                })}
              </div>
            </div>
          )}

          {district === 'build_market' && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-emerald-300">Materials Depot</p>
              <h3 className="mt-2 text-2xl font-black">Every material has a structural consequence. Nothing enters the territory without a function.</h3>
              {fileFolderTier==='premium'&&premiumFocusRecord&&<div className="mt-4 rounded-lg border border-[#e5bc7e]/35 bg-[#e5bc7e]/[.06] p-4 text-sm text-[#f0d8b4]">
                <p className="font-bold">Material for {premiumFocusRecord.name}</p>
                <p className="mt-1">Required kit: {premiumFocusRecord.required_item_name||premiumFocusMaterial}. Purchased kits are kept in your inventory; they are not charged again when starting construction.</p>
                <button type="button" onClick={()=>enterDistrict('blueprint_foundry')} className="mt-3 rounded-lg bg-[#e6bd79] px-4 py-2.5 text-xs font-bold text-[#271a15]">Back to blueprint and build →</button>
                <button type="button" onClick={()=>setPremiumShowAllMaterials(value=>!value)} className="ml-2 mt-3 rounded-lg border border-[#e6bd79]/40 px-4 py-2.5 text-xs font-bold">{premiumShowAllMaterials?'Show required kit only':'Browse other material kits'}</button>
              </div>}
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {clearFocus}
                {focusCatalog(buildMarketItems).filter((item:any)=>item.item_key===focusItem||fileFolderTier!=='premium'||!premiumFocusMaterial||premiumShowAllMaterials||item.item_key===premiumFocusMaterial).map((item:any) => <div key={item.item_key} id={'ff-material-'+item.item_key} tabIndex={-1} className="rounded-2xl border border-emerald-300/10 bg-emerald-400/[0.035] p-5">
                  <div className="flex items-start justify-between gap-3"><div><h4 className="font-bold text-white">{item.name}</h4><p className="mt-1 text-[9px] uppercase tracking-wider text-emerald-300">{item.category}</p></div><div className="text-right"><p className="flex items-center gap-1 text-sm font-black text-white"><Coins className="h-3.5 w-3.5 text-amber-300"/>{usd(item.price_flame_coin)}</p><p className="text-[10px] text-slate-300">{Number(item.price_flame_coin).toLocaleString()} TRX</p></div></div>
                  <div className="mt-3"><EquipmentRender item={item} compact/></div>
                  <p className="mt-3 text-xs leading-5 text-slate-400">{item.description}</p>
                  <div className="mt-3 rounded-xl border border-emerald-300/10 bg-black/20 px-3 py-2 text-[9px] leading-4 text-slate-400">
                    <span className="font-black uppercase tracking-wider text-emerald-300">Operating result · </span>
                    {(materialPurpose.get(item.item_key)||[]).length ? `Required to begin ${materialPurpose.get(item.item_key)!.join(', ')}. ${operatingEffect(item)}` : operatingEffect(item)}
                  </div>
                  <p className="mt-3 text-sm text-slate-200">You already own: {Number(inventory.get(item.item_key) || 0)}</p>
                  {fileFolderTier==='premium'&&premiumFocusMaterial===item.item_key&&premiumFocusRecord&&<p className="mt-2 text-xs font-bold text-[#f0d5a0]">For your chosen blueprint: {Math.max(0,Number(premiumFocusRecord.required_item_quantity||1)-Number(inventory.get(item.item_key)||0))} more kit(s) required · estimated acquisition <UsdValue trx={Math.max(0,Number(premiumFocusRecord.required_item_quantity||1)-Number(inventory.get(item.item_key)||0))*Number(item.price_flame_coin||0)} /></p>}
                  <button disabled={busy===item.item_key||(fileFolderTier==='premium'&&premiumFocusMaterial===item.item_key&&premiumFocusRecord&&Number(inventory.get(item.item_key)||0)>=Number(premiumFocusRecord.required_item_quantity||1))} onClick={()=>act({action:'purchase_item',item_key:item.item_key,quantity:fileFolderTier==='premium'&&premiumFocusMaterial===item.item_key&&premiumFocusRecord?Math.min(25,Math.max(1,Number(premiumFocusRecord.required_item_quantity||1)-Number(inventory.get(item.item_key)||0))):1},item.item_key)} className="mt-4 min-h-12 rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-2 text-sm font-bold text-emerald-200 disabled:opacity-50">{busy===item.item_key?'Acquiring…':fileFolderTier==='premium'&&premiumFocusMaterial===item.item_key&&premiumFocusRecord?(Number(inventory.get(item.item_key)||0)>=Number(premiumFocusRecord.required_item_quantity||1)?'Required kits owned':'Acquire required kits'):'Acquire material'}</button>
                </div>)}
              </div>
            </div>
          )}

          {district === 'parts_workshop' && (
            <div data-client-parts-workshop="capability">
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-sky-300">Parts Workshop</p>
              <h3 className="mt-2 text-2xl font-black">Start modest. Add capability. Keep moving.</h3>
              <p className="mt-2 max-w-3xl text-xs leading-6 text-slate-400">Parts are an open market, not a wealth gate. A Standard Client can choose inexpensive, narrower capabilities and operate them for as long as needed. More advanced parts increase capacity, automation and reach; they do not erase the value of a modest working system. Install purchased capability into a compatible active structure in Formation Yard.</p>
              {fileFolderTier==='premium'&&<p className="mt-3 text-xs text-[#ead0a5]">Premium capability parts may extend capacity or automation, but they are optional. Match each purchased part to the active system before installing it.</p>}
              {fileFolderTier!=='premium'&&<div className="mt-4 border-l border-amber-300/20 bg-amber-300/[0.025] p-4" data-standard-growth-path="time-capital-continuum"><p className="text-[8px] font-black uppercase tracking-[.16em] text-amber-200">Standard growth path</p><p className="mt-2 text-[10px] leading-5 text-slate-400">Low capital can be exchanged for longer time and smaller capability. Operate what you can afford, preserve field evidence, earn, add parts, connect systems and expand. Enterprise remains reachable through sustained movement and recognition.</p></div>}
              <div data-ff-equipment-bench style={{backgroundImage:'linear-gradient(rgba(238,243,238,.95),rgba(220,230,223,.9)), url(/weave/materials/machined-aluminum.webp)',backgroundSize:'auto, 256px 256px'}} className="mt-5 overflow-hidden rounded-xl border border-[#adbdb7] bg-[#e6ebe7] text-[#17332e] shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#a7bcb3] bg-[#d4ded8] px-4 py-3">
                  <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#526b61]">Assembly control</p><h4 className="text-lg font-bold">Capability equipment</h4></div>
                  <span className="rounded-md border border-[#9fb3a9] bg-white px-2 py-1.5 text-xs font-semibold">{buildPartItems.length} published modules</span>
                </div>
                {focusedDoorPart?clearFocus:<>
                <div className="grid gap-3 border-b border-[#a7bcb3] p-3 sm:grid-cols-2">
                  <label className="min-w-0 text-sm font-semibold">Active construction
                    <select value={partTarget?.id||''} onChange={e=>setPartTargetId(e.target.value)} className="mt-1 min-h-12 w-full rounded-lg border border-[#8ea49c] bg-white p-2.5 text-sm">
                      <option value="">{activeBuilds.length?'Select a build':'No active build'}</option>
                      {activeBuilds.map((build:any)=><option key={build.id} value={build.id}>{build.title}</option>)}
                    </select>
                  </label>
                  <label className="min-w-0 text-sm font-semibold">Search every published part<input aria-label="Search capability parts" value={partSearch} onChange={e=>setPartSearch(e.target.value)} placeholder="Interface, route, ledger, automation…" className="mt-1 min-h-12 w-full rounded-lg border border-[#8ea49c] bg-white p-2.5 text-sm"/></label>
                </div>
                <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                  <div className="border-b border-[#a7bcb3] p-3 lg:border-b-0 lg:border-r">
                    <p className="mb-2 text-xs font-semibold">Select a component · {filteredParts.length} results</p>
                    <div role="group" aria-label="Published capability parts" className="flex gap-2 overflow-x-auto pb-2 lg:grid lg:max-h-[29rem] lg:grid-cols-2 lg:overflow-y-auto lg:overflow-x-hidden">
                      {filteredParts.map(item=><button key={item.item_key} type="button" aria-pressed={selectedPart?.item_key===item.item_key} onClick={()=>setPartSelection(item.item_key)} className={'w-[136px] min-w-[136px] shrink-0 overflow-hidden rounded-lg border p-2 text-left sm:w-[158px] sm:min-w-[158px] lg:w-auto lg:min-w-0 '+(selectedPart?.item_key===item.item_key?'border-[#24736a] ring-1 ring-[#24736a] bg-[#f4fbf7]':'border-[#aebfb5] bg-[#f3f6f2]')}>
                        <EquipmentRender item={item} compact/><p className="mt-2 text-xs font-bold leading-5">{item.name}</p><p className="text-xs font-medium text-[#416153]">{equipmentPrice(item.price_flame_coin)===null?'Price unavailable':Number(item.price_flame_coin).toLocaleString()+' TRX'} · {Number(inventory.get(item.item_key)||0)} owned</p>
                      </button>)}
                      {!filteredParts.length&&<p className="p-3 text-sm">No parts match your search.</p>}
                    </div>
                  </div>
                  <div className="min-w-0 p-4">
                  {selectedPart?<div data-ff-selected-equipment={selectedPart.item_key}>
                    <EquipmentRender item={selectedPart}/><p className="mt-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#49645a]">{String(selectedPart.category).replaceAll('_',' ')}</p>
                    <h4 className="text-xl font-bold">{selectedPart.name}</h4>
                    <p className="mt-2 text-sm leading-6 text-[#3f574d]">{selectedPart.description}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 border-y border-[#a7bcb3] py-3"><div><p className="text-xs font-semibold">Unit price</p><p className="text-lg font-bold">{selectedPartPrice===null?'Unavailable':selectedPartPrice.toLocaleString()+' TRX'}</p>{selectedPartPrice!==null&&<p className="text-sm"><UsdValue trx={selectedPartPrice}/></p>}</div><div><p className="text-xs font-semibold">Owned inventory</p><p className="text-lg font-bold">{Number(inventory.get(selectedPart.item_key)||0)}</p><p className="text-xs">{partTarget?(partFits?'Fits selected build':'Not compatible'):'Select an active build'}</p></div></div>
                    <p className="mt-3 text-sm leading-6"><strong>Installed effect:</strong> {operatingEffect(selectedPart)} Installation records the capability. A new software adapter or external service still requires an operational test.</p>
                    <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold">Compatible published blueprints ({partCompatibleBlueprints.length})</summary><div className="mt-2 flex flex-wrap gap-2">{partCompatibleBlueprints.map((b:any)=><button key={b.blueprint_key} type="button" onClick={()=>{setBlueprintSearch(b.blueprint_key);enterDistrict('blueprint_foundry')}} className="rounded border border-[#8ea49c] bg-white px-2 py-2 text-xs font-semibold">{b.name}</button>)}</div></details>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      <button type="button" disabled={Boolean(busy)||selectedPartPrice===null} onClick={()=>act({action:'purchase_item',item_key:selectedPart.item_key,quantity:1},selectedPart.item_key)} className="min-h-12 rounded-lg border border-[#698f80] bg-white px-3 text-sm font-bold disabled:opacity-40">{busy===selectedPart.item_key?'Acquiring…':selectedPartPrice===null?'Price unavailable':'Acquire · '+selectedPartPrice.toLocaleString()+' TRX'}</button>
                      <button type="button" disabled={Boolean(busy)||!partFits||Number(inventory.get(selectedPart.item_key)||0)<1} onClick={()=>partTarget&&act({action:'apply_build_item',build_id:partTarget.id,item_key:selectedPart.item_key},'part:'+selectedPart.item_key)} className="min-h-12 rounded-lg bg-[#236c62] px-3 text-sm font-bold text-white disabled:opacity-40">Install on selected build</button>
                    </div>
                    <button type="button" onClick={()=>enterDistrict(partTarget?'formation_yard':'blueprint_foundry')} className="mt-3 min-h-11 text-sm font-semibold underline">{partTarget?'Inspect assembly and fitted parts':'Choose a blueprint to construct'}</button>
                  </div>:<p className="text-sm">Choose a published module to inspect it.</p>}
                  </div>
                </div>
                </>}
                {includedDoorParts.length>0&&<div className="border-t border-[#a7bcb3] p-4"><h4 className="font-bold">Customer Door foundation · included</h4><p className="mt-1 text-sm">These required components come with Customer Door formation; they are not optional purchases.</p><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{focusCatalog(includedDoorParts).map(item=><div key={item.item_key} className="min-w-0 rounded border border-[#a7bcb3] bg-white p-2"><EquipmentRender item={item} compact/><p className="mt-1 text-xs font-semibold">{item.name}</p><p className="text-xs">Included · 0 TRX</p></div>)}</div></div>}
              </div>
            </div>
          )}

          {district === 'boost_bay' && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-300">Acceleration Bay</p>
              <h3 className="mt-2 text-2xl font-black">Boost Bay · Finish your build sooner if you choose.</h3>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-200">Every boost has a displayed USD price and speed effect. Buy it only if it suits your budget, then install it on a compatible active build. The server updates the real remaining time; buying without installing does not accelerate anything.</p>
              <div data-file-folder-boost-target="active-construction" className="mt-4 rounded-2xl border border-amber-200/30 bg-[#291d14]/70 p-4">
                <label className="block text-sm font-bold text-amber-100">Choose which real build to accelerate
                  <select value={boostTarget?.id||''} onChange={event=>setBoostTargetId(event.target.value)} disabled={!activeBuilds.length} className="mt-3 min-h-12 w-full rounded-xl border border-amber-200/40 bg-[#141017] px-3 text-base text-white">
                    {!activeBuilds.length&&<option value="">No active construction</option>}
                    {activeBuilds.map((build:any)=><option key={build.id} value={build.id}>{build.title} · {duration(Math.max(0,Math.floor((new Date(build.completes_at).getTime()-now)/1000)))} remaining</option>)}
                  </select>
                </label>
                {boostTarget?<p className="mt-3 text-sm leading-6 text-stone-200">Current finish: {new Date(boostTarget.completes_at).toLocaleString()} · Live build speed ×{Number(boostTarget.speed_multiplier||1).toFixed(2)}. Purchased boosts must be installed on this build to change its schedule.</p>:<p className="mt-3 text-sm leading-6 text-amber-200">First begin construction in Blueprint Foundry. You can buy boosts later, after a real build starts.</p>}
                <button type="button" onClick={()=>enterDistrict('formation_yard')} className="mt-3 min-h-11 rounded-xl border border-amber-200/35 px-4 py-2 text-sm font-semibold text-amber-100">View construction time and parts</button>
              </div>
              {boostItems.length===0&&<p className="mt-4 rounded-xl border border-amber-200/20 p-4 text-sm text-amber-100">No acceleration boosters are currently published for purchase. Your real-time construction continues normally.</p>}
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {clearFocus}
                {focusCatalog(boostItems).map((item:any) => <div key={item.item_key} className="rounded-2xl border border-amber-300/12 bg-amber-400/[0.035] p-5">
                  <div className="flex items-start justify-between gap-3"><div><h4 className="font-bold text-white">{item.name}</h4><p className="mt-1 text-[9px] uppercase tracking-wider text-amber-300">Live acceleration</p></div><div className="text-right"><p className="flex items-center gap-1 text-sm font-black text-white"><Coins className="h-3.5 w-3.5 text-amber-300"/>{usd(item.price_flame_coin)}</p><p className="text-[10px] text-slate-300">{Number(item.price_flame_coin).toLocaleString()} TRX</p></div></div>
                  <p className="mt-3 text-xs leading-5 text-slate-400">{item.description}</p>
                  <p className="mt-3 text-sm text-slate-200">You already own: {Number(inventory.get(item.item_key) || 0)}</p>
                  <div className="mt-3"><EquipmentRender item={item} compact/></div>
                  <p className="mt-2 inline-flex rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-sm font-bold text-amber-100">After installation · ×{Number(item.effect_value || 1).toFixed(2)} build speed effect</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button disabled={busy===item.item_key} onClick={()=>act({action:'purchase_item',item_key:item.item_key,quantity:1},item.item_key)} className="min-h-12 rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-2 text-sm font-bold text-amber-100 disabled:opacity-50">{busy===item.item_key?'Purchasing…':'Buy for '+usd(item.price_flame_coin)}</button>
                    <button disabled={!boostTarget||Number(inventory.get(item.item_key)||0)<1||!isBuildPartCompatible(String(item.build_effect||'speed_boost'),String(boostTarget?.system_type||''))||Boolean(busy)} onClick={async()=>{if(!boostTarget)return;const done=await act({action:'apply_build_item',build_id:boostTarget.id,item_key:item.item_key},'boost:'+item.item_key);if(done)enterDistrict('formation_yard')}} className="min-h-12 rounded-xl border border-emerald-300/30 bg-emerald-300/10 px-4 py-2 text-sm font-bold text-emerald-100 disabled:opacity-40">Install on selected build</button>
                  </div>
                </div>)}
              </div>
            </div>
          )}

          {district === 'active_systems' && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-sky-300">Systems in Motion</p>
              <h3 className="mt-2 text-2xl font-black">Use your finished systems and record the work they carry.</h3>
              {worldApiPath==='/api/client/file-folder-world'&&<div className="mt-4"><WebsiteOperatingInstrument fileNumber={fileNumber}/></div>}
              <div className="mt-5 space-y-4">
                {(world?.systems || []).length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-slate-500">No system has finished construction yet.</p>}
                {(world?.systems || []).map((system:any) => <div key={system.id} className="rounded-2xl border border-sky-300/15 bg-sky-400/[0.035] p-5">
                  <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] uppercase tracking-wider text-sky-300">{system.system_type.replaceAll('_',' ')}</p><h4 className="mt-1 font-bold text-white">{system.title}</h4></div><CheckCircle2 className="h-5 w-5 text-emerald-300"/></div>
                  <div className="mt-3"><EquipmentRender item={system} mode="build" progress={100} installed={(system.configuration?.appliedParts||[]).length}/></div>
                  <div className="mt-4 space-y-2">{(system.entries || []).map((entry:any)=><div key={entry.id} className="flex items-start gap-3 rounded-xl border border-white/5 bg-black/20 p-3"><button aria-label={entry.status==='done'?'Reopen '+entry.title:'Complete '+entry.title} aria-pressed={entry.status==='done'} onClick={()=>act({action:'toggle_system_entry',entry_id:entry.id,status:entry.status==='done'?'open':'done'},entry.id)} className={`ff-entry-toggle mt-0.5 h-4 w-4 rounded-full border ${entry.status==='done'?'border-emerald-300 bg-emerald-300':'border-slate-600'}`}/><div><p className={`text-xs font-semibold ${entry.status==='done'?'text-slate-500 line-through':'text-slate-200'}`}>{entry.title}</p>{entry.body&&<p className="mt-1 text-[10px] leading-4 text-slate-500">{entry.body}</p>}{entry.evidence_type&&entry.evidence_type!=='internal'&&<p className="mt-1 text-[8px] font-black uppercase tracking-wider text-emerald-300/70">Field evidence · {String(entry.evidence_type).replaceAll('_',' ')}</p>}</div></div>)}</div>
                  <div className="ff-record-entry mt-4 flex gap-2"><input value={systemDrafts[system.id]||''} onChange={e=>setSystemDrafts({...systemDrafts,[system.id]:e.target.value})} placeholder="Record the next real operation…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"/><select value={systemEvidence[system.id]||'internal'} onChange={e=>setSystemEvidence({...systemEvidence,[system.id]:e.target.value})} className="rounded-xl border border-white/10 bg-black/30 px-2 text-[9px] font-black uppercase text-slate-300"><option value="internal">Internal</option><option value="customer_use">Customer use</option><option value="visitor_use">Visitor use</option><option value="fulfilment">Fulfilment</option><option value="delivery">Delivery</option><option value="service">Service</option><option value="revenue">Revenue</option></select><button disabled={!systemDrafts[system.id]?.trim() || busy===system.id} onClick={async()=>{await act({action:'add_system_entry',system_id:system.id,title:systemDrafts[system.id],evidence_type:systemEvidence[system.id]||'internal'},system.id);setSystemDrafts({...systemDrafts,[system.id]:''})}} className="rounded-xl bg-sky-500 px-3 text-slate-950 disabled:opacity-40"><Plus className="h-4 w-4"/></button></div>
                </div>)}
              </div>
            </div>
          )}

          {district === 'library_district' && (
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-cyan-300">Formation Intelligence</p>
              <h3 className="mt-2 text-2xl font-black">Understand the build while the Client is using it.</h3>
              <div className="mt-5 space-y-3">
                {(world?.library || []).map((entry:any)=><div key={entry.entry_key} className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                  <div className="flex items-start gap-3"><BookOpen className="mt-0.5 h-5 w-5 text-cyan-300"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold text-white">{entry.title}</h4><span className="text-[9px] uppercase tracking-wider text-slate-500">{entry.status || 'available'}</span></div><p className="mt-2 text-xs leading-5 text-slate-400">{entry.summary}</p>{entry.status!=='available'&&<p className="mt-3 rounded-xl border border-cyan-300/10 bg-cyan-400/[0.03] p-3 text-[11px] leading-5 text-slate-300">{entry.lesson}</p>}<p className="mt-3 text-[10px] text-slate-500">Movement: {entry.movement}</p>{entry.status!=='complete'&&<button onClick={()=>act({action:entry.status==='in_progress'?'library_complete':'library_start',entry_key:entry.entry_key},entry.entry_key)} disabled={busy===entry.entry_key} className="mt-4 inline-flex items-center gap-1 rounded-full border border-cyan-300/20 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-cyan-200 disabled:opacity-50">{entry.status==='in_progress'?'Complete movement':'Begin movement'}<ChevronRight className="h-3.5 w-3.5"/></button>}</div></div>
                </div>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
