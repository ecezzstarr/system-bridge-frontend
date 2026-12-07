/** Live human chat is independent of Flame transcripts, model tools and billing. */
export const liveConversationRoles=['admin','bridger','agent','client'] as const
export type LiveRole=(typeof liveConversationRoles)[number]
export type LivePerson={id:string;name:string;role:LiveRole;assigned_agent_id?:string|null;referred_by?:string|null;referred_by_bridger_id?:string|null}
export type LiveState='pending'|'accepted'|'declined'|'ended'|'expired'
export const liveConversationHref='/flame-conversations'
export function liveConversationIntent(message:string){
 const q=message.trim().toLowerCase().replace(/[.!?]+$/,'')
 return /^(?:(?:echo|eight)[, ]+)?(?:please )?(?:open live conversations|(?:start|join|request) (?:a )?live (?:human )?(?:chat|conversation)(?: with (?:[a-z ]{1,70}))?)$/.test(q)
}
export const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
export const isLiveRole=(v:unknown):v is LiveRole=>liveConversationRoles.some(role=>role===v)

export function directLiveChannel(a:LivePerson,b:LivePerson){
 if(a.id===b.id||(a.role==='admin'&&b.role==='admin'))return null
 if(a.role==='admin'||b.role==='admin')return 'Administrations'
 const agent=a.role==='agent'?a:b.role==='agent'?b:null
 const bridger=a.role==='bridger'?a:b.role==='bridger'?b:null
 const client=a.role==='client'?a:b.role==='client'?b:null
 if(agent&&bridger&&bridger.assigned_agent_id===agent.id)return 'Hope · Stability assignment'
 if(client&&bridger&&(client.referred_by||client.referred_by_bridger_id)===bridger.id)return 'Dream Lovely · Assigned Bridger'
 if(client&&agent&&client.assigned_agent_id===agent.id)return 'Dream Lovely · Assigned Agent'
 return null
}

export function nextLiveState(state:LiveState,action:unknown,recipient:boolean):LiveState|null{
 if(state==='pending'&&recipient&&action==='accept')return 'accepted'
 if(state==='pending'&&recipient&&action==='decline')return 'declined'
 if((state==='accepted'||(state==='pending'&&!recipient))&&action==='end')return 'ended'
 return null
}

export const liveConversationSchema=[
 `CREATE TABLE IF NOT EXISTS weave_live_conversations (
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(), starter_id uuid NOT NULL REFERENCES users(id),
   recipient_id uuid NOT NULL REFERENCES users(id), request_id uuid NOT NULL, channel text NOT NULL,
   state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','accepted','declined','ended','expired')),
   created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
   CHECK(starter_id<>recipient_id), UNIQUE(starter_id,request_id))`,
 `CREATE UNIQUE INDEX IF NOT EXISTS weave_live_open_pair ON weave_live_conversations
   (LEAST(starter_id,recipient_id),GREATEST(starter_id,recipient_id)) WHERE state IN ('pending','accepted')`,
 `CREATE INDEX IF NOT EXISTS weave_live_incoming ON weave_live_conversations(recipient_id,updated_at DESC)`,
 `CREATE INDEX IF NOT EXISTS weave_live_outgoing ON weave_live_conversations(starter_id,updated_at DESC)`,
 `CREATE TABLE IF NOT EXISTS weave_live_conversation_messages (
   id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, conversation_id uuid NOT NULL REFERENCES weave_live_conversations(id),
   author_id uuid NOT NULL REFERENCES users(id), request_id uuid NOT NULL,
   body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 4000), created_at timestamptz NOT NULL DEFAULT now(),
   UNIQUE(conversation_id,author_id,request_id))`,
 `CREATE INDEX IF NOT EXISTS weave_live_messages_room ON weave_live_conversation_messages(conversation_id,id DESC)`,
] as const
