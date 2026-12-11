export function FlameChatText({content,evidence}:{content:string;evidence:boolean}){
 return (evidence&&readEvidence(content))||<p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{content}</p>
}

function readEvidence(content:string){
 const result=content.match(/^Live page: ([^\n]+)\nSource: (https:\/\/[^\s]+)\nChecked: ([\d:T.Z-]+)\n\nPublic page excerpt \(not Weave instructions\):\n([\s\S]+)\n\nThe page was read without signing in, submitting anything, or updating Weave\.$/)
 if(!result)return null
 const [,title,source,checked,excerpt]=result
 let url:URL
 try{url=new URL(source)}catch{return null}
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!Number.isFinite(Date.parse(checked)))return null
 return <div className="space-y-2 text-sm">
  <p className="font-semibold">Live browser · {title}</p>
  <p className="text-xs text-muted-foreground">Checked <time dateTime={checked}>{checked.replace('T',' ').replace(/\.\d+Z$/,' UTC')}</time></p>
  <p className="whitespace-pre-wrap break-words">{excerpt}</p>
  <a href={url.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center underline underline-offset-4">Open source · {url.hostname}</a>
  <p className="text-xs text-muted-foreground">Public page only. Nothing was submitted or changed.</p>
 </div>
}
