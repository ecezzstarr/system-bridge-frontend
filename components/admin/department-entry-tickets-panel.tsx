'use client'
import { UsdValue } from '@/components/usd-value'

import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Copy, Loader2, RefreshCw, Ticket, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { visiblePoll } from '@/lib/visible-poll'

type EntryTicket = {
  id: string
  ticket_number: string
  department: 'AGENT' | 'BRIDGER'
  status: string
  verified_at?: string | null
  price_usd?: number | string | null
  price_flame_coin: number | string
  amount_ngn: number | string
  payer_name?: string | null
  payer_email?: string | null
  payer_phone?: string | null
  payment_reference?: string | null
  reconciliation_original_reference?: string | null
  reconciliation_credit_ngn?: number | string | null
  entry_loan_status?: string | null
  entry_loan_principal?: number | string | null
  payment_submitted_at?: string | null
  departmental_code?: string | null
  verified_by_name?: string | null
  created_at: string
}

export function DepartmentEntryTicketsPanel() {
  const [reference,setReference] = useState('')
  const [tickets, setTickets] = useState<EntryTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [privateLink,setPrivateLink] = useState<{ticketId:string;url:string}|null>(null)
  const [workingId, setWorkingId] = useState<string | null>(null)

  const authHeaders = (): Record<string,string> => {
    const token = localStorage.getItem('ssb_auth_token')
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  const load = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetch('/api/admin/department-entry/tickets?reference=' + encodeURIComponent(reference.trim()), { headers: authHeaders(), cache:'no-store' })
      const data = await res.json()
      if (res.ok && data.success) setTickets(data.tickets || [])
    } catch (error) {
      console.error('Failed to load Department Entry Tickets:', error)
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    const review = (event:Event) => {
      const value=(event as CustomEvent<unknown>).detail
      if(typeof value==='string' && value.length<=255) {
        setReference(value)
        document.getElementById('department-entry-payments')?.scrollIntoView({block:'start'})
      }
    }
    window.addEventListener('weave-entry-ticket-review',review)
    return ()=>window.removeEventListener('weave-entry-ticket-review',review)
  },[])

  useEffect(() => {
    load()
    const stop = visiblePoll(() => load(true), 8000, false)
    return stop
  }, [reference])

  const verify = async (ticketId: string, action: 'approve' | 'reject' | 'check_payment' | 'authorize_reconciliation' | 'reissue_reconciliation', totalNgn?:number, originalPaidNgn?:number) => {
    setWorkingId(ticketId)
    try {
      const res = await fetch('/api/admin/department-entry/tickets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ ticketId, action, totalNgn, originalPaidNgn }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Unable to verify ticket')
      if (data.path) setPrivateLink({ticketId,url:window.location.origin+data.path})
      toast.success(data.message)
      await load(true)
    } catch (error: any) {
      toast.error(error?.message || 'Unable to verify ticket')
    } finally {
      setWorkingId(null)
    }
  }

  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value)
    toast.success('Copied')
  }

  // A Paystack checkout is still an active review even before it becomes a paid receipt.
  const needsPaymentReview = (t: EntryTicket) => ['PAYMENT_PENDING', 'VERIFYING'].includes(t.status) || (t.status==='EXPIRED' && Boolean(t.payment_reference) && !t.verified_at)
  const pending = tickets.filter(needsPaymentReview)
  const others = tickets.filter(t => !needsPaymentReview(t))

  const renderTicket = (ticket: EntryTicket) => (
    <div id={'entry-ticket-'+ticket.id} key={ticket.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-1 text-[9px] font-black uppercase tracking-wider ${
              ticket.department === 'AGENT'
                ? 'bg-blue-500/10 text-blue-300'
                : 'bg-green-500/10 text-green-300'
            }`}>
              {ticket.department}
            </span>
            <code className="text-xs font-bold text-white">{ticket.ticket_number}</code>
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">{ticket.status.replaceAll('_', ' ')}</span>
          </div>

          <p className="mt-3 text-sm font-bold text-white">
            {ticket.price_usd != null ? '$'+Number(ticket.price_usd).toFixed(2)+' USD' : Number(ticket.price_flame_coin).toLocaleString()+' TRX'} · ₦{Number(ticket.amount_ngn).toLocaleString()}
          </p>

          <div className="mt-2 space-y-1 text-xs text-slate-400">
            {ticket.entry_loan_status && (
              <p className="font-semibold text-sky-200">
                Entry loan: {ticket.entry_loan_status} · <UsdValue trx={Number(ticket.entry_loan_principal || ticket.price_flame_coin)} /> · {ticket.verified_at ? 'Payment evidence recorded separately' : 'No verified paid receipt'}
              </p>
            )}
            <p>{ticket.payer_name || (ticket.entry_loan_status ? 'Loan application is recorded in Administrations support review.' : 'Visitor has not submitted payment details yet.')}</p>
            {(ticket.payer_phone || ticket.payer_email) && <p>{ticket.payer_phone || ticket.payer_email}</p>}
            {ticket.reconciliation_original_reference && <>
              <p>Original verified reference: <span className="break-all font-mono">{ticket.reconciliation_original_reference}</span></p>
              <p>Verified credit: ₦{Number(ticket.reconciliation_credit_ngn).toFixed(2)} · Balance: ₦{(Number(ticket.amount_ngn)-Number(ticket.reconciliation_credit_ngn)).toFixed(2)}</p>
            </>}
            {ticket.payment_reference && (
              <div className="flex items-center gap-2">
                <span>Payment ref: <span className="font-mono text-slate-200">{ticket.payment_reference}</span></span>
                <button onClick={() => copy(ticket.payment_reference!)} className="text-slate-500 hover:text-white">
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            )}
            {ticket.departmental_code && (
              <div className="flex items-center gap-2">
                <span>Code: <span className="font-mono font-bold text-green-300">{ticket.departmental_code}</span></span>
                <button onClick={() => copy(ticket.departmental_code!)} className="text-slate-500 hover:text-white">
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {!ticket.reconciliation_original_reference && !ticket.entry_loan_status && !ticket.departmental_code && ticket.payment_reference &&
          ['PAYMENT_PENDING','VERIFYING','EXPIRED'].includes(ticket.status) && (
          <Button size="sm" variant="outline" disabled={workingId === ticket.id} onClick={()=>{
            const parseNgn=(value:string)=>Number(value.trim().replace(/^₦\s*/, '').replaceAll(',', ''))
            const receipt=window.prompt('Actual original Paystack payment in naira (from the successful receipt, not the ticket quote).')
            if (receipt===null) return
            const originalPaid=parseNgn(receipt)
            if (!Number.isFinite(originalPaid)||originalPaid<1||Math.abs(originalPaid*100-Math.round(originalPaid*100))>0.00001) {toast.error('Enter the actual original payment to two decimal places.');return}
            const value=window.prompt('Agreed FULL ticket value in naira (including the original payment).')
            if (value===null) return
            const total=parseNgn(value)
            if (!Number.isFinite(total)||Math.round(total*100)-Math.round(originalPaid*100)<100||Math.abs(total*100-Math.round(total*100))>0.00001) {toast.error('Enter a total above the actual original payment by at least ₦1.');return}
            const balance=(Math.round(total*100)-Math.round(originalPaid*100))/100
            if (window.confirm('Verify receipt of ₦'+originalPaid.toFixed(2)+' against Paystack and authorize remaining payment of ₦'+balance.toFixed(2)+'?')) void verify(ticket.id,'authorize_reconciliation',total,originalPaid)
          }}>Authorize remaining payment</Button>
        )}
        {ticket.reconciliation_original_reference && ['PRESENTED','VERIFYING','PAYMENT_PENDING','CODE_ISSUED'].includes(ticket.status) && (
          <Button size="sm" variant="outline" disabled={workingId===ticket.id} onClick={()=>{if(window.confirm('Generate a new private link and invalidate the previous one?')) void verify(ticket.id,'reissue_reconciliation')}}>Renew private link</Button>
        )}
        {privateLink?.ticketId===ticket.id && <div className="max-w-sm space-y-2">
          <p className="text-xs text-amber-200">Private applicant link. Send only to the verified payer email.</p>
          <input readOnly value={privateLink.url} className="w-full rounded border border-slate-700 bg-slate-950 p-2 text-xs" />
          <Button size="sm" onClick={()=>copy(privateLink.url)}>Copy reconciliation link</Button>
        </div>}
        {['VERIFYING','EXPIRED'].includes(ticket.status) && !ticket.verified_at && ticket.payment_reference && (
          <Button size="sm" onClick={() => verify(ticket.id, 'check_payment')} disabled={workingId === ticket.id}>
            Check Paystack payment
          </Button>
        )}
        {(ticket.status === 'PAYMENT_PENDING' || (ticket.status === 'VERIFYING' && ticket.verified_at)) && (
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              onClick={() => verify(ticket.id, 'approve')}
              disabled={workingId === ticket.id}
              className="bg-green-600 text-xs font-black uppercase hover:bg-green-500"
            >
              {workingId === ticket.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <><CheckCircle2 className="mr-1 h-4 w-4" /> Verify</>}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => verify(ticket.id, 'reject')}
              disabled={workingId === ticket.id}
              className="border-red-500/30 text-xs font-black uppercase text-red-300 hover:bg-red-500/10"
            >
              <XCircle className="mr-1 h-4 w-4" /> Reject
            </Button>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <section id="department-entry-payments" className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.03] p-5 text-white">
      <label className="block text-sm text-slate-300">
        Find a ticket by number or payment reference
        <input className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2"
          maxLength={255} value={reference} onChange={event=>setReference(event.target.value)}/>
      </label>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Ticket className="h-5 w-5 text-amber-300" />
            <h2 className="text-sm font-black uppercase tracking-widest">Department Entry Tickets</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            New Agent tickets cost $5 and new Bridger tickets cost $10. Existing ticket amounts stay unchanged unless Administrations verifies the original receipt and explicitly authorizes reconciliation. Verify the recorded payment before releasing a one-use departmental code.
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => load()} disabled={loading} className="text-slate-400">
          <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Sync
        </Button>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center gap-2">
          <Clock className="h-4 w-4 text-purple-300" />
          <p className="text-[10px] font-black uppercase tracking-widest text-purple-300">
            Awaiting Verification · {pending.length}
          </p>
        </div>
        <div className="space-y-2">
          {loading ? (
            <div className="py-8 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-500" /></div>
          ) : pending.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-center text-xs text-slate-600">No ticket payment checks awaiting review.</p>
          ) : pending.map(renderTicket)}
        </div>
      </div>

      {others.length > 0 && (
        <details className="mt-5">
          <summary className="cursor-pointer text-[10px] font-black uppercase tracking-widest text-slate-500">
            Ticket History · {others.length}
          </summary>
          <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
            {others.map(renderTicket)}
          </div>
        </details>
      )}
    </section>
  )
}
