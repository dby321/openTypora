import type { MindMapDocument, Sheet, Topic } from './types'
import { makeDocument, makeSheet, makeTopic, uid } from './templates'

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/==(.*?)==/g, '$1')
    .trim()
}

export function markdownToMindMap(markdown: string, fallbackTitle = '思维导图'): MindMapDocument {
  const root = makeTopic(fallbackTitle, [])
  let rootTitleSet = false
  interface HeadingFrame {
    level: number
    topic: Topic
  }
  const headingStack: HeadingFrame[] = [{ level: 0, topic: root }]
  const listStack: Array<{ indent: number; topic: Topic }> = []
  let inCodeFence = false
  let currentHeading: Topic = root

  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  for (const rawLine of lines) {
    if (/^\s*(\`\`\`|~~~)/.test(rawLine)) {
      inCodeFence = !inCodeFence
      continue
    }
    if (inCodeFence) continue
    if (rawLine.trim() === '') {
      listStack.length = 0
      continue
    }
    const heading = /^(#{1,6})\s+(.*\S)\s*$/.exec(rawLine)
    if (heading) {
      const level = heading[1].length
      const title = cleanInlineMarkdown(heading[2])
      if (level === 1 && !rootTitleSet && root.children.length === 0 && headingStack.length === 1) {
        root.title = title || fallbackTitle
        rootTitleSet = true
        currentHeading = root
        headingStack.length = 1
        headingStack.push({ level: 1, topic: root })
        listStack.length = 0
        continue
      }
      while (headingStack.length > 1 && headingStack[headingStack.length - 1].level >= level) {
        headingStack.pop()
      }
      const parent = headingStack[headingStack.length - 1].topic
      const topic = makeTopic(title || '主题', [])
      parent.children.push(topic)
      headingStack.push({ level, topic })
      currentHeading = topic
      listStack.length = 0
      continue
    }
    const listItem = /^(\s*)(?:[-*+]\s+|\d+\.\s+)(.*)$/.exec(rawLine)
    if (listItem) {
      const indent = Math.floor(listItem[1].replace(/\t/g, '  ').length / 2)
      let text = listItem[2].trim()
      let markers: string[] | undefined
      const task = /^\[([ xX])\]\s+(.*)$/.exec(text)
      if (task) {
        markers = [task[1].toLowerCase() === 'x' ? 'task-done' : 'task-start']
        text = task[2]
      }
      const topic = makeTopic(cleanInlineMarkdown(text) || '主题', [], markers ? { markers } : {})
      while (listStack.length > 0 && listStack[listStack.length - 1].indent >= indent) {
        listStack.pop()
      }
      const parent = listStack.length > 0 ? listStack[listStack.length - 1].topic : currentHeading
      parent.children.push(topic)
      listStack.push({ indent, topic })
      continue
    }
    const quote = /^>\s?(.*)$/.exec(rawLine)
    if (quote) {
      const text = cleanInlineMarkdown(quote[1])
      if (!text) continue
      const topic = makeTopic(text, [])
      currentHeading.children.push(topic)
      listStack.length = 0
      continue
    }
    const text = cleanInlineMarkdown(rawLine)
    if (!text) continue
    const topic = makeTopic(text, [])
    currentHeading.children.push(topic)
    listStack.length = 0
  }

  const sheet: Sheet = makeSheet(root, {
    title: '导入自 Markdown',
    structure: 'mindmap',
    theme: 'classic',
  })
  return { version: '1.0', sheets: [sheet] }
}

export function mindmapToMarkdown(sheet: Sheet): string {
  const lines: string[] = []
  const rootTitle = (sheet.root.title || '中心主题').replace(/\n/g, ' ')
  lines.push(`# ${rootTitle}`, '')

  function renderInline(topic: Topic): string {
    let title = topic.title.replace(/\n/g, ' ') || '主题'
    if (topic.href) title = `[${title}](${topic.href})`
    const prefix =
      topic.markers
        ?.map((m) => {
          if (m === 'task-done') return '✅ '
          if (m === 'task-start') return '⬜ '
          return ''
        })
        .join('') ?? ''
    const suffix = topic.labels?.length ? ` ${topic.labels.map((l) => `\`#${l}\``).join(' ')}` : ''
    return `${prefix}${title}${suffix}`
  }

  function walk(topic: Topic, depth: number) {
    const indent = '  '.repeat(depth)
    lines.push(`${indent}- ${renderInline(topic)}`)
    if (topic.notes) {
      for (const noteLine of topic.notes.split(/\r?\n/)) {
        lines.push(`${indent}  > ${noteLine}`)
      }
    }
    for (const child of topic.children || []) {
      walk(child, depth + 1)
    }
  }

  for (const child of sheet.root.children || []) {
    walk(child, 0)
  }
  return lines.join('\n')
}

export function createEmptySheet(title = '画布 1'): Sheet {
  return makeSheet(makeTopic('中心主题', []), { title, id: uid('sheet') })
}
