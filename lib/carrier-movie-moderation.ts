import { randomUUID } from 'node:crypto'
import { carrierPublicPlayer } from './carrier-public-player'

export type MovieActor={id:string;role:string;username:string}
export const movieCategories=['comedy','movies','edits','social','other'] as const
type Queryable={query:(text:string,values?:any[])=>Promise<{rows:any[]}>}
type Tx=Queryable & {release:()=>void}
type MovieDb=Queryable & {connect:()=>Promise<Tx>}
export class MovieError extends Error {constructor(message:string,public status=400){super(message)}}
const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
const text=(value:unknown,max:number,min=1)=>typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max?value.trim():null
const eligible=(role:string)=>['agent','bridger','admin'].includes(role)
const userRoles=['agent','bridger','admin','client','legion']
const publicColumns='id,title,creator,description,category,source_url'
const staffColumns=publicColumns+',state,submitted_at,reviewed_at'
const publicCommentColumns='c.id,c.public_name,c.body,c.created_at'
export async function listCuratedMoviePosts(db:Queryable){
  const {rows}=await db.query('SELECT '+publicColumns+" FROM carrier_movie_posts WHERE state='published' ORDER BY reviewed_at DESC,id DESC LIMIT 100")
  return rows.flatMap(row=>{
    const media=carrierPublicPlayer(row.source_url)
    return media?[{id:String(row.id),title:String(row.title),description:String(row.description),channel:String(row.creator),channelUrl:null,media,curated:true,category:String(row.category)}]:[]
  })
}
export async function listRemovedMovieKeys(db:Queryable,keys:string[]){
  // A removed curated source must not reappear through a duplicate public replay.
  if(!keys.length)return []
  const {rows}=await db.query("SELECT media_key FROM carrier_movie_posts WHERE state='removed' AND media_key=ANY($1::text[])",[keys.slice(0,100)])
  return rows.map(row=>String(row.media_key))
}
/** The combined public feed is not allowed to bypass a moderation removal.
 * If either public read fails, report unavailable instead of returning unchecked replays. */
export async function combineCarrierMovieFeed<T extends {media:{key:string}}>(db:Queryable,clientPosts:readonly T[]){
 try{
  const [curated,removed]=await Promise.all([listCuratedMoviePosts(db),listRemovedMovieKeys(db,clientPosts.map(post=>post.media.key))])
  const claimed=new Set([...removed,...curated.map(post=>post.media.key)])
  return {posts:[...curated,...clientPosts.filter(post=>!claimed.has(post.media.key))],moderationAvailable:true as const}
 }catch{return {posts:[],moderationAvailable:false as const}}
}
export async function listMovieComments(db:Queryable,postId:unknown){
  if(!uuid(postId))throw new MovieError('Invalid video.')
  const {rows}=await db.query('SELECT '+publicCommentColumns+" FROM carrier_movie_comments c JOIN carrier_movie_posts p ON p.id=c.post_id WHERE p.id=$1::uuid AND p.state='published' AND c.state='published' ORDER BY c.created_at DESC,c.id DESC LIMIT 50",[postId])
  return rows
}
export async function movieDesk(db:Queryable,actor:MovieActor){
  if(!eligible(actor.role))throw new MovieError('Staff curation access required.',403)
  const admin=actor.role==='admin'
  const posts=await db.query('SELECT '+staffColumns+' FROM carrier_movie_posts '+(admin?'': 'WHERE submitted_by=$1::uuid ')+"ORDER BY CASE state WHEN 'pending' THEN 0 ELSE 1 END,submitted_at DESC LIMIT 100",admin?[]:[actor.id])
  const comments=admin?await db.query("SELECT c.id,c.public_name,c.body,c.state,c.created_at,p.title AS post_title FROM carrier_movie_comments c JOIN carrier_movie_posts p ON p.id=c.post_id WHERE c.state IN ('pending','published') ORDER BY CASE c.state WHEN 'pending' THEN 0 ELSE 1 END,c.created_at DESC LIMIT 100"):{rows:[]}
  return {posts:posts.rows,comments:comments.rows,canModerate:admin}
}
export async function movieMutation(db:MovieDb,actor:MovieActor,body:any){
 if(!body||typeof body!=='object'||!uuid(actor.id)||!([...userRoles,'carrier_guest'].includes(actor.role)))throw new MovieError('Active account required.',403)
 const action=body.action
 if(actor.role==='carrier_guest'&&action!=='comment')throw new MovieError('Public visitors can only submit comments.',403)
 if(action==='suggest'){
   if(!eligible(actor.role))throw new MovieError('Staff curation access required.',403)
   const media=typeof body.sourceUrl==='string'&&body.sourceUrl.length<=2048?carrierPublicPlayer(body.sourceUrl):null
   const title=text(body.title,120), creator=text(body.creator,100), description=text(body.description??'',600,0)
   if(!media||!title||!creator||description===null||!movieCategories.includes(body.category)||body.attributionConfirmed!==true)throw new MovieError('Provide an official player link, original creator, category and attribution confirmation.')
   const client=await db.connect()
   try{
     await client.query('BEGIN')
     await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",['carrier-movie-submit:'+actor.id])
     const cap=await client.query("SELECT count(*)::int AS n FROM carrier_movie_posts WHERE submitted_by=$1::uuid AND submitted_at>now()-interval '1 day'",[actor.id])
     if(Number(cap.rows[0]?.n)>=20)throw new MovieError('Daily curation limit reached.',429)
     const result=await client.query("INSERT INTO carrier_movie_posts(id,media_key,source_url,title,creator,description,category,attribution_confirmed,submitted_by) VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8) ON CONFLICT(media_key) DO NOTHING RETURNING id,state",[randomUUID(),media.key,media.source,title,creator,description,body.category,actor.id])
     if(!result.rows[0])throw new MovieError('This original video already exists in the curation desk.',409)
     await client.query('COMMIT')
     return result.rows[0]
   }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
 }
 if(action==='comment'){
   const bodyText=text(body.body,500), name=text(actor.username,64)
   if(!uuid(body.postId)||!bodyText||!name)throw new MovieError('Enter a comment of 1–500 characters.')
   const client=await db.connect()
   try{
     await client.query('BEGIN')
     await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",['carrier-movie-comment:'+actor.id])
     const guest=actor.role==='carrier_guest'
     if(guest){
       // Global gate bounds the public queue even if a visitor clears cookies repeatedly.
       await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",['carrier-public-guest-comments'])
       const total=await client.query("SELECT count(*)::int AS n FROM carrier_movie_comments WHERE guest=true AND created_at>now()-interval '1 day'")
       if(Number(total.rows[0]?.n)>=100)throw new MovieError('Public discussion is at capacity today. Please try again later.',429)
     }
     const limit=await client.query("SELECT count(*)::int AS n FROM carrier_movie_comments WHERE author_id=$1::uuid AND created_at>now()-interval '1 minute'",[actor.id])
     if(Number(limit.rows[0]?.n)>=5)throw new MovieError('Please wait before commenting again.',429)
     // Row lock makes removal and comment submission mutually exclusive.
     const post=await client.query("SELECT id FROM carrier_movie_posts WHERE id=$1::uuid AND state='published' FOR UPDATE",[body.postId])
     if(!post.rows[0])throw new MovieError('This video is unavailable.',404)
     const result=await client.query("INSERT INTO carrier_movie_comments(id,post_id,author_id,public_name,body,guest) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,state",[randomUUID(),body.postId,actor.id,name,bodyText,guest])
     await client.query('COMMIT')
     return result.rows[0]
   }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
 }
 if(action==='moderate_post'||action==='moderate_comment'){
   if(actor.role!=='admin')throw new MovieError('Administrations authorization required.',403)
   if(!uuid(body.id)||!['published','rejected','removed'].includes(body.state))throw new MovieError('Invalid moderation decision.')
   if(body.state==='published'&&body.reviewConfirmed!==true)throw new MovieError('Confirm the content review before publication.')
   const client=await db.connect()
   try{
     await client.query('BEGIN')
     let result
     if(action==='moderate_post'){
       if(body.state==='published'){
         const found=await client.query("SELECT source_url,attribution_confirmed FROM carrier_movie_posts WHERE id=$1::uuid AND state='pending' FOR UPDATE",[body.id])
         if(!found.rows[0]?.attribution_confirmed||!carrierPublicPlayer(found.rows[0].source_url))throw new MovieError('Original source or pending review is unavailable.',409)
       }
       result=await client.query("UPDATE carrier_movie_posts SET state=$2,reviewed_by=$3,reviewed_at=now() WHERE id=$1::uuid AND (state='pending' AND $2 IN ('published','rejected') OR state='published' AND $2='removed') RETURNING id,state",[body.id,body.state,actor.id])
     }else{
       result=await client.query("UPDATE carrier_movie_comments c SET state=$2,reviewed_by=$3,reviewed_at=now() FROM carrier_movie_posts p WHERE c.id=$1::uuid AND p.id=c.post_id AND (c.state='pending' AND $2 IN ('published','rejected') OR c.state='published' AND $2='removed') AND ($2<>'published' OR p.state='published') RETURNING c.id,c.state",[body.id,body.state,actor.id])
     }
     if(!result.rows[0])throw new MovieError('The item is no longer in that review state.',409)
     await client.query('COMMIT')
     return result.rows[0]
   }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
 }
 throw new MovieError('Unknown Movie Center action.')
}
