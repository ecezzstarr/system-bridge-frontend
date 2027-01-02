/** Retired compatibility exports. Arbitrary third-party local models are not
 * commissioned Weave intelligence, even when old deployment settings exist. */
export const localEightCodeModel=():null=>null
export async function draftWithLocalEight(
 _model:string,_system:string,_prompt:string,_request:typeof fetch=fetch
):Promise<{success:false;message:string}>{
 return {success:false,message:'Weave’s own broader source generation is not commissioned yet. No local third-party or external model was called.'}
}
