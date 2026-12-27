/**
 * Platform projects are Client-owned construction plans, not packaged copies
 * of third-party services. A stage points to a real WEAVE blueprint; completing
 * a stage means a Client-owned system was commissioned, not that a TikTok/X/
 * Facebook-scale hosted product has been magically provisioned.
 */
export const FILE_FOLDER_PLATFORM_TEMPLATES = {
  hosted_business_platform: {
    name: 'Independent business platform',
    example: 'Your website, member experience and business operations',
    description: 'Assemble the public entrance, customer interface, records, service workflow and system connections for your own business. Select the payment workshop only for authorized payment operations.',
    stages: ['customer_door','mobile_service_app','data_room','service_workflow','integration_network','payments_gateway'],
    productionGap: 'These are existing construction systems, not a complete hosted platform. A verified project-specific website runtime, custom domain, member isolation, account recovery and eligible owner merchant checkout remain separate technical release gates. No investment, custody or deposit facility is enabled.',
  },
  short_video: {
    name: 'Short-video platform',
    example: 'Video discovery and creator community',
    description: 'Plan your own creator video product. Public uploads, recommendations, moderation, hosting and media processing need separate implementation before launch.',
    stages: ['customer_door','mobile_service_app','creator_booth','broadcast_studio','streaming_gate','media_network','campaign_system'],
    productionGap: 'User-created video upload, transcoding, storage, playback, recommendation ranking, account safety and public feed are not yet provisioned by these builds.',
  },
  microblog: {
    name: 'Public conversation platform',
    example: 'Posts, discussions and public timelines',
    description: 'Start a Client-owned conversation network. Social identities, public posts, follow graphs, timelines and moderation require additional working software.',
    stages: ['customer_door','mobile_service_app','data_room','campaign_system','integration_network','operations_suite'],
    productionGap: 'A public posting API, authentication for your members, follow graph, delivery feed, moderation and notifications are not yet included.',
  },
  social_community: {
    name: 'Social community platform',
    example: 'Profiles, groups and community spaces',
    description: 'Build the systems around a Client-owned social community; groups, messaging, feed and identity products must be developed and tested as operating software.',
    stages: ['customer_door','mobile_service_app','data_room','operations_suite','campaign_system','integration_network'],
    productionGap: 'Member profiles, friend/group graphs, feeds, messages, media safety, privacy controls and public signup still need dedicated implementation.',
  },
  video_channel: {
    name: 'Video and live platform',
    example: 'Channels, broadcasts and creator programs',
    description: 'Develop a Client-owned media service using the existing creator and public stream infrastructure.',
    stages: ['customer_door','creator_booth','broadcast_studio','streaming_gate','media_network','mobile_service_app'],
    productionGap: 'A general public on-demand upload service, transcoding, playback CDN, creator memberships and recommendation feed are not provided automatically.',
  },
  commerce_platform: {
    name: 'Multi-seller marketplace',
    example: 'A Client-owned platform for offers and orders',
    description: 'Develop a commerce platform using the existing Customer Door, store and marketplace construction and operating records.',
    stages: ['customer_door','commerce_storefront','marketplace_network','payments_gateway','route_station'],
    productionGap: 'Full marketplace settlement, seller onboarding, fraud controls and payment integration require explicit implementation and verification.',
  },
  hospital_system: {
    name:'Hospital and clinic network', example:'Administrative hospital systems and supply',
    description:'Develop a Client-owned hospital or clinic administration project with distinct construction parts for schedules, operations and supply workflows.',
    stages:['customer_door','clinic_operations','hospital_operations_hub','medicine_supply_planning','public_health_coordination','integration_network'],
    productionGap:'This is an administrative construction plan. Clinical records, patient scheduling, diagnosis, prescribing, medical safety certification and live hospital operation are not provided without separately verified systems, professional oversight and compliance.',
  },
  public_administration: {
    name:'Public administration platform', example:'Services, agencies and national coordination',
    description:'Model departments and public-service software, from local requests to a larger national systems architecture, retaining accountable human authorization.',
    stages:['customer_door','public_services_portal','municipal_operations','public_audit_office','civic_identity_architecture','national_systems_architecture','integration_network'],
    productionGap:'No government authority is granted. Public procurement, identity credentials, official case processing, legal compliance, cybersecurity and agency-scale services require authorized deployment and independent validation.',
  },
  market_infrastructure: {
    name:'Markets and trading infrastructure', example:'Physical market administration and merchants',
    description:'Construct a public market management system with stalls, vendor workflows, store operations, orders and distribution.',
    stages:['customer_door','municipal_market_hall','commerce_storefront','marketplace_network','route_station'],
    productionGap:'Market construction planning is distinct from operational payments, statutory inspection, supplier onboarding and verified external settlements.',
  },
  agricultural_network: {
    name:'Agriculture and food systems', example:'Farms, supply and distribution',
    description:'Construct an agriculture supply coordination system that ties field work and markets into broader logistics.',
    stages:['customer_door','agriculture_supply_network','municipal_market_hall','transport_coordination','route_station'],
    productionGap:'Farm data, weather sensors, food safety approvals, certified logistics, orders and distribution integrations require separate operational implementation.',
  },
  education_network: {
    name:'Schools and education network', example:'Campuses, lessons and school administration',
    description:'Compose school administration, training, records and service workflows in a Client-owned education platform.',
    stages:['customer_door','education_campus_system','learning_lab','data_room','operations_suite'],
    productionGap:'No accreditation, protected student-information system or government school administration authority is automatically created.',
  },
  transportation_network: {
    name:'Transport and mobility platform', example:'Routes, fleets and logistics',
    description:'Create fleet and transport administration software and connect it to distribution and work scheduling.',
    stages:['customer_door','transport_coordination','route_station','integration_network'],
    productionGap:'Vehicle tracking, real-time dispatch, safety-critical routing and transport authority require external live integrations and validation.',
  },
  utility_infrastructure: {
    name:'Public utilities system', example:'Assets, maintenance and service coordination',
    description:'Plan utilities asset work, inspection and service request workflows through modular construction.',
    stages:['customer_door','utility_service_operations','municipal_operations','public_audit_office','integration_network'],
    productionGap:'This does not control real water, energy or communications infrastructure, issue public alerts or satisfy critical-infrastructure security certification.',
  },
  emergency_coordination: {
    name:'Emergency preparedness system', example:'Response plans and readiness coordination',
    description:'Construct readiness plans, training and administrative resource coordination for emergencies.',
    stages:['customer_door','emergency_preparedness_centre','public_services_portal','transport_coordination','public_audit_office'],
    productionGap:'No emergency call handling, incident dispatch, medical triage or live rescue function is enabled. Such systems require explicit authorized and tested integrations.',
  },
  flame_creative: {
    name:'Flame Creative Industry', example:'Design, content and media production',
    description:'Build a Client-owned creative service business with an intake and delivery workflow.',
    stages:['customer_door','creator_booth','service_workflow','operations_board'],
    productionGap:'Creative providers must be enabled, costs reviewed and commercial rights verified. Human review and actual delivery remain necessary; native image generation is not included.',
  },
  flame_software: {
    name:'Flame Software Industry', example:'Websites and business software',
    description:'Develop a service that designs and delivers verified business systems.',
    stages:['customer_door','research_room','service_workflow','mobile_service_app','integration_network'],
    productionGap:'Source development, tests, secure hosting and Client-specific deployment must be separately performed. A commissioned construction system is not a working customer application.',
  },
  flame_research: {
    name:'Flame Research Industry', example:'Market and technical research',
    description:'Establish a repeatable research and evidence-review service.',
    stages:['customer_door','research_room','data_room','intelligence_lab','service_workflow'],
    productionGap:'Source access, evidence verification and human quality review are required. Native general language inference is not yet active; no research accuracy or demand is guaranteed.',
  },
  flame_education: {
    name:'Flame Education Industry', example:'Learning content and tutoring support',
    description:'Develop a Client-owned learning service with structured lessons and service delivery.',
    stages:['customer_door','learning_lab','research_room','service_workflow'],
    productionGap:'Content quality, age-appropriate safeguards, privacy and any required accreditation must be verified before offering education services.',
  },
  flame_support: {
    name:'Flame Customer Service Industry', example:'Business support and request handling',
    description:'Build a service desk and accountable request-to-resolution workflow.',
    stages:['customer_door','ai_service_desk','data_room','service_workflow'],
    productionGap:'Customer-facing language inference, tenant isolation, consent, escalation and quality checks need separate implementation and validation. A service desk is not an autonomous public AI endpoint.',
  },
  flame_automation: {
    name:'Flame Enterprise Automation Industry', example:'Workflow design and business integration',
    description:'Develop a service that connects authorized operations and records.',
    stages:['customer_door','operations_board','service_workflow','integration_network','operations_suite'],
    productionGap:'Each integration needs its own permissions, credentials, runtime adapter and verification. No automatic third-party operation or financial authorization is implied.',
  },
  manufacturing: {
    name: 'Manufacturing and distribution',
    example: 'A production workshop with batch records and dispatch',
    description: 'Plan production, document quality checks and coordinate customer orders and delivery.',
    stages: ['research_room','operations_board','service_workflow','data_room','customer_door','route_station'],
    productionGap: 'These systems organize work. Physical equipment, product testing, qualified review and any required approvals must be arranged separately.',
  },
  custom_platform: {
    name: 'Original platform',
    example: 'A platform designed from your idea',
    description: 'Name your idea and construct the first operating components. You choose the future development path.',
    stages: ['customer_door','operations_board','mobile_service_app','integration_network'],
    productionGap: 'A custom public product, production hosting and its unique features still require design, integration and technical validation.',
  },
} as const

export type FileFolderPlatformKind = keyof typeof FILE_FOLDER_PLATFORM_TEMPLATES
export type FileFolderPlatformProject = {
  id:string
  client_id:string
  file_number:string
  kind:FileFolderPlatformKind
  title:string
  purpose:string|null
  created_at:string
  updated_at:string
}
export function isFileFolderPlatformKind(value:unknown):value is FileFolderPlatformKind{
  return typeof value==='string' && Object.hasOwn(FILE_FOLDER_PLATFORM_TEMPLATES,value)
}

type BuildRef={blueprint_key?:string;status?:string;title?:string;id?:string}
type SystemRef={system_type?:string;status?:string;title?:string;id?:string;configuration?:{blueprintKey?:string}}

export function platformProjectProgress(
  project:Pick<FileFolderPlatformProject,'kind'>,
  builds:readonly BuildRef[],
  systems:readonly SystemRef[],
  catalog:readonly {blueprint_key:string;name?:string;published?:boolean}[]=[]
){
  const blueprintNames=new Map(catalog.map(b=>[b.blueprint_key,b.name||b.blueprint_key]))
  const stages=FILE_FOLDER_PLATFORM_TEMPLATES[project.kind].stages.map((key)=>{
    const built=systems.find(s=>s.status==='active'&&(s.configuration?.blueprintKey===key||s.system_type===key))
    const pending=builds.find(b=>b.blueprint_key===key&&b.status==='building')
    return {
      blueprintKey:key,
      label:blueprintNames.get(key)||key.replaceAll('_',' '),
      status:built?'operating' as const:pending?'building' as const:'not_started' as const,
      buildId:pending?.id||null,
      systemId:built?.id||null,
    }
  })
  return {
    stages,
    completed:stages.filter(s=>s.status==='operating').length,
    total:stages.length,
    // Reaching the blueprint milestones does not establish that a complete
    // third-party-scale social platform is ready for public launch.
    technicalLaunchVerified:false as const,
  }
}
