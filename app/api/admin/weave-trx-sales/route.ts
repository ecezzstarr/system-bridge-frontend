import {NextResponse} from 'next/server'
const retired=()=>NextResponse.json({
  error:'The obsolete external sale endpoint is retired. Forensics manages TRX wallet purchase reviews and credits.',
  adminPath:'/admin/weave-flame-coin-sales'
},{status:410})
export async function GET(){return retired()}
export async function POST(){return retired()}
