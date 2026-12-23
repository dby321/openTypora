import test from 'node:test'
import assert from 'node:assert/strict'
import { utf8ToBase64, bytesToBase64, base64ToBytes, base64ToUtf8, normalizeShellChoice, sanitizePtyInput } from '../src/utils/terminalHelpers.ts'

test('utf8ToBase64 and base64ToBytes roundtrip Chinese and emoji', () => {
  const text = '你好，openTypora 终端 — emoji 🚀'
  const b64 = utf8ToBase64(text)
  const bytes = base64ToBytes(b64)
  assert.equal(new TextDecoder().decode(bytes), text)
  assert.equal(base64ToUtf8(b64), text)
})

test('bytesToBase64 and base64ToBytes roundtrip arbitrary binary bytes', () => {
  const raw = new Uint8Array([0, 255, 128, 226, 130, 172, 10, 13])
  const back = base64ToBytes(bytesToBase64(raw))
  assert.deepEqual(Array.from(back), Array.from(raw))
})

test('normalizeShellChoice maps labels to backend shell keys', () => {
  assert.equal(normalizeShellChoice('PowerShell'), 'powershell')
  assert.equal(normalizeShellChoice('cmd'), 'cmd')
  assert.equal(normalizeShellChoice('zsh'), 'zsh')
  assert.equal(normalizeShellChoice(''), 'default')
})

test('sanitizePtyInput normalizes CRLF and bare LF to CR for PTY line discipline', () => {
  assert.equal(sanitizePtyInput('ls -la\r\ncd ..\nx'), 'ls -la\rcd ..\rx')
})
