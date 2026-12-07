'use client'

import { useState, useRef, useEffect } from 'react'
import {FlamePlaceDirections,FlamePlaceSuggestions,isFlamePlaceHref} from '@/components/flame-place-suggestions'
import {useEnvironmentOrganizer} from '@/components/world/environment-organizer-provider'
import type {FlameDirection} from '@/lib/flame-environment'
import { usePathname,useRouter } from 'next/navigation'
import { MessageCircle, X, Send, Loader2, Minimize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Message {
  role: 'user' | 'assistant'
  content: string
  directions?: FlameDirection[]
}

export function RiverChat() {
  const pathname = usePathname()
  const router=useRouter()
  const {isVisible}=useEnvironmentOrganizer()
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: 'I am River. I am here to make this system understandable while you are inside it. What are you trying to understand?' }
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return

    const userMessage = input.trim()
    const nextMessages = [...messages, { role: 'user' as const, content: userMessage }]
    setInput('')
    setMessages(nextMessages)
    setIsLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('ssb_auth_token') || ''}` },
        body: JSON.stringify({
          messages: nextMessages,
          pathname,
        })
      })

      const data = await response.json()
      if (data.success && data.response) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.response, directions:Array.isArray(data.directions)?data.directions:undefined }])
        if(isFlamePlaceHref(data.navigate)&&isVisible(data.navigate))router.push(data.navigate)
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: 'I could not process that. Please try again.' }])
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Connection error. Please try again.' }])
    }

    setIsLoading(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      sendMessage()
    }
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-full shadow-lg shadow-cyan-500/30 flex items-center justify-center hover:scale-105 transition-transform"
        aria-label="Open River Assistant"
      >
        <MessageCircle className="h-6 w-6 text-white" />
        <span className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-slate-950 animate-pulse" />
      </button>
    )
  }

  return (
    <div
      className={`fixed z-50 transition-all duration-300 ${
        isMinimized
          ? 'bottom-6 right-6 w-72'
          : 'bottom-6 right-6 w-80 sm:w-96'
      }`}
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-cyan-600/20 to-blue-600/20 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-full flex items-center justify-center">
              <span className="text-xs font-bold text-white">R</span>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">River</h3>
              <p className="text-xs text-slate-400">System voice</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsMinimized(!isMinimized)}
              className="p-1.5 hover:bg-slate-700/50 rounded-lg transition"
              aria-label="Minimize River"
            >
              <Minimize2 className="h-4 w-4 text-slate-400" />
            </button>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 hover:bg-slate-700/50 rounded-lg transition"
              aria-label="Close River"
            >
              <X className="h-4 w-4 text-slate-400" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            <div className="h-80 overflow-y-auto p-4 space-y-3 bg-slate-950/50">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-xl text-sm ${
                      msg.role === 'user'
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {msg.content}
                    {msg.directions&&<FlamePlaceDirections directions={msg.directions}/>}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-slate-800 border border-slate-700 px-3 py-2 rounded-xl">
                    <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-3 border-t border-slate-700 bg-slate-900">
              <FlamePlaceSuggestions currentPath={pathname} draft={input} disabled={isLoading} onOpen={()=>setInput('')}/>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask River about this system..."
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/50"
                />
                <Button
                  onClick={sendMessage}
                  disabled={isLoading || !input.trim()}
                  size="sm"
                  className="bg-cyan-600 hover:bg-cyan-700 rounded-xl px-3"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-slate-500 mt-2 text-center">River speaks from the system context available to it.</p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
