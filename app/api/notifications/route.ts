import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getAuthUser } from '@/lib/auth-api'

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthUser(request)
    if (!user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const unreadOnly = searchParams.get('unreadOnly') === 'true'
    const notificationId=searchParams.get('id')
    const page=Math.min(100,Math.max(0,Number.parseInt(searchParams.get('page')||'0',10)||0))
    const limit=user.role==='admin'?100:50
    const offset=page*limit
    if(notificationId){
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(notificationId))
        return NextResponse.json({success:false,error:'Invalid notification ID'},{status:400})
      const selected=await sql`
        SELECT id,type,title,content,from_user_id,from_user_name,link,is_read,created_at
        FROM notifications WHERE id=${notificationId}::uuid AND user_id=${user.id}::uuid LIMIT 1
      `
      return NextResponse.json({success:true,notification:selected[0]||null},
        {headers:{'Cache-Control':'private, no-store'}})
    }

    const [notifications,counts]=await Promise.all([
      unreadOnly
        ?sql`
          SELECT id,type,title,content,from_user_id,from_user_name,link,is_read,created_at
          FROM notifications WHERE user_id=${user.id}::uuid AND is_read=false
          ORDER BY created_at DESC,id DESC LIMIT ${limit} OFFSET ${offset}
        `
        :sql`
          SELECT id,type,title,content,from_user_id,from_user_name,link,is_read,created_at
          FROM notifications WHERE user_id=${user.id}::uuid
          ORDER BY created_at DESC,id DESC LIMIT ${limit} OFFSET ${offset}
        `,
      sql`
        SELECT COUNT(*)::int AS total,
          COUNT(*) FILTER(WHERE is_read=false)::int AS unread
        FROM notifications WHERE user_id=${user.id}::uuid
      `,
    ])
    const total=Number(counts[0]?.total||0)
    const unread=Number(counts[0]?.unread||0)
    return NextResponse.json({success:true,notifications,total,unread,page,
      hasMore:(page+1)*limit<(unreadOnly?unread:total)},
      {headers:{'Cache-Control':'private, no-store'}})
  } catch (error) {
    console.error('Notifications fetch error:', error)
    return NextResponse.json({ success: false, error: 'Failed to fetch notifications' }, { status: 500 })
  }
}

// The inbox is a read/acknowledge surface. Only registered server workflows
// may create notices; team and Client chat use their own authorized routes.
export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUser(request)
    if (!user) return NextResponse.json({success:false,error:'Unauthorized'},{status:401})
    return NextResponse.json({success:false,error:'Notifications are created by Weave workflows. Use the appropriate Weave conversation or work form.'},
      {status:405,headers:{Allow:'GET, PUT, PATCH','Cache-Control':'private, no-store'}})
  } catch {
    return NextResponse.json({success:false,error:'Unable to check notification access'},{status:500})
  }
}

export async function PUT(request: NextRequest) {
  return handleMarkRead(request)
}

export async function PATCH(request: NextRequest) {
  return handleMarkRead(request)
}

async function handleMarkRead(request: NextRequest) {
  try {
    const user = await getAuthUser(request)
    if (!user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { notificationIds, markAllRead, notificationId } = body

    if (markAllRead) {
      await sql`
        UPDATE notifications
        SET is_read = true
        WHERE user_id = ${user.id}::uuid
      `
    } else if (notificationIds?.length) {
      await sql`
        UPDATE notifications
        SET is_read = true
        WHERE user_id = ${user.id}::uuid
          AND id = ANY(${notificationIds}::uuid[])
      `
    } else if (notificationId) {
      await sql`
        UPDATE notifications
        SET is_read = true
        WHERE user_id = ${user.id}::uuid
          AND id = ${notificationId}::uuid
      `
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Notification update error:', error)
    return NextResponse.json({ success: false, error: 'Failed to update notifications' }, { status: 500 })
  }
}
