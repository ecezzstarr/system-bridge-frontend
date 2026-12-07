/** Only created after the authoritative workshop write and usage commit. */
export type EchoWorkReceipt={
  id:string
  sourceId:string
  department:string
  summary:string
  units:number
  nextStep:string
  href:string
  linkLabel:string
  completedAt:string
}

export type EchoWorkReview={
  id:string
  title:string
  summary:string
  units:number
  expiresAt:string
}
