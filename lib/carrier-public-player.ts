// Normalize only official public player URLs. No remote downloads, proxying or arbitrary iframes.
export function carrierPublicPlayer(input: string) {
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const segments = url.pathname.split('/').filter(Boolean)
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname)) {
      const id = url.hostname === 'youtu.be' && segments.length === 1 ? segments[0] :
        url.pathname === '/watch' ? url.searchParams.get('v') :
        segments.length === 2 && ['shorts','embed'].includes(segments[0]) ? segments[1] : null
      if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null
      return { provider: 'YouTube', key: 'youtube:' + id, player: 'https://www.youtube.com/embed/' + id, source: 'https://www.youtube.com/watch?v=' + id }
    }
    if (['www.tiktok.com', 'tiktok.com'].includes(url.hostname) && segments.length === 3 && /^@[\w.-]+$/.test(segments[0]) && segments[1] === 'video' && /^\d{10,25}$/.test(segments[2])) {
      const id = segments[2]
      return { provider: 'TikTok', key: 'tiktok:' + id, player: 'https://www.tiktok.com/player/v1/' + id + '?description=1&music_info=1', source: 'https://www.tiktok.com/' + segments.join('/') }
    }
    return null
  } catch { return null }
}
