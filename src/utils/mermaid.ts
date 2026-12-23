import mermaid from 'mermaid'

let renderSequence = 0
let renderChain: Promise<void> = Promise.resolve()

/** Return a globally unique id for each Mermaid render so multiple diagrams never share DOM ids. */
export function nextMermaidId(prefix = 'opentypora-mermaid'): string {
  renderSequence += 1
  return `${prefix}-${renderSequence}`
}

/**
 * Render Mermaid source to SVG. Renders are serialized because Mermaid keeps global
 * configuration state, and every diagram gets a unique id to avoid duplicate SVG ids.
 */
export function renderMermaidDiagram(
  source: string,
  isDark: boolean,
  prefix = 'opentypora-mermaid',
): Promise<string> {
  const task = renderChain.then(async () => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: isDark ? 'dark' : 'default',
      fontFamily: 'inherit',
    })
    const result = await mermaid.render(nextMermaidId(prefix), source)
    return result.svg
  })
  renderChain = task.then(
    () => undefined,
    () => undefined,
  )
  return task
}
