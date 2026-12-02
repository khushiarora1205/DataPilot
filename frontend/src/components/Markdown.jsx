// A tiny Markdown renderer for the AI's answer: headings, bullet and numbered lists, **bold**, *italic*, `code`.
// It builds React elements (never raw HTML), so the text can't inject markup.

function inline(text, keyBase) {
  const nodes = []
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
  let last = 0
  let match
  let i = 0
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    const key = `${keyBase}-${i++}`
    if (token.startsWith('**')) nodes.push(<strong key={key} className="font-semibold">{token.slice(2, -2)}</strong>)
    else if (token.startsWith('`')) nodes.push(<code key={key} className="rounded bg-ink/5 px-1 text-[0.92em]">{token.slice(1, -1)}</code>)
    else nodes.push(<em key={key}>{token.slice(1, -1)}</em>)
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

function parse(text) {
  const blocks = []
  let paragraph = []
  let list = null

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join(' ') })
    paragraph = []
  }
  const flushList = () => {
    if (list) blocks.push(list)
    list = null
  }

  for (const line of text.replace(/\r/g, '').split('\n')) {
    const t = line.trim()
    if (!t) {
      flushParagraph()
      flushList()
      continue
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(t)
    if (heading) {
      flushParagraph()
      flushList()
      blocks.push({ type: 'h', text: heading[2] })
      continue
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(t)
    const numbered = /^\d+[.)]\s+(.*)$/.exec(t)
    if (bullet || numbered) {
      flushParagraph()
      const type = bullet ? 'ul' : 'ol'
      if (!list || list.type !== type) {
        flushList()
        list = { type, items: [] }
      }
      list.items.push((bullet || numbered)[1])
      continue
    }
    flushList()
    paragraph.push(t)
  }
  flushParagraph()
  flushList()
  return blocks
}

export default function Markdown({ text }) {
  return (
    <div className="grid gap-3 text-[16px] leading-relaxed">
      {parse(text).map((b, i) => {
        if (b.type === 'h') return <h3 key={i} className="mt-4 text-xl font-bold first:mt-0">{inline(b.text, i)}</h3>
        if (b.type === 'ul') return <ul key={i} className="list-disc space-y-1.5 pl-5">{b.items.map((it, j) => <li key={j}>{inline(it, `${i}-${j}`)}</li>)}</ul>
        if (b.type === 'ol') return <ol key={i} className="list-decimal space-y-1.5 pl-5">{b.items.map((it, j) => <li key={j}>{inline(it, `${i}-${j}`)}</li>)}</ol>
        return <p key={i}>{inline(b.text, i)}</p>
      })}
    </div>
  )
}
