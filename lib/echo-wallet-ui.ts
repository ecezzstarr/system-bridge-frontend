'use client'
import {createContext} from 'react'

// Embed the existing protected form without embedding another app or model.
export const EchoWalletMode=createContext<'withdraw'|null>(null)
