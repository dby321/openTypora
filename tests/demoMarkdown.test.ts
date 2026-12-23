import test from 'node:test'
import assert from 'node:assert/strict'
import { renderDemoMarkdown, tokenizeDemoMarkdown } from '../site/utils/markdownDemo.ts'

test('renderDemoMarkdown renders headings, inline styles and task lists', () => {
  const html = renderDemoMarkdown('# 标题\n\n**粗体** *斜体* ~~删除~~ ==高亮== `code`\n\n- [x] 完成\n- [ ] 待办')
  assert.ok(html.includes('<h1'))
  assert.ok(html.includes('<strong>粗体</strong>'))
  assert.ok(html.includes('<em>斜体</em>'))
  assert.ok(html.includes('<del>删除</del>'))
  assert.ok(html.includes('<mark>高亮</mark>'))
  assert.ok(html.includes('<code>code</code>'))
  assert.ok(html.includes('type="checkbox"'))
})

test('renderDemoMarkdown escapes scripts and blocks unsafe link/image protocols', () => {
  const html = renderDemoMarkdown('<script>window.__xss=1</script>\n\n<img src=x onerror="window.__xss=2">\n\n[x](javascript:alert(1))\n\n![ok](./assets/icon.png) ![bad](javascript:1)')
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(!html.includes('<img src=x'))
  assert.ok(!/href\s*=\s*["']javascript:/i.test(html))
  assert.ok(html.includes('src="./assets/icon.png"'))
})

test('renderDemoMarkdown renders safe links with rel and tables and escaped code fences', () => {
  const html = renderDemoMarkdown('[官网](https://example.com)\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n§§§js\nconst x = "<b>hi</b>"\n§§§')
  assert.ok(html.includes('href="https://example.com"') && html.includes('rel="noopener noreferrer"'))
  assert.ok(html.includes('<table>') && html.includes('<th>'))
  assert.ok(html.includes('&lt;b&gt;hi&lt;/b&gt;') && !html.includes('<b>hi</b>'))
})

test('tokenizeDemoMarkdown preserves original text and tags token kinds', () => {
  const line = '# **标题** 和 `code`'
  const tokens = tokenizeDemoMarkdown(line)
  assert.equal(tokens.map(t => t.text).join(''), line)
  assert.ok(tokens.some(t => t.kind === 'heading' || t.kind === 'syntax'))
})