/** A Time's approved visual directions. These produce raster artwork, never meshes. */
export const FLAME_VISUAL_BRIEFS = {
 'hope-work': {
  role:'bridger',label:'Hope · Confirmed work scene',size:'1024x1536',
  direction:'Create an editorial photograph of the confirmed service or product in the supplied brief. Use only the described work, tools and setting. Never infer a trade from appearance or a handle. Compose a tactile close-up with natural side light and a clear focal point above the lower third. This is an imagined scene. No people, lettering, testimonials, invented qualifications, earnings or business claims.',
 },
 'hope-social': {
  role:'bridger',label:'Hope · Social campaign',size:'1024x1536',
  direction:'Design a phone-first TikTok or social campaign cover. Set one clear focal point, keep the important subject inside the central safe crop, and leave space for caption overlays. Use only supplied, verified claims and exact text. No platform logos, reviews or made-up endorsements.',
 },
 'hope-3d': {
  role:'bridger',label:'Hope · 3D outreach concept',size:'1024x1536',
  direction:'Render a tactile 3D campaign concept with a recognizable hero object, believable materials, contact shadows and strong mobile framing. Leave quiet space for the Bridger to add reviewed copy. Do not invent testimonials, people, prices or performance claims.',
 },
 'stability-3d': {
  role:'agent',label:'Stability · 3D product render',size:'1024x1024',
  direction:'Produce a premium 3D studio concept of the described physical product with plausible materials, texture, geometry, lighting and a clear silhouette. Preserve only supplied dimensions and branding. Do not invent packaging claims, stock, certification, ingredients or price.',
 },
 'stability-outlet': {
  role:'agent',label:'Stability · Outlet display',size:'1536x1024',
  direction:'Make an architectural retail visualization: shelf placement, walking clearance, visible product arrangement and simple signage hierarchy. Treat the outlet as a proposal, not an identified real location or proof of delivery. Do not invent labels, price or stock.',
 },
 'dream-3d': {
  role:'client',label:'Dream Lovely · 3D business space',size:'1536x1024',
  direction:'Create a buildable-looking 3D concept render for the owner’s business space. Use coherent geometry, grounded camera perspective, layered daylight and tactile materials. Keep the scene uncluttered and leave scope undefined where details are missing. A concept is not evidence that a space exists.',
 },
 'dream-door': {
  role:'client',label:'Dream Lovely · Customer Door artwork',size:'1536x1024',
  direction:'Design a premium Customer Door visual with a clear commercial subject, deliberate negative space for the real interface and a center-safe crop. The artwork is not a live interface. No fake checkout controls, customer data, invented brand or pricing.',
 },
} as const

export type FlameVisualBriefId = keyof typeof FLAME_VISUAL_BRIEFS

export function isFlameVisualBrief(value:unknown):value is FlameVisualBriefId{
 return typeof value==='string'&&Object.prototype.hasOwnProperty.call(FLAME_VISUAL_BRIEFS,value)
}

export function canUseFlameVisualBrief(role:string,id:FlameVisualBriefId){
 return role==='admin'||FLAME_VISUAL_BRIEFS[id].role===role
}

export function flameVisualBriefsFor(role:string){
 return (Object.keys(FLAME_VISUAL_BRIEFS) as FlameVisualBriefId[])
  .filter(id=>canUseFlameVisualBrief(role,id))
  .map(id=>({id,label:FLAME_VISUAL_BRIEFS[id].label,size:FLAME_VISUAL_BRIEFS[id].size}))
}
