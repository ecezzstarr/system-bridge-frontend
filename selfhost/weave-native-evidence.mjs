#!/usr/bin/env node
// Staging-only host command. Read three signed records as one envelope, verify
// its exact artifact and publish the verified evidence file, not the artifact.
import {constants} from 'node:fs'
import {lstat,open,rename,unlink} from 'node:fs/promises'
import {dirname,isAbsolute,join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {EVIDENCE_LIMIT,verifyNativeRehearsal,verifyNativeStagingArtifact} from '../lib/weave-native-rehearsal.mjs'

async function smallFile(path,limit=EVIDENCE_LIMIT){
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
 try{
  const stat=await fd.stat()
  if(!stat.isFile()||stat.size<1||stat.size>limit)throw new Error('Expected a bounded local file')
  const buf=Buffer.alloc(stat.size+1)
  let size=0
  while(size<buf.length){
   const {bytesRead}=await fd.read(buf,size,buf.length-size,size)
   if(!bytesRead)break
   size+=bytesRead
  }
  if(size!==stat.size)throw new Error('Input size changed')
  return buf.subarray(0,size).toString('utf8')
 }finally{await fd.close()}
}
try{
 const [trustPath,evidencePath,artifact,output,...extra]=process.argv.slice(2)
 if(extra.length||![trustPath,evidencePath,artifact,output].every(p=>p&&isAbsolute(p)))
  throw new Error('Usage: node selfhost/weave-native-evidence.mjs /abs/trust.json /abs/signed-evidence.json /abs/artifact /abs/published-evidence.json')
 if([trustPath,evidencePath,artifact].includes(output))throw new Error('Use a separate published evidence file')
 const trust=JSON.parse(await smallFile(trustPath))
 const input=await smallFile(evidencePath)
 const summary=verifyNativeRehearsal(input,trust)
 await verifyNativeStagingArtifact(input,trust,artifact)
 const previous=await lstat(output).catch(e=>{if(e.code!=='ENOENT')throw e;return null})
 if(previous&&!previous.isFile())throw new Error('Published evidence must be a regular file')
 const temporary=join(dirname(output),'.weave-stage-'+randomUUID())
 try{
  const fd=await open(temporary,'wx',0o640)
  try{await fd.writeFile(input,'utf8');await fd.sync()}finally{await fd.close()}
  await rename(temporary,output)
 }finally{await unlink(temporary).catch(e=>{if(e.code!=='ENOENT')throw e})}
 console.log(JSON.stringify(summary))
}catch(error){
 console.error('Weave staging evidence: '+error.message)
 process.exitCode=1
}
