'use client'

import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { compareLine, LINE_RATES, projectLine, TRIAL_SECONDS, type LineSettings } from '@/lib/file-folder-line-trial'

export function useLineTrial(visible: boolean, settings: LineSettings, configure: (next: LineSettings) => void) {
  const [time, seek] = useState(24)
  const [running, play] = useState(false)
  const frame = useMemo(() => projectLine(settings, time), [settings, time])
  const comparison = useMemo(() => compareLine(settings), [settings])
  const ended = time >= TRIAL_SECONDS
  useEffect(() => {
    if (!running) return
    if (!visible || ended || document.hidden) {
      play(false)
      return
    }
    let last = performance.now()
    let request: number
    const tick = (now: number) => {
      if (now - last >= 1000 / 24) {
        const delta = (now - last) / 1000
        seek(t => Math.min(TRIAL_SECONDS, t + delta))
        last = now
      }
      request = requestAnimationFrame(tick)
    }
    const pause = () => { if (document.hidden) play(false) }
    document.addEventListener('visibilitychange', pause)
    request = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(request)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [visible, running, ended])
  return {
    settings, frame, comparison, running,
    change: (next: LineSettings) => { play(false); configure(next) },
    scrub: (seconds: number) => { play(false); seek(seconds) },
    toggle: () => { if (ended) seek(0); play(!running) },
  }
}

export function LineControls({ trial, draft }: { trial: ReturnType<typeof useLineTrial>; draft: boolean }) {
  const { frame, settings, running, comparison, toggle, change, scrub } = trial
  const { current, proposed, limiting, balanced } = comparison
  return <div className="space-y-3 px-4 pt-3 text-sm tabular-nums">
    <div className="flex items-center gap-2">
      <button type="button" onClick={toggle} aria-label={running ? 'Pause trial' : 'Play trial'}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-teal-200 text-slate-900">
        {running ? <Pause size={17}/> : <Play size={17}/>}
      </button>
      <input aria-label="Trial time in seconds" type="range" min={0} max={TRIAL_SECONDS} step={.5}
        value={frame.time} onChange={event => scrub(event.currentTarget.valueAsNumber)}
        className="h-11 min-w-0 flex-1 accent-teal-200"/>
      <span className="text-xs">{Math.floor(frame.time)} / {TRIAL_SECONDS} s</span>
      <button type="button" aria-label="Rewind trial" className="grid size-11 place-items-center" onClick={() => scrub(0)}>
        <RotateCcw size={16}/>
      </button>
    </div>
    <dl className="grid grid-cols-3 gap-2 rounded-xl bg-black/20 py-2 text-center">
      {[['Produced', frame.produced], ['Queued', frame.waiting], ['Dispatched', frame.finished]].map(([label, count]) =>
        <div key={label}><dt className="text-xs text-slate-300">{label}</dt>
          <dd className={'text-xl font-semibold ' + (label === 'Queued' && count ? 'text-amber-200' : 'text-teal-100')}>{count}</dd>
        </div>)}
    </dl>
    <p className="text-xs text-slate-300">{frame.moving} in transit · {frame.packing} in press
      {frame.upstream > 0 && ' · ' + frame.upstream + ' queued off belt'}
    </p>
    <div className="grid grid-cols-2 gap-4">
      {(['production', 'packing'] as const).map(key => <label key={key} className="min-w-0">
        <span className="flex flex-wrap justify-between gap-x-1 text-xs">
          {key === 'packing' ? 'Packing' : 'Production'}<b>{settings[key]}/min</b>
        </span>
        <input type="range" min={0} max={LINE_RATES.length - 1} step={1} aria-label={key === 'packing' ? 'Packing rate' : 'Production rate'}
          aria-valuetext={settings[key] + ' units per minute'} value={LINE_RATES.indexOf(settings[key])}
          onChange={event => change({ ...settings, [key]: LINE_RATES[event.currentTarget.valueAsNumber] })}
          className="block h-11 w-full accent-teal-200"/>
      </label>)}
    </div>
    <div className="border-l-2 border-teal-200 pl-3" aria-live="polite">
      <p className="text-sm font-semibold">{limiting === 'packing' ? 'Packing limits output' : limiting === 'production' ? 'Production limits output' : 'Rates balanced'}</p>
      <p className="mt-1 text-slate-200">{current.finished} dispatched in the first minute. {limiting
        ? 'At ' + balanced[limiting] + '/min for both stages, the line would dispatch ' + proposed.finished + ' in the same time.'
        : 'Units still on the line need time to reach dispatch.'}</p>
      {limiting && <button className="min-h-11 text-start font-semibold text-teal-200" type="button"
        onClick={() => change(balanced)}>Try {limiting} at {balanced[limiting]}/min →</button>}
    </div>
    <p className="text-xs leading-relaxed text-slate-300">Preview only · No materials used. {draft ? 'Save plan keeps these rates.' : 'Use Revise as copy to save changed rates.'}</p>
    <details className="text-xs leading-relaxed text-slate-300">
      <summary className="min-h-11 cursor-pointer py-3 text-teal-100">How the trial works</summary>
      <p>Rate changes recalculate the minute from an empty line. Each carton travels 6 seconds to the press and 4 more from release to dispatch. Packing includes 1 second to clear the press. After six cartons queue on the belt, the rest wait upstream.</p>
      <p className="mt-2">In File Folder Flame chat, try “Simulate production {settings.production} and packing {settings.packing}”. This gives a separate estimate for those rates. Normal Flame usage applies in chat.</p>
    </details>
  </div>
}
