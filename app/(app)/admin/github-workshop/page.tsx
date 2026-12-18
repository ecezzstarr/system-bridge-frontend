'use client'

import Link from 'next/link'
import {GitBranch} from 'lucide-react'
import {useAuth} from '@/lib/auth-provider'
import WorkGithubOracleFlow from '@/components/admin/work-github-oracle-flow'

const keepOnBoard=()=>{}

export default function GithubWorkshopPage(){
 const {isInitialized,user,token}=useAuth()
 if(!isInitialized)return <main className="p-6">Opening A Time…</main>
 if(user?.role!=='admin'||!token)return <main className="p-6">Administrations access required.</main>
 return <main className="min-h-dvh bg-[#071625] px-3 py-7 text-slate-100 sm:px-6" data-admin-github-workshop="protected">
   <div className="mx-auto max-w-6xl">
    <Link href="/admin/control-center" className="text-xs font-bold text-sky-200 underline">A Time · Administrations</Link>
    <header className="mt-4 rounded-2xl border border-sky-200/20 bg-[#102840] p-5 sm:p-7">
      <GitBranch aria-hidden="true" className="h-6 w-6 text-sky-200"/>
      <h1 className="mt-3 text-3xl font-bold">GitHub Workshop</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-200">Code with Eight on a draft, review the exact change, and authorize its protected merge only after checks pass. Merging to GitHub does not deploy Weave.</p>
      <nav aria-label="Development workshops" className="mt-4 flex flex-wrap gap-2">
       <Link href="/admin/code-workshop" className="rounded-lg bg-sky-100 px-4 py-3 text-sm font-bold text-slate-950">Code with Eight</Link>
       <Link href="/admin/release-workshop" className="rounded-lg border border-white/25 px-4 py-3 text-sm font-semibold text-sky-100">Open Release Workshop</Link>
      </nav>
    </header>
    <WorkGithubOracleFlow token={token} onMainChange={keepOnBoard} workerOnline={false} activeRelease={null} githubWorkshop/>
   </div>
 </main>
}
