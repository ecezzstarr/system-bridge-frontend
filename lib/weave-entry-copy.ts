/** One short next step per role. These are examples, not new permissions. */
export const WEAVE_ENTRY_COPY = {
  agent: {
    prompt: 'Ask Echo to find stock, open Distribution, or check a sale.',
    directory: 'Find the workshop you need to order stock, supply an outlet, or check your earnings.',
  },
  bridger: {
    prompt: 'Ask Echo to find a prospect, draft a message, or plan a follow-up.',
    directory: 'Find the workshop you need to contact prospects, follow up, or prepare a post.',
  },
  admin: {
    prompt: 'Ask Eight to review a finding, check a release, or open a workshop.',
    echoPrompt: 'Ask Echo to find someone or open a conversation.',
    directory: 'Open a workshop to review a decision, check a release, or respond to someone.',
  },
  client: {
    prompt: 'Ask Echo to open your File Folder, check a build, or find your Customer Door.',
    directory: 'Find the workshop you need to build, manage offers, or open your Customer Door.',
  },
} as const

export type WeaveEntryRole = keyof typeof WEAVE_ENTRY_COPY
