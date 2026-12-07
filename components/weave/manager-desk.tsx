import type {ReactNode} from 'react'
import styles from './manager-desk.module.css'

export function ManagerDesk({name,position,description,signal,children}:{
  name?:string|null;position:string;description:string;signal?:ReactNode;children?:ReactNode
}){
  const firstName=name?.trim().split(/\s+/)[0]
  return <header className={styles.desk} data-weave-manager-desk data-weave-workspace-standard="management">
    <div className={styles.main}>
      <p className={styles.location}>Weave of Presence Ltd <span aria-hidden>·</span> Management</p>
      <h1>{position}</h1>
      <p className={styles.greeting}>{firstName?`Welcome back, ${firstName}.`:'Welcome to your workspace.'}</p>
      <p className={styles.description}>{description}</p>
      {children&&<div className={styles.links}>{children}</div>}
    </div>
    {signal&&<aside className={styles.signal} aria-label="Start here">{signal}</aside>}
  </header>
}

export function ManagerDeskAction({children,href,onClick}:{children:ReactNode;href?:string;onClick?:()=>void}){
  if(href)return <a className={styles.action} href={href}>{children}</a>
  return <button type="button" className={styles.action} onClick={onClick}>{children}</button>
}
