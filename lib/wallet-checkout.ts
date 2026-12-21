/** Both wallet surfaces must distinguish definite refusal from an interrupted
 * handoff. A checkout link alone never establishes payment or wallet credit. */
export const checkoutUnconfirmed = 'Checkout status is unknown. Check your deposits before trying again. If you paid, do not pay again.'

export function checkoutResult(status:number, data:Record<string,unknown>|null, kobo:number) {
  if (status===401) return {state:'blocked',message:'Sign in again to continue.'} as const
  if (status===403 || status===423) return {state:'blocked',message:'Paystack is unavailable for this position.'} as const
  if (status===400 || (status===503 && data?.checkoutState==='not_created')) {
    return {state:'blocked',message: typeof data?.error==='string' ? data.error : 'Checkout was not created. Check your amount and try again.'} as const
  }
  if (status===200 && data?.success===true && typeof data.paymentLink==='string' &&
    typeof data.reference==='string' && /^[a-zA-Z0-9.=-]{1,100}$/.test(data.reference) &&
    typeof data.amountNgn==='number' && Math.round(data.amountNgn*100)===kobo) {
    try {
      const url=new URL(data.paymentLink)
      if (url.protocol==='https:' && url.hostname==='checkout.paystack.com' && !url.port &&
        !url.username && !url.password && url.pathname!=='/') {
        return {state:'ready',url:url.href,reference:data.reference} as const
      }
    } catch { /* Missing or malformed handoff. Keep the payment unconfirmed. */ }
  }
  return {state:'unknown',message:checkoutUnconfirmed} as const
}
