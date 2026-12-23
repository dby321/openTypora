export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function utf8ToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text))
}

export function base64ToBytes(b64: string): Uint8Array {
  if (!b64) return new Uint8Array(0)
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

export function base64ToUtf8(b64: string): string {
  return new TextDecoder().decode(base64ToBytes(b64))
}

export function normalizeShellChoice(value: string): string {
  const v = (value || '').trim().toLowerCase()
  if (v.startsWith('powershell') || v === 'pwsh') return v === 'pwsh' ? 'pwsh' : 'powershell'
  if (v === 'cmd' || v === 'cmd.exe') return 'cmd'
  if (v === 'bash') return 'bash'
  if (v === 'zsh') return 'zsh'
  return 'default'
}

export function sanitizePtyInput(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\n/g, '\r')
}
