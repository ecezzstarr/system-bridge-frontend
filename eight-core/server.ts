#!/usr/bin/env node
/** Retired compatibility health service. All operational movement belongs in authenticated Weave. */
import express from 'express'
const app=express()
app.get('/health',(_req,res)=>res.json({status:'online',service:'eight-core',mode:'retired',timestamp:new Date().toISOString()}))
app.use((_req,res)=>res.status(410).json({error:'Legacy Eight Core retired. Use authenticated Weave workshops.'}))
const PORT=process.env.PORT||8080
app.listen(PORT,()=>console.log('Retired Eight health service on '+PORT))
