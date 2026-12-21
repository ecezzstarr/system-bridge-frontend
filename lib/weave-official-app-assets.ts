import { createHash } from 'node:crypto'
import { weaveOfficialAppEntry, weaveOfficialAppRoot, type WeaveOfficialApp } from './weave-official-apps'

const css = `
:root{font:16px system-ui,sans-serif;color:#14243a;background:#f6efe0;color-scheme:light}
*{box-sizing:border-box}body{margin:0;padding:clamp(16px,5vw,48px)}main{max-width:760px;margin:auto}
header,section{background:#fffcf5;border:1px solid #c6aa76;border-radius:22px;padding:clamp(16px,5vw,35px);margin-bottom:16px}
header{background:#10203a;color:#fff8e6}header a{color:#ffdb91}h1{font:700 clamp(38px,8vw,68px)/1.05 Georgia,serif;margin:12px 0}
h2,p{margin:10px 0}p{line-height:1.5}.brand{font-size:.8em;font-weight:800;letter-spacing:.12em;color:#ffdb91}
label{display:block;font-weight:650;margin:12px 0 4px}input:not([type=checkbox]),textarea,button{font:inherit;border:1px solid #917a50;border-radius:9px;padding:10px;min-height:44px}
input:not([type=checkbox]),textarea{width:100%;background:#fffefa;color:#14243a}button{background:#14243a;color:#fff8e6;cursor:pointer;margin:8px 8px 0 0}
button.secondary{background:#fffaf0;color:#14243a}header button.secondary{background:#ffdb91;color:#14243a}button:hover{filter:brightness(1.12)}
:focus-visible{outline:3px solid #0b70af;outline-offset:3px}li{margin:12px 0;border-top:1px solid #d7c8a7;padding-top:12px;overflow-wrap:anywhere}
li p{white-space:pre-wrap}li label{display:flex;gap:10px;align-items:center;min-height:44px}input[type=checkbox]{width:22px;height:22px;flex:none}
a,button{touch-action:manipulation}a{color:#173a6b}.muted{font-size:.9em;color:#534631}.local-warning{color:#783b17}header .muted{color:#ffe6b4}
`.trim()

const script = `
(() => {
  'use strict'
  const app = document.body.dataset.app
  const checklist = document.body.dataset.mode === 'checklist'
  const recordsKey = 'weave-official:' + app + ':v1'
  const el = id => document.getElementById(id)
  const status = el('status')
  let records = []
  let storageReady = true
  let editing = null
  const localDate = () => {
    const d = new Date()
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
  }
  const storageError = () => {
    storageReady = false
    status.textContent = 'Device storage is unavailable. Changes are only kept while this page is open. Export a backup.'
  }
  try {
    const raw = localStorage.getItem(recordsKey)
    const parsed = JSON.parse(raw || '[]')
    if (!Array.isArray(parsed)) throw new Error('Stored format')
    records = parsed.filter(row => row && typeof row.id === 'string' && typeof row.title === 'string' && typeof row.body === 'string' && typeof row.date === 'string' && typeof row.done === 'boolean').slice(0, 500)
  } catch { storageError() }
  const persist = message => {
    if (storageReady) {
      try {
        localStorage.setItem(recordsKey, JSON.stringify(records))
        status.textContent = message
      } catch { storageError() }
    } else { storageError() }
    render()
  }
  const control = (text, action) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'secondary'
    button.textContent = text
    button.addEventListener('click', action)
    return button
  }
  const resetEditor = () => {
    editing = null
    el('entry').reset()
    if (checklist) el('date').value = localDate()
    el('save').textContent = checklist ? 'Add task' : 'Save note'
    el('cancel').hidden = true
  }
  const startEdit = row => {
    editing = row.id
    el('title').value = row.title
    if (checklist) el('date').value = row.date
    else el('body').value = row.body
    el('save').textContent = 'Save changes'
    el('cancel').hidden = false
    el('title').focus()
  }
  function render() {
    const query = el('filter').value.trim().toLowerCase()
    const matched = records.filter(row => (row.title + ' ' + row.body + ' ' + row.date).toLowerCase().includes(query))
    if (checklist) matched.sort((a,b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date))
    el('record-list').replaceChildren()
    el('result-count').textContent = matched.length
      ? (checklist ? matched.filter(row => row.done).length + ' of ' + matched.length + ' complete' : matched.length + (matched.length === 1 ? ' note' : ' notes'))
      : (query ? 'No matches.' : (checklist ? 'No tasks yet.' : 'No notes yet.'))
    for (const row of matched) {
      const li = document.createElement('li')
      if (checklist) {
        const label = document.createElement('label')
        const checkbox = document.createElement('input')
        checkbox.type = 'checkbox'
        checkbox.checked = row.done
        checkbox.addEventListener('change', () => {
          row.done = checkbox.checked
          persist(row.done ? 'Task marked complete.' : 'Task reopened.')
          document.getElementById('task-' + row.id)?.focus()
        })
        checkbox.id = 'task-' + row.id
        label.append(checkbox, document.createTextNode(row.title))
        const date = document.createElement('small')
        date.textContent = 'Due ' + row.date
        li.append(label,date,document.createElement('br'))
      } else {
        const title = document.createElement('strong')
        title.textContent = row.title
        const body = document.createElement('p')
        body.textContent = row.body
        li.append(title,body)
      }
      li.append(control('Edit', () => startEdit(row)), control('Delete', () => {
        if (!window.confirm(checklist ? 'Delete this task?' : 'Delete this note?')) return
        records = records.filter(other => row.id !== other.id)
        if (editing === row.id) resetEditor()
        persist('Deleted from this copy.')
      }))
      el('record-list').append(li)
    }
  }
  el('entry').addEventListener('submit', event => {
    event.preventDefault()
    const title = el('title').value.trim()
    if (!title) { status.textContent = 'Enter a title first.'; return }
    const body = checklist ? '' : el('body').value.trim()
    const date = checklist ? el('date').value : localDate()
    if (checklist && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)) { status.textContent = 'Choose a valid date.'; return }
    const existing = records.find(row => row.id === editing)
    if (!existing && records.length >= 500) { status.textContent = 'This copy holds 500 entries. Export and remove an old entry first.'; return }
    if (existing) Object.assign(existing, { title, body, date })
    else records.unshift({ id: globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2), title, body, date, done: false })
    resetEditor()
    persist(checklist ? 'Task saved.' : 'Note saved.')
  })
  el('cancel').addEventListener('click', resetEditor)
  el('filter').addEventListener('input', render)
  el('export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app, exported: localDate(), records }, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = app + '-backup.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    status.textContent = 'Backup download requested. Keep it private if it contains personal information.'
  })
  window.addEventListener('storage', event => {
    if (event.key === recordsKey || event.key === null) {
      status.textContent = 'Storage changed in another tab. Reload before editing.'
      el('save').disabled = true
      el('record-list').inert = true
    }
  })
  const install = el('install')
  const hosted = location.protocol === 'https:' || (location.protocol === 'http:' && ['localhost','127.0.0.1'].includes(location.hostname))
  if (hosted) {
    install.hidden = false
    if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) install.hidden = true
    let promptEvent
    window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); promptEvent = event })
    window.addEventListener('appinstalled', () => { install.hidden = true; promptEvent = null })
    install.addEventListener('click', async () => {
      const event = promptEvent
      promptEvent = null
      if (event) {
        try { await event.prompt(); await event.userChoice; return } catch {}
      }
      el('install-status').textContent = 'Use your browser menu to install or add to Home Screen. On iPhone, open in Safari and use Share.'
    })
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache:'none' }).catch(() => {
        el('install-status').textContent = 'Could not prepare offline access. Reopen online and try again.'
      })
    }
  }
  resetEditor()
  render()
})()
`.trim()

export function renderOfficialWeaveApp(app: WeaveOfficialApp, hosted = true) {
  const checklist = app.mode === 'checklist'
  const title = checklist ? 'Task' : 'Note title'
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#10203a">${hosted ? '<meta http-equiv="Content-Security-Policy" content="' + officialWeaveAppCsp().replace("; frame-ancestors \'none\'", "") + '">' : ''}<title>${app.name}</title>
${hosted ? '<link rel="manifest" href="' + weaveOfficialAppRoot(app) + 'manifest.webmanifest">' : ''}<style>${css}</style></head>
<body data-app="${app.slug}" data-mode="${app.mode}"><main>
<header><p class="brand">WEAVE OF PRESENCE LTD · OFFICIAL APP</p><h1>${app.name}</h1><p>${app.summary}</p>
<button type="button" class="secondary" id="install" hidden>Install ${app.shortName}</button>
<a href="https://weavingsystem.online/system-store/${app.slug}">Back to the official listing</a><p class="muted" id="install-status" aria-live="polite"></p></header>
<section aria-label="Add or edit"><form id="entry"><label for="title">${title}</label><input id="title" required maxlength="120">
${checklist ? '<label for="date">Due date</label><input id="date" type="date" required>' : '<label for="body">Notes</label><textarea id="body" rows="5" maxlength="4000"></textarea>'}
<button id="save" type="submit">${checklist ? 'Add task' : 'Save note'}</button><button type="button" id="cancel" class="secondary" hidden>Cancel edit</button></form>
<p class="local-warning" id="status" role="status"></p></section>
<section><h2>${checklist ? 'Tasks' : 'Notes'}</h2><label for="filter">Search ${checklist ? 'tasks' : 'notes'}</label><input id="filter" type="search" maxlength="120">
<p class="muted" id="result-count" aria-live="polite"></p><ul id="record-list"></ul>
<button type="button" class="secondary" id="export">Export JSON backup</button>
<p class="muted">Entries stay in this browser profile. They are not synced or sent to Weave. Export before clearing browser data or changing devices. This version exports your data but does not re-import it.</p></section>
<noscript>Enable JavaScript to use this app.</noscript></main><script>${script}</script></body></html>`
}

export function officialWeaveAppCsp() {
  const hash = (source: string) => createHash('sha256').update(source).digest('base64')
  return `default-src 'none'; script-src 'sha256-${hash(script)}'; style-src 'sha256-${hash(css)}'; worker-src 'self'; manifest-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
}

export function officialWeaveAppManifest(app: WeaveOfficialApp) {
  return {
    id: weaveOfficialAppRoot(app),
    scope: weaveOfficialAppRoot(app),
    start_url: weaveOfficialAppEntry(app),
    name: app.name,
    short_name: app.shortName,
    description: app.summary,
    display: 'standalone',
    background_color: '#f6efe0',
    theme_color: '#10203a',
    icons: [192, 512].map(size => ({
      src: '/weave-app-icons/' + size + '.png?v=4',
      sizes: size + 'x' + size,
      type: 'image/png',
      purpose: 'any',
    })),
  }
}

export function officialWeaveAppWorker(app: WeaveOfficialApp) {
  // Never cache main WEAVE pages, authentication traffic, or another app.
  return `
const PREFIX = ${JSON.stringify('weave-official-app:' + app.slug + ':')};
const CACHE = PREFIX + ${app.release};
const ENTRY = ${JSON.stringify(weaveOfficialAppEntry(app))};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(ENTRY, { cache:'reload', credentials:'omit' }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' || url.origin !== self.location.origin || url.pathname !== ENTRY || url.search) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) return response;
    if (response.status >= 500) return caches.open(CACHE).then(cache => cache.match(ENTRY)).then(page => page || response);
    return response;
  }).catch(async () => (await (await caches.open(CACHE)).match(ENTRY)) || Response.error()));
});
`.trim()
}
