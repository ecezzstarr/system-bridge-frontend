/** Browser-only, non-sensitive pending purchase evidence. Never store auth tokens. */
export type EquipmentPurchaseRequest={action:'purchase_item';item_key:string;quantity:number;quoted_price:string;request_id:string}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const decimal=/^(?:0|[1-9]\d{0,14})(?:\.\d{1,8})?$/
export function equipmentPurchaseQuote(value:unknown){
 if(typeof value!=='number'&&typeof value!=='string')return null
 const price=String(value)
 return decimal.test(price)?price:null
}
export function validPendingPurchase(value:unknown):value is EquipmentPurchaseRequest{
 if(!value||typeof value!=='object')return false
 const p=value as EquipmentPurchaseRequest
 return p.action==='purchase_item'&&typeof p.item_key==='string'&&p.item_key.length>0&&p.item_key.length<=80&&Number.isInteger(p.quantity)&&p.quantity>=1&&p.quantity<=25&&equipmentPurchaseQuote(p.quoted_price)!==null&&typeof p.request_id==='string'&&uuid.test(p.request_id)
}
export function pendingEquipmentPurchaseKey(fileNumber:string,apiPath:string){
 return 'weave:equipment-pending:v1:'+encodeURIComponent(apiPath)+':'+encodeURIComponent(fileNumber)
}
export function readPendingEquipmentPurchase(storage:Pick<Storage,'getItem'>,key:string){
 const raw=storage.getItem(key)
 if(raw===null)return null
 const value=JSON.parse(raw)
 if(!validPendingPurchase(value))throw new Error('Saved purchase reference requires review. Do not buy again until reconciled.')
 return value
}
export function exactCommittedPurchase(value:unknown,request:EquipmentPurchaseRequest){
 if(!value||typeof value!=='object')return false
 const p=value as Record<string,unknown>
 return p.state==='committed'&&p.requestId===request.request_id&&typeof p.orderId==='string'&&p.orderId.length>0&&typeof p.receiptNumber==='string'&&p.receiptNumber.length>0
}

export function equipmentPurchaseTotal(price:string,quantity:number){
 if(!decimal.test(price)||!Number.isInteger(quantity)||quantity<1||quantity>25)return null
 const [whole,fraction='']=price.split('.')
 const scaled=BigInt(whole)*BigInt(100000000)+BigInt(fraction.padEnd(8,'0'))
 const total=scaled*BigInt(quantity)
 const digits=(total%BigInt(100000000)).toString().padStart(8,'0').replace(/0+$/,'')
 return (total/BigInt(100000000)).toString()+(digits?'.'+digits:'')
}
