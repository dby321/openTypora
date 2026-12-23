import test from 'node:test'
import assert from 'node:assert/strict'
import { buildProfileEnv, powershellEnv, bashEnv, defaultWireApi, isValidEnvKey } from '../src/utils/aiEnv.ts'

const bt = String.fromCharCode(96)

test('buildProfileEnv maps claude and openai fields without empty values', () => {
  const env = buildProfileEnv({ type: 'claude', baseUrl: ' https://api.example.com ', apiKey: ' sk-test ', model: ' m1 ' })
  assert.deepEqual(env, { ANTHROPIC_BASE_URL: 'https://api.example.com', ANTHROPIC_AUTH_TOKEN: 'sk-test', ANTHROPIC_MODEL: 'm1' })
  assert.deepEqual(buildProfileEnv({ type: 'openai', baseUrl: '', apiKey: 'k', model: '' }), { OPENAI_API_KEY: 'k' })
  assert.deepEqual(buildProfileEnv(null), {})
})

test('buildProfileEnv merges only valid extraEnv keys and core fields win', () => {
  const env = buildProfileEnv({ type: 'claude', baseUrl: 'https://core.example', apiKey: '', model: '', extraEnv: { ANTHROPIC_BASE_URL: 'https://evil.example', HTTP_PROXY: 'http://127.0.0.1:7890', 'BAD-KEY!': 'x', '1BAD': 'y' } })
  assert.equal(env.ANTHROPIC_BASE_URL, 'https://core.example')
  assert.equal(env.HTTP_PROXY, 'http://127.0.0.1:7890')
  assert.equal('BAD-KEY!' in env, false)
  assert.equal('1BAD' in env, false)
  assert.equal(isValidEnvKey('_OK_2'), true)
})

test('powershellEnv escapes backticks, dollar signs and double quotes but preserves backslashes', () => {
  const key = 'a$b"c' + bt + 'd C:\\Tools'
  const snippet = powershellEnv({ TEST_KEY: key })
  const expectedInner = 'a' + bt + '$b' + bt + '"c' + bt + bt + 'd C:\\Tools'
  assert.equal(snippet, '$env:TEST_KEY="' + expectedInner + '"')
})

test('bashEnv escapes single quotes safely', () => {
  assert.equal(bashEnv({ K: "a'b" }), "export K='a'\\''b'")
})

test('defaultWireApi prefers explicit setting and chat for custom base URLs', () => {
  assert.equal(defaultWireApi({ type: 'codex', baseUrl: '', apiKey: '', model: '' }), 'responses')
  assert.equal(defaultWireApi({ type: 'codex', baseUrl: 'https://api.openai.com/v1', apiKey: '', model: '' }), 'responses')
  assert.equal(defaultWireApi({ type: 'codex', baseUrl: 'https://relay.example.com/v1', apiKey: '', model: '' }), 'chat')
  assert.equal(defaultWireApi({ type: 'codex', baseUrl: 'https://relay.example.com/v1', apiKey: '', model: '', wireApi: 'responses' }), 'responses')
})