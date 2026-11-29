const cartMarker = 'cartCheckoutId'

function sameSiteReturnUrl(domain: string, candidate?: string): URL {
  const allowHttp = domain.endsWith('.test') || domain.endsWith('.local')
  const fallback = new URL(`${allowHttp ? 'http' : 'https'}://${domain}/orders`)
  if (!candidate) return fallback
  try {
    const url = new URL(candidate)
    const allowed = url.protocol === 'https:' || (allowHttp && url.protocol === 'http:')
    return allowed && url.hostname.toLowerCase() === domain.toLowerCase() ? url : fallback
  } catch {
    return fallback
  }
}

function isCartMarker(field: string): boolean {
  const [name] = field.split('=', 1)
  try {
    return decodeURIComponent(name) === cartMarker
  } catch {
    return false
  }
}

export function resolveCheckoutReturnUrl(domain: string, candidate?: string, cartCheckoutId?: string): string {
  const url = sameSiteReturnUrl(domain, candidate)
  if (!cartCheckoutId && !url.searchParams.has(cartMarker)) return url.href
  const fields = url.search ? url.search.slice(1).split('&').filter(field => !isCartMarker(field)) : []
  if (cartCheckoutId) fields.push(`${cartMarker}=${encodeURIComponent(cartCheckoutId)}`)
  url.search = fields.length ? `?${fields.join('&')}` : ''
  return url.href
}
