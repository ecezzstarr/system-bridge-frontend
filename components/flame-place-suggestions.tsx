'use client'

import Link from 'next/link'
import {ArrowUpRight} from 'lucide-react'
import {useAuth} from '@/lib/auth-provider'
import {useEnvironmentOrganizer} from '@/components/world/environment-organizer-provider'
import type {FlameDirection} from '@/lib/flame-environment'
import {suggestWeavePlaces} from '@/lib/weave-action-search'
import css from './flame-chat-ui.module.css'

/** No network request, chat turn, or operation is triggered by typing or by highlighting a match. */
export function FlamePlaceSuggestions({draft,disabled=false,currentPath,onOpen}:{draft:string;disabled?:boolean;currentPath?:string;onOpen?:()=>void}){
 const {user,isAuthenticated}=useAuth()
 const {ready,isVisible}=useEnvironmentOrganizer()
 if(disabled||!isAuthenticated||!user?.role||!ready)return null
 const results=suggestWeavePlaces(user.role,draft,href=>href!==currentPath&&isVisible(href))
 if(!results.length)return null
 return <nav aria-label="Suggested Weave places" className={css.placeMatches} data-weave-place-suggestions>
   <p>Open a place</p>
   {results.map(place=><Link key={place.href} href={place.href} prefetch={false}
     onClick={onOpen}><span>{place.title}<small>{place.department}</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link>)}
 </nav>
}

/** Only server-returned directions are rendered; the local organizer can still hide a route. */
export function FlamePlaceDirections({directions}:{directions:FlameDirection[]}){
 const {ready,isVisible}=useEnvironmentOrganizer()
 const results=ready?directions.filter(place=>isFlamePlaceHref(place.href)&&isVisible(place.href)):[]
 if(!results.length)return null
 return <nav aria-label="Matching Weave places" className={css.placeMatches}>
   {results.map(place=><Link key={place.href} href={place.href} prefetch={false}>{place.title}<ArrowUpRight size={16} aria-hidden="true"/></Link>)}
 </nav>
}
export function isFlamePlaceHref(href:unknown):href is string{
 return typeof href==='string'&&/^\/(?!\/)[a-zA-Z0-9_/#:.?=&-]*$/.test(href)
}
