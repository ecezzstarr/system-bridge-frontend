export const PHONE_SETUP_ROUTE='/admin/phone-setup'
export const PHONE_SETUP_TITLE='Phone Setup Workshop'
export const PHONE_PREVIEW_HEALTH='http://127.0.0.1:3100/api/health'

const imagePattern=/^(?:[a-z0-9]+(?:[.-][a-z0-9]+)+)(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)+@sha256:[a-f0-9]{64}$/
const shaPattern=/^[a-f0-9]{40}$/
export function phoneStagingRelease(image:unknown,releaseSha:unknown){
 if(typeof image!=='string'||image.length>270||image!==image.trim()||!imagePattern.test(image)||
    typeof releaseSha!=='string'||releaseSha.length!==40||!shaPattern.test(releaseSha))return null
 return {image,releaseSha}
}
export type PhoneStagingRelease=NonNullable<ReturnType<typeof phoneStagingRelease>>

export function phoneStageCommands(release:PhoneStagingRelease|null){
 // Recheck data crossing the API boundary before interpolating it into a shell line.
 const pin=phoneStagingRelease(release?.image,release?.releaseSha)
 if(!pin)return null
 const alias='weave-stage-'+pin.image.slice(-20)+'-'+pin.releaseSha.slice(0,10)
 const arm='test "$(uname -m)" = aarch64 || { echo "This Weave rehearsal requires an ARM64 phone."; exit 1; }; '
 const start='proot-distro login --isolated --work-dir /app '+alias+
   ' -- /usr/bin/env -i HOME=/root NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=127.0.0.1 PORT=3100 WEAVE_RELEASE_SHA='+
   pin.releaseSha+' /usr/local/bin/node /app/server.js'
 return {install:'( '+arm+'pkg install -y proot-distro && proot-distro install '+pin.image+' --name '+alias+' && '+start+' )',
         start:'( '+arm+start+' )'}
}

export type PhoneFlameStep='check'|'prepare'|'verify'|'stop'|'training'
export function phoneFlameStep(input:string):PhoneFlameStep|null{
 const q=input.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/^(?:flame[, ]+)?(?:please )?/,'')
 if(/^(?:check (?:this|my|the) phone|check android|is (?:this|my|the) phone ready)$/.test(q))return 'check'
 if(/^(?:(?:help me |can you )?set up (?:this|my|the) (?:android )?phone(?: for (?:staging|weave))?|(?:show|copy) (?:the |my )?(?:phone |staging )?install step|start (?:the )?(?:phone )?setup|open (?:the )?phone setup(?: workshop)?)$/.test(q))return 'prepare'
 if(/^(?:check (?:the |my )?(?:local |phone )?preview|verify (?:the |my )?(?:phone|preview|staging)|how do i verify (?:the )?preview)$/.test(q))return 'verify'
 if(/^(?:stop (?:the |my )?(?:phone |local )?preview|how do i stop(?: it| the preview)?)$/.test(q))return 'stop'
 if(/^(?:pair (?:this|my|the) phone(?: for training)?|train flame (?:on|with) (?:this|my|the) phone|private training)$/.test(q))return 'training'
 return null
}
