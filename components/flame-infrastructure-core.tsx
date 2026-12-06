'use client'
import dynamic from 'next/dynamic'
import { Flame } from 'lucide-react'
import styles from './flame-infrastructure-core.module.css'

const FlameCoreScene=dynamic(()=>import('./flame-core-scene'),{ssr:false})

export type FlameCoreState = 'processing' | 'ready' | 'blocked' | 'unverified' | 'linked'
const labels:Record<FlameCoreState,string> = {
 processing:'Processing request',ready:'Account interaction available',blocked:'Action or connection requires attention',
 unverified:'Connection not verified',linked:'Open authorized workspace',
}

/** Physical identity only. Never represents measured compute, model health, or income. */
export function FlameInfrastructureCore({state,detail,compact=false,identity='Flame'}:{state:FlameCoreState;detail?:string;compact?:boolean;identity?:'Flame'|'Echo'}){
 return <div className={styles.shell+(compact?' '+styles.compact:'')} data-flame-infrastructure="core" data-state={state}>
  <div className={styles.core} aria-hidden="true"><div className={styles.ring}/><div className={styles.lens}><Flame strokeWidth={1.5}/></div>{!compact&&<><div className={styles.model}><FlameCoreScene state={state}/></div><div className={styles.modelEmblem}><Flame strokeWidth={1.5}/></div></>}</div>
  <div className={styles.copy}>
   <p className={styles.eyebrow}>{identity==='Echo'?'WEAVE · Your workspace Flame':'WEAVE · Intelligence infrastructure'}</p>
   <p className={styles.title}>{identity}</p>
   <p className={styles.status} role="status"><span className={styles.dot} aria-hidden="true"/>{labels[state]}</p>
   {detail&&<p className={styles.detail}>{detail}</p>}
  </div>
 </div>
}
