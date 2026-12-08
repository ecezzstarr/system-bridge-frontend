export const ECHO_REGIONAL_TEAM_PATH='/admin/regional-operations#team-setup'
export function echoRegionalTeamIntent(message:string):boolean{
 const text=message.trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
 return /^(?:(?:echo[,:]?|please) )*(?:help (?:me|us) )?(?:create|set up|setup|start|form|build|open|show|review|organize) (?:a |the |our |my )?regional (?:management |manager )?team(?: setup| for .{1,100}| in .{1,100})?$/i.test(text)||
  /^(?:regional team setup|regional team starter)$/i.test(text)
}
export const ECHO_REGIONAL_TEAM_GUIDE='Choose an appointed Regional Manager and an employed Lead Distribution Manager. They can start assigning and recording work as soon as the pair is confirmed; an assistant is not required. An assistant can join later after Administrations verifies eligibility and the lead appoints them. Nothing has been assigned yet.'
