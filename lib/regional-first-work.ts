export const REGIONAL_WORKSPACE_PATH='/weave/lifestyles/regional-manager/workspace'
export const regionalAssignmentAnchor=(id:string)=>'regional-assignment-'+id
export const regionalAssignmentUrl=(id:string)=>REGIONAL_WORKSPACE_PATH+'?assignment='+encodeURIComponent(id)

type TeamMember={user_id:string;name:string;position:string;level:'direct'|'assistant'}
type RecordedTask={assigned_user_id:string}

// This suggests a starter for a direct lead with no recent visible assignments.
export function regionalLeadFirstWork(team:TeamMember[],tasks:RecordedTask[]){
 const assigned=new Set(tasks.map(task=>task.assigned_user_id))
 const member=team.find(person=>person.level==='direct'&&person.position==='Distribution Manager'&&!assigned.has(person.user_id))
 return member?{
  member,
  title:'Confirm the region’s next distribution priority',
  instructions:'Review the work and records available to you and any priority agreed with your Regional Manager. Recommend one priority you can carry out with the people available today. Report what you checked, the next action, and anything blocking it. If the region has no current assignments, say so and propose one starting point. Do not make spending or delivery commitments while preparing this report.',
 }:null
}
