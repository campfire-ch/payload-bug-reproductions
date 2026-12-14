// Converts BUG_REPORT.md into { title, description } for a destination that stores rich text as Payload
// Lexical JSON (e.g. a Payload-based ticket system the user names). Only common node shapes are used:
// heading (h2-h4), paragraph, text (bold, inline code), link, bullet and numbered list, linebreak.
// Check them against records the destination already stores before sending. Code blocks become
// paragraphs of inline-code lines, tables become bullet lists. Link ids are derived from the content,
// so the same Markdown always gives the same JSON.
//
// The same function runs locally and in the destination's page, so both sides can compare SHA-256
// hashes before anything is sent:
//   node .claude/skills/payload-bug-report/portal/md-to-lexical.mjs BUG_REPORT.md > <scratchpad>/request.json
//   (prints { title, description } to stdout and the hash of the canonical JSON to stderr)
// In the page: paste mdToRequest, canonical and sha256, then call them on the same Markdown.

export async function mdToRequest(md) {
  const sha = async (algo, s) =>
    [...new Uint8Array(await crypto.subtle.digest(algo, new TextEncoder().encode(s)))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  let linkN = 0
  const pendingLinks = []
  const text = (t, fmt = 0) => ({
    detail: 0,
    format: fmt,
    mode: 'normal',
    style: '',
    text: t,
    type: 'text',
    version: 1,
  })
  const link = (children, url) => {
    const node = {
      children,
      direction: null,
      fields: { linkType: 'custom', newTab: false, url },
      format: '',
      id: null,
      indent: 0,
      type: 'link',
      version: 3,
    }
    pendingLinks.push([node, `${linkN++}:${url}`])
    return node
  }
  const TOKEN =
    /(\[(?<ltext>[^\]]+)\]\((?<lurl>https?:\/\/[^)\s]+)\))|(`(?<code>[^`]+)`)|(\*\*(?<bold>[^*]+)\*\*)|(?<url>https?:\/\/[^\s)]+)/g
  const inline = (s, base = 0) => {
    const out = []
    let pos = 0
    for (const m of s.matchAll(TOKEN)) {
      if (m.index > pos) out.push(text(s.slice(pos, m.index), base))
      const g = m.groups
      if (g.ltext) {
        const label = inline(g.ltext, base)
        out.push(link(label, g.lurl))
      } else if (g.code !== undefined) out.push(text(g.code, base | 16))
      else if (g.bold) out.push(text(g.bold, base | 1))
      else out.push(link([text(g.url, base)], g.url))
      pos = m.index + m[0].length
    }
    if (pos < s.length) out.push(text(s.slice(pos), base))
    return out
  }
  const para = (children) => ({
    children,
    direction: null,
    format: '',
    indent: 0,
    textFormat: 0,
    textStyle: '',
    type: 'paragraph',
    version: 1,
  })
  const heading = (tag, s) => ({
    children: inline(s),
    direction: null,
    format: '',
    indent: 0,
    tag,
    type: 'heading',
    version: 1,
  })
  const list = (kind, items) => ({
    children: items.map((it, i) => ({
      children: inline(it),
      direction: null,
      format: '',
      indent: 0,
      type: 'listitem',
      value: i + 1,
      version: 1,
    })),
    direction: null,
    format: '',
    indent: 0,
    listType: kind === 'ol' ? 'number' : 'bullet',
    start: 1,
    tag: kind,
    type: 'list',
    version: 1,
  })

  let lines = md.replace(/<!--[\s\S]*?-->\n*/g, '').split('\n')
  let title = null
  if (lines.length && lines[0].startsWith('**Title:**')) {
    title = lines[0].slice('**Title:**'.length).trim()
    lines = lines.slice(1)
  }
  const nodes = []
  const STOP = /^(```|#{2,4} |\||\d+\. |- )/
  let i = 0
  while (i < lines.length) {
    const l = lines[i]
    if (!l.trim()) {
      i++
      continue
    }
    if (l.startsWith('```')) {
      i++
      const code = []
      while (!lines[i].startsWith('```')) code.push(lines[i++])
      i++
      const children = []
      code.forEach((c, k) => {
        if (k) children.push({ type: 'linebreak', version: 1 })
        if (c) children.push(text(c, 16))
      })
      nodes.push(para(children))
      continue
    }
    const h = l.match(/^(#{2,4}) (.*)/)
    if (h) {
      nodes.push(heading('h' + h[1].length, h[2]))
      i++
      continue
    }
    if (l.startsWith('|')) {
      const rows = []
      while (i < lines.length && lines[i].startsWith('|')) {
        const cells = lines[i]
          .replace(/^\|+|\|+$/g, '')
          .split('|')
          .map((c) => c.trim())
        if (![...cells.join('')].every((ch) => '-: '.includes(ch))) rows.push(cells)
        i++
      }
      nodes.push(
        list(
          'ul',
          rows.slice(1).map((r) => r.join(': ')),
        ),
      )
      continue
    }
    if (/^\d+\. /.test(l)) {
      const items = []
      while (i < lines.length && /^\d+\. /.test(lines[i]))
        items.push(lines[i++].replace(/^\d+\. /, ''))
      nodes.push(list('ol', items))
      continue
    }
    if (l.startsWith('- ')) {
      const items = []
      while (i < lines.length && lines[i].startsWith('- ')) items.push(lines[i++].slice(2))
      nodes.push(list('ul', items))
      continue
    }
    const buf = []
    while (i < lines.length && lines[i].trim() && !STOP.test(lines[i])) buf.push(lines[i++])
    nodes.push(para(inline(buf.join(' '))))
  }
  for (const [node, key] of pendingLinks) node.id = (await sha('SHA-1', key)).slice(0, 24)
  return {
    title,
    description: {
      root: { children: nodes, direction: null, format: '', indent: 0, type: 'root', version: 1 },
    },
  }
}

// JSON with sorted keys: the input of the hash both sides compare.
export const canonical = (o) =>
  o === null
    ? 'null'
    : Array.isArray(o)
      ? '[' + o.map(canonical).join(',') + ']'
      : typeof o === 'object'
        ? '{' +
          Object.keys(o)
            .sort()
            .map((k) => JSON.stringify(k) + ':' + canonical(o[k]))
            .join(',') +
          '}'
        : JSON.stringify(o)

export const sha256 = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

if (import.meta.url === `file://${process.argv[1]}`) {
  const fs = await import('node:fs')
  const request = await mdToRequest(fs.readFileSync(process.argv[2], 'utf8'))
  process.stdout.write(JSON.stringify(request))
  process.stderr.write(
    `sha256(canonical { title, description }): ${await sha256(canonical(request))}\n`,
  )
}
