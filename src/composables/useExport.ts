import { nextTick } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import katex from 'katex'
import katexCss from 'katex/dist/katex.min.css?raw'
import mermaid from 'mermaid'
import { useEditorStore } from '../stores/editor'
import { editorRef, setSourceMode, sourceMode, sourceText } from './useEditor'
import { currentPalette, isDark } from './useTheme'
import { showToast } from './useToast'
import { baseName } from './useFiles'
import { settings } from './useSettings'
import { resolveAnnotationFile } from './useAnnotations'
import {
  readXmindDocumentFromPath,
  renderXmindSvg,
  resolveXmindPath,
} from '../mindmap/embed'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function slugify(text: string): string {
  const base = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return base || 'section'
}

let exportMermaidCounter = 0

async function renderSpecialHtml(
  bodyHtml: string,
  basePath: string | null = null,
): Promise<string> {
  const doc = new DOMParser().parseFromString(bodyHtml, 'text/html')
  doc.querySelectorAll('[data-math-inline], [data-math-block]').forEach((el) => {
    const isBlock = el.hasAttribute('data-math-block')
    const latex = el.getAttribute('data-latex') || el.textContent || ''
    try {
      const html = katex.renderToString(latex, {
        displayMode: isBlock,
        throwOnError: false,
        strict: 'ignore',
      })
      const wrapper = doc.createElement(isBlock ? 'div' : 'span')
      wrapper.className = isBlock ? 'math-block math-export' : 'math-inline math-export'
      wrapper.innerHTML = html
      el.replaceWith(wrapper)
    } catch {
      // keep original latex text
    }
  })

  const usedIds = new Map<string, number>()
  const headings = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6'))
  const tocItems = headings.map((heading) => {
    const text = heading.textContent?.trim() || ''
    let slug = slugify(text)
    const seen = usedIds.get(slug) ?? 0
    usedIds.set(slug, seen + 1)
    if (seen > 0) slug = `${slug}-${seen + 1}`
    heading.id = slug
    return {
      level: Number(heading.tagName.slice(1)),
      text,
      slug,
    }
  })
  doc.querySelectorAll('[data-toc]').forEach((el) => {
    const nav = doc.createElement('nav')
    nav.className = 'toc-block'
    const title = doc.createElement('div')
    title.className = 'toc-title'
    title.textContent = '目录'
    nav.appendChild(title)
    if (tocItems.length === 0) {
      const empty = doc.createElement('div')
      empty.className = 'toc-empty'
      empty.textContent = '文档中暂无标题'
      nav.appendChild(empty)
    } else {
      const list = doc.createElement('div')
      list.className = 'toc-list'
      for (const item of tocItems) {
        const link = doc.createElement('a')
        link.href = `#${item.slug}`
        link.className = `toc-item toc-level-${item.level}`
        link.style.paddingLeft = `${(item.level - 1) * 14}px`
        link.textContent = item.text
        list.appendChild(link)
      }
      nav.appendChild(list)
    }
    el.replaceWith(nav)
  })

  for (const el of Array.from(doc.querySelectorAll('[data-mermaid]'))) {
    const code = el.getAttribute('data-code') || el.textContent || ''
    try {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: isDark.value ? 'dark' : 'default',
      })
      const result = await mermaid.render(`opentypora-export-${++exportMermaidCounter}`, code)
      const wrapper = doc.createElement('div')
      wrapper.className = 'mermaid-diagram'
      wrapper.innerHTML = result.svg
      el.replaceWith(wrapper)
    } catch {
      const pre = doc.createElement('pre')
      pre.className = 'mermaid-source'
      pre.textContent = code
      el.replaceWith(pre)
    }
  }

  for (const el of Array.from(doc.querySelectorAll('[data-xmind-src]'))) {
    const src = el.getAttribute('data-xmind-src') || ''
    const alt = el.getAttribute('data-xmind-alt') || ''
    const resolved = resolveXmindPath(src, basePath)
    let rendered = false
    if (resolved.abs && isTauri()) {
      try {
        const xdoc = await readXmindDocumentFromPath(resolved.abs)
        const { svg } = renderXmindSvg(xdoc, isDark.value, 0)
        const wrapper = doc.createElement('div')
        wrapper.className = 'xmind-diagram'
        wrapper.innerHTML = svg
        if (alt) {
          const caption = doc.createElement('div')
          caption.className = 'xmind-caption'
          caption.textContent = alt
          wrapper.appendChild(caption)
        }
        el.replaceWith(wrapper)
        rendered = true
      } catch {
        rendered = false
      }
    }
    if (!rendered) {
      const fallback = doc.createElement('div')
      fallback.className = 'xmind-missing'
      fallback.textContent = `[XMind 思维导图：${alt || src}]`
      el.replaceWith(fallback)
    }
  }

  doc.querySelectorAll('[data-footnote-ref]').forEach((el) => {
    const label = el.getAttribute('data-footnote-ref') || el.textContent || ''
    el.textContent = `[${label}]`
  })

  const annotationNodes = Array.from(doc.querySelectorAll('[data-annotation]'))
  if (annotationNodes.length > 0) {
    const section = doc.createElement('section')
    section.className = 'annotation-export-list'
    const title = doc.createElement('div')
    title.className = 'annotation-export-title'
    title.textContent = '批注'
    section.appendChild(title)
    let index = 0
    for (const el of annotationNodes) {
      index++
      const file = el.getAttribute('data-file') || ''
      const comment = el.getAttribute('data-comment') || ''
      let content = comment
      if (file) {
        const resolved = resolveAnnotationFile(file, basePath)
        if (resolved.abs && isTauri()) {
          try {
            content = await invoke<string>('read_text_file', { path: resolved.abs })
          } catch {
            content = `[批注文件：${file}]`
          }
        } else {
          content = `[批注文件：${file}]`
        }
      }
      if (!content.trim()) content = '（空批注）'
      const ref = doc.createElement('sup')
      ref.className = 'annotation-export-ref'
      ref.textContent = `[批注${index}]`
      ref.setAttribute('title', content)
      el.replaceWith(ref)
      const item = doc.createElement('div')
      item.className = 'annotation-export-item'
      item.textContent = file
        ? `[批注${index}] ${file}：${content}`
        : `[批注${index}] ${content}`
      section.appendChild(item)
    }
    doc.body.appendChild(section)
  }

  return doc.body.innerHTML
}

function buildHtmlDocument(title: string, bodyHtml: string): string {
  const palette = currentPalette()
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root {
    --background: ${palette.background};
    --foreground: ${palette.foreground};
    --panel: ${palette.panel};
    --border: ${palette.border};
    --muted: ${palette.muted};
    --primary: ${palette.primary};
    --selection: ${palette.selection};
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: var(--background); color: var(--foreground); }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .markdown-body {
    max-width: 820px;
    margin: 0 auto;
    padding: 48px 24px 64px;
    font-size: 16px;
    line-height: 1.75;
    word-break: break-word;
  }
  .markdown-body > * + * { margin-top: 0.75em; }
  .markdown-body h1, .markdown-body h2, .markdown-body h3,
  .markdown-body h4, .markdown-body h5, .markdown-body h6 {
    font-weight: 700; line-height: 1.3; margin-top: 1.4em; margin-bottom: 0.2em;
  }
  .markdown-body h1 { font-size: 2em; }
  .markdown-body h2 { font-size: 1.5em; }
  .markdown-body h3 { font-size: 1.25em; }
  .markdown-body h4 { font-size: 1.1em; }
  .markdown-body h5 { font-size: 1em; }
  .markdown-body h6 { font-size: 0.9em; color: var(--muted); }
  .markdown-body ul, .markdown-body ol { padding-left: 1.5em; }
  .markdown-body ul { list-style: disc; }
  .markdown-body ol { list-style: decimal; }
  .markdown-body li > p { margin: 0; }
  .markdown-body li + li { margin-top: 0.25em; }
  .markdown-body ul[data-type="taskList"] { list-style: none; padding-left: 0; }
  .markdown-body ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 0.5rem; }
  .markdown-body ul[data-type="taskList"] li > label { margin-top: 0.32em; }
  .markdown-body ul[data-type="taskList"] li > div { flex: 1; min-width: 0; }
  .markdown-body ul[data-type="taskList"] li[data-checked="true"] > div { color: var(--muted); text-decoration: line-through; }
  .markdown-body blockquote { border-left: 3px solid var(--border); padding-left: 1em; color: var(--muted); }
  .markdown-body code {
    background: var(--panel); border: 1px solid var(--border); border-radius: 4px; padding: 0.1em 0.35em;
    font-family: "JetBrains Mono", "Cascadia Code", Consolas, monospace; font-size: 0.875em;
  }
  .markdown-body pre {
    background: var(--panel); border: 1px solid var(--border); border-radius: 8px;
    padding: 1em; overflow-x: auto; line-height: 1.5;
  }
  .markdown-body pre code { background: none; border: none; padding: 0; }
  .markdown-body a { color: var(--primary); text-decoration: underline; text-underline-offset: 2px; }
  .markdown-body hr { border: none; border-top: 1px solid var(--border); margin: 1.5em 0; }
  .markdown-body table { border-collapse: collapse; width: 100%; margin: 1em 0; }
  .markdown-body th, .markdown-body td { border: 1px solid var(--border); padding: 0.4em 0.6em; text-align: left; }
  .markdown-body th { background: var(--panel); font-weight: 600; }
  .markdown-body td > p, .markdown-body th > p { margin: 0; }
  .markdown-body img { max-width: 100%; border-radius: 6px; }
  .markdown-body .tableWrapper { overflow-x: auto; }
  .markdown-body mark { background: #fde68a; color: inherit; padding: 0 0.15em; border-radius: 3px; }
  .markdown-body sup, .markdown-body sub { font-size: 0.75em; }
  .markdown-body .math-block, .markdown-body .math-export { margin: 1em 0; overflow-x: auto; }
  .markdown-body .toc-block { border: 1px solid var(--border); border-radius: 10px; padding: 1em 1.2em; background: var(--panel); }
  .markdown-body .toc-title { font-weight: 700; margin-bottom: 0.5em; }
  .markdown-body .toc-item { display: block; color: var(--primary); text-decoration: none; padding: 2px 0; font-size: 0.92em; }
  .markdown-body .footnote-definition { display: flex; gap: 0.4em; color: var(--muted); font-size: 0.9em; }
  .markdown-body .footnote-label { font-weight: 600; }
  .markdown-body .mermaid-source { white-space: pre; }
  .markdown-body .xmind-diagram { margin: 1.2em 0; padding: 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--panel); text-align: center; }
  .markdown-body .xmind-diagram svg { max-width: 100%; height: auto; }
  .markdown-body .xmind-caption { margin-top: 8px; font-size: 0.85em; color: var(--muted); }
  .markdown-body .xmind-missing { margin: 1em 0; padding: 10px 12px; border: 1px dashed var(--border); border-radius: 8px; color: var(--muted); font-size: 0.9em; }
  .markdown-body .annotation-export-ref { color: #b45309; font-size: 0.75em; font-weight: 600; }
  .markdown-body .annotation-export-list { margin-top: 2em; padding-top: 1em; border-top: 1px solid var(--border); font-size: 0.9em; }
  .markdown-body .annotation-export-title { font-weight: 700; margin-bottom: 0.5em; }
  .markdown-body .annotation-export-item { padding: 2px 0; color: var(--muted); white-space: pre-wrap; }
  ${katexCss.replace(/@font-face\s*\{[^}]*\}/g, '')}
</style>
</head>
<body>
<article class="markdown-body">
${bodyHtml}
</article>
</body>
</html>
`
}

export async function exportHtml() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  const store = useEditorStore()
  const tab = store.activeTab
  const editor = editorRef.value
  if (!tab || !editor) return
  if (sourceMode.value) setSourceMode(false)
  const title = tab.title.replace(/\.(md|markdown|txt)$/i, '') || '未命名'
  const html = buildHtmlDocument(title, await renderSpecialHtml(editor.getHTML(), tab.path))
  const defaultPath = tab.path
    ? tab.path.replace(/\.[^./\\]+$/, '.html')
    : `${title}.html`
  try {
    const chosen = await save({
      filters: [{ name: 'HTML', extensions: ['html', 'htm'] }],
      defaultPath,
    })
    if (typeof chosen !== 'string') return
    await invoke('save_markdown', { path: chosen, content: html })
    showToast(`已导出 HTML：${baseName(chosen)}`, 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

function applyPdfPrintStyle() {
  const pdf = settings.pdf
  let style = document.getElementById('opentypora-pdf-page-style') as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = 'opentypora-pdf-page-style'
    document.head.appendChild(style)
  }
  const pageSize = pdf.pageSize.toLowerCase()
  const margins = `${pdf.marginTop}mm ${pdf.marginRight}mm ${pdf.marginBottom}mm ${pdf.marginLeft}mm`
  const colorAdjust = pdf.printBackground ? 'exact' : 'economy'
  const backgroundRule = pdf.printBackground
    ? ''
    : '.tiptap-prose pre, .tiptap-prose code, .tiptap-prose th { background: transparent !important; }'
  style.textContent = `@page { size: ${pageSize} ${pdf.orientation}; margin: ${margins}; }
@media print {
  html, body, #app, .app-root, .app-main { -webkit-print-color-adjust: ${colorAdjust} !important; print-color-adjust: ${colorAdjust} !important; }
  .tiptap-prose h1, .tiptap-prose h2, .tiptap-prose h3, .tiptap-prose h4, .tiptap-prose h5, .tiptap-prose h6 { break-after: avoid; page-break-after: avoid; }
  .tiptap-prose pre, .tiptap-prose table, .tiptap-prose blockquote, .tiptap-prose img, .tiptap-prose ul[data-type="taskList"] li,
  .tiptap-prose .math-node, .tiptap-prose .mermaid-node, .tiptap-prose .toc-node, .tiptap-prose .footnote-definition, .tiptap-prose .xmind-node { break-inside: avoid; page-break-inside: avoid; }
  .tiptap-prose .xmind-svg { max-height: none !important; overflow: visible !important; }
  ${backgroundRule}
}`
}

export async function exportPdf() {
  if (sourceMode.value) setSourceMode(false)
  applyPdfPrintStyle()
  await nextTick()
  window.print()
}

function currentMarkdown(): string {
  if (sourceMode.value) return sourceText.value
  return editorRef.value?.getMarkdown() ?? ''
}

function currentPlainText(): string {
  if (sourceMode.value) return sourceText.value
  const editor = editorRef.value
  if (!editor) return ''
  const text = editor.state.doc.textBetween(0, editor.state.doc.content.size, '\n')
  return text
}

async function resolveExportPath(extension: string, filterName: string, extensions: string[]): Promise<string | null> {
  const store = useEditorStore()
  const tab = store.activeTab
  const title = (tab?.title ?? '未命名').replace(/\.(md|markdown|txt)$/i, '') || '未命名'
  const defaultPath = tab?.path ? tab.path.replace(/\.[^./\\]+$/, `.${extension}`) : `${title}.${extension}`
  try {
    const chosen = await save({
      filters: [{ name: filterName, extensions }],
      defaultPath,
    })
    return typeof chosen === 'string' ? chosen : null
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    return null
  }
}

export async function exportHtmlPlain() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  const store = useEditorStore()
  const tab = store.activeTab
  const editor = editorRef.value
  if (!tab || !editor) return
  if (sourceMode.value) setSourceMode(false)
  const title = tab.title.replace(/\.(md|markdown|txt)$/i, '') || '未命名'
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
</head>
<body>
${await renderSpecialHtml(editor.getHTML(), tab.path)}
</body>
</html>
`
  const chosen = await resolveExportPath('html', 'HTML（无样式）', ['html', 'htm'])
  if (!chosen) return
  try {
    await invoke('save_markdown', { path: chosen, content: html })
    showToast(`已导出 HTML：${baseName(chosen)}`, 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

export async function exportMarkdown() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  if (sourceMode.value) setSourceMode(false)
  const chosen = await resolveExportPath('md', 'Markdown', ['md', 'markdown'])
  if (!chosen) return
  try {
    await invoke('save_markdown', { path: chosen, content: currentMarkdown() })
    showToast(`已导出 Markdown：${baseName(chosen)}`, 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

export async function exportPlainText() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  if (sourceMode.value) setSourceMode(false)
  const chosen = await resolveExportPath('txt', '纯文本', ['txt'])
  if (!chosen) return
  try {
    await invoke('save_markdown', { path: chosen, content: currentPlainText() })
    showToast(`已导出纯文本：${baseName(chosen)}`, 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

async function writeClipboard(text: string, html?: string): Promise<boolean> {
  if (html && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ])
      return true
    } catch {
      // fall through to writeText
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  }
}

export async function copyMarkdown() {
  const ok = await writeClipboard(currentMarkdown())
  showToast(ok ? '已复制 Markdown' : '复制失败', ok ? 'success' : 'error')
}

export async function copyHtml() {
  const editor = editorRef.value
  if (!editor) return
  const tab = useEditorStore().activeTab
  const html = await renderSpecialHtml(editor.getHTML(), tab?.path ?? null)
  const ok = await writeClipboard(currentPlainText(), html)
  showToast(ok ? '已复制 HTML' : '复制失败', ok ? 'success' : 'error')
}

export async function copyPlainText() {
  const ok = await writeClipboard(currentPlainText())
  showToast(ok ? '已复制纯文本' : '复制失败', ok ? 'success' : 'error')
}