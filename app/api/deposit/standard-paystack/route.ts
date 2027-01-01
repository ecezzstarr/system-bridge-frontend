import {NextRequest,NextResponse} from 'next/server'
import {getAuthUser} from '@/lib/auth-api'
import {standardPaystackWalletAvailability} from '@/lib/standard-paystack-wallet-eligibility'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'}
export async function GET(request:NextRequest){
 const user=await getAuthUser(request)
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401,headers})
 if(user.role!=='client')return NextResponse.json({error:'Client access required'},{status:403,headers})
 try{return NextResponse.json({success:true,...await standardPaystackWalletAvailability(user.id)},{headers})}
 catch{return NextResponse.json({error:'Unable to confirm Standard deposit availability'},{status:503,headers})}
}
