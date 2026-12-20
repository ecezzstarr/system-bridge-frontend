import {NextResponse} from 'next/server'
const retired=()=>NextResponse.json({
  error:'Use the current TRX wallet funding or purchase enquiry route. The obsolete external sale endpoint is retired.',
  url:'/system-switch/bridge-radiance/flame-coin'
},{status:410})
export async function GET(){return retired()}
export async function POST(){return retired()}
