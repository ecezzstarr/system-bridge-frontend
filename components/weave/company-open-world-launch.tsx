'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { CompanyGroundsInterface } from './company-grounds-interface'
import styles from './company-grounds-interface.module.css'

// The homepage never downloads the scene or starts WebGL just to show sign-in.
const OfficialGrounds = dynamic(() => import('@/app/company-grounds/3d/page'), {
  ssr: false,
  loading: () => <p className={styles.worldStatus} role="status">Preparing Company Grounds…</p>,
})

class CompanySceneBoundary extends Component<{children:ReactNode}, {failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError() { return {failed:true} }
  render() {
    if(this.state.failed) return <div className={styles.worldStatus} role="alert">
      <p>The 3D scene could not open on this device.</p>
      <p>Return to the directory to use the same Weave entrances.</p>
    </div>
    return this.props.children
  }
}

export function CompanyOpenWorldLaunch() {
  const [opened,setOpened]=useState(false)
  const exit=useRef<HTMLButtonElement>(null)
  useEffect(()=>{if(opened)exit.current?.focus()},[opened])
  if(!opened)return <CompanyGroundsInterface onOpenWorld={()=>setOpened(true)}/>
  return <div className={styles.worldStage} data-weave-open-world-home="live">
    <nav className={styles.worldControls} aria-label="Company Grounds controls">
      <button ref={exit} type="button" onClick={()=>setOpened(false)}>Company directory</button>
      <Link href="/login" prefetch={false}>Sign in</Link>
    </nav>
    <CompanySceneBoundary><OfficialGrounds/></CompanySceneBoundary>
  </div>
}
