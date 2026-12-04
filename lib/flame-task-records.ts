import { sql } from '@/lib/db'
import type { FlameTaskCommand } from '@/lib/flame-task-command'

let schema: Promise<unknown> | undefined
function ensureTasks() {
  if (!schema) schema = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS weave_personal_flame_tasks (
      user_id uuid NOT NULL, number text NOT NULL DEFAULT left(replace(gen_random_uuid()::text,'-',''),12),
      title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 180),
      state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','completed','cancelled')),
      created_at timestamptz NOT NULL DEFAULT NOW(), updated_at timestamptz NOT NULL DEFAULT NOW(),
      PRIMARY KEY(user_id,number)
    )`
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS weave_personal_flame_task_open_title
      ON weave_personal_flame_tasks(user_id,title) WHERE state='open'`
    await sql`CREATE INDEX IF NOT EXISTS weave_personal_flame_task_feed
      ON weave_personal_flame_tasks(user_id,state,updated_at DESC,number)`
  })().catch(error => { schema = undefined; throw error })
  return schema
}

export async function handleFlameTask(userId: string, command: FlameTaskCommand): Promise<string> {
  if (command.kind === 'invalid') return command.help
  await ensureTasks()
  if (command.kind === 'track') {
    const [item] = await sql`INSERT INTO weave_personal_flame_tasks(user_id,title)
      VALUES(${userId}::uuid,${command.title})
      ON CONFLICT(user_id,title) WHERE state='open' DO UPDATE SET title=EXCLUDED.title
      RETURNING number,title`
    if (!item) throw Error('Task save did not return a record')
    return 'Tracking #' + item.number + ': ' + item.title + '\nThis is a private task record, not a scheduled or submitted action.'
  }
  if (command.kind === 'list') {
    if (command.recent) {
      const items = await sql`SELECT number,title,state FROM weave_personal_flame_tasks
        WHERE user_id=${userId}::uuid ORDER BY updated_at DESC,number LIMIT 20`
      if (!items.length) return 'No task activity has been recorded in your account.'
      return 'Recent task activity (up to 20):\n' + items.map(item => '#' + item.number + '  [' + item.state + ']  ' + item.title).join('\n')
    }
    const items = await sql`SELECT number,title FROM weave_personal_flame_tasks
      WHERE user_id=${userId}::uuid AND state='open' ORDER BY updated_at DESC,number LIMIT 21`
    if (!items.length) return 'You have no open tasks. Use Track: followed by what you want to remember.'
    return 'Your open tasks:\n' + items.slice(0,20).map(item => '#' + item.number + '  ' + item.title).join('\n')
      + (items.length > 20 ? '\nShowing the latest 20 open tasks.' : '')
      + '\n\nUse Complete task #ID or Cancel task #ID to close one.'
  }
  const state = command.kind === 'complete' ? 'completed' : 'cancelled'
  const [item] = await sql`UPDATE weave_personal_flame_tasks SET state=${state},updated_at=NOW()
    WHERE user_id=${userId}::uuid AND number=${command.number} AND state='open'
    RETURNING number,title`
  return item
    ? 'Marked #' + item.number + ' ' + state + ': ' + item.title + '. This updates your task record only.'
    : 'No open task with that ID was found in your account.'
}
