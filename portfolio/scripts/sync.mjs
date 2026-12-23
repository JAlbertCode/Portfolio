/**
 * Find new work and draft it into entries.ts, ready for review in a PR.
 *
 * Two inputs:
 *
 *   lib/content/sources.json  feeds and channels checked on every run, and the
 *                             MIX3D Games database in Notion (needs NOTION_TOKEN)
 *   lib/content/queue.json    links added by hand (or by another workflow)
 *                             with --add, for work no feed will surface,
 *                             e.g. a video on a channel that doesn't name Jay
 *
 * Every new item becomes an entry drafted from what its source publishes:
 * title, date, and a summary taken from the source's own description.
 * Each draft has a `// sync:` comment above it, because the sourcing rule in
 * entries.ts still applies: a summary says only what the artifact or Jay
 * says, and a person checks it before it merges. Covers come from
 * fetch-covers.mjs and build-covers.py, the same as every other entry.
 *
 * Run from portfolio/:
 *   node scripts/sync.mjs                    gather, draft, fetch covers
 *   node scripts/sync.mjs --dry              report only, change nothing
 *   node scripts/sync.mjs --pr               then branch, commit, push, open a PR
 *   node scripts/sync.mjs --add <url> [--note "..."]   queue a link and stop
 *   node scripts/sync.mjs --ignore <url>     stop offering a link as possibly yours
 *
 * Dependency-free, like the other scripts here. Needs network.
 */

import { readFile, writeFile, readdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join, parse, relative } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ENTRIES = join(ROOT, 'lib/content/entries.ts')
const SOURCES = join(ROOT, 'lib/content/sources.json')
const QUEUE = join(ROOT, 'lib/content/queue.json')
const IMAGES = join(ROOT, 'public/images')

const argv = process.argv.slice(2)
const flag = (name) => argv.includes(name)
const option = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined
}
const DRY = flag('--dry')
const PR = flag('--pr')

const HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
}

// --pr commits everything under lib/content and public/, so it only runs from
// a clean tree. Otherwise unrelated edits would ride along into the PR.
if (PR && !DRY) {
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim()
  if (dirty) {
    console.error('--pr needs a clean working tree. Commit or stash first:\n' + dirty)
    process.exit(1)
  }
}

const config = JSON.parse(await readFile(SOURCES, 'utf8'))
const queue = JSON.parse(await readFile(QUEUE, 'utf8'))

// ------------------------------------------------------------ queue editing

const addUrl = option('--add')
const ignoreUrl = option('--ignore')
if (addUrl || ignoreUrl) {
  if (addUrl) {
    if (queue.items.some((i) => sameLink(i.url, addUrl))) console.log('Already queued.')
    else {
      const note = option('--note')
      queue.items.push(note ? { url: addUrl, note } : { url: addUrl })
      console.log(`Queued ${addUrl}. It is drafted on the next sync.`)
    }
  }
  if (ignoreUrl && !queue.ignored.some((u) => sameLink(u, ignoreUrl))) {
    queue.ignored.push(ignoreUrl)
    console.log(`Ignoring ${ignoreUrl}.`)
  }
  await writeFile(QUEUE, JSON.stringify(queue, null, 2) + '\n')
  process.exit(0)
}

// ------------------------------------------------------------------ helpers

function youtubeId(href = '') {
  try {
    const u = new URL(href)
    const host = u.hostname.replace(/^(www|m|music)\./, '')
    if (host === 'youtu.be') return u.pathname.slice(1, 12) || null
    if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null
    if (u.searchParams.get('v')) return u.searchParams.get('v')
    return u.pathname.match(/^\/(?:live|shorts|embed|v)\/([\w-]{11})/)?.[1] ?? null
  } catch {
    return null
  }
}

/** Two links point at the same work: same video, or same page ignoring query and trailing slash. */
function linkKey(href) {
  const id = youtubeId(href)
  if (id) return `yt:${id}`
  try {
    const u = new URL(href)
    // Medium serves one post at medium.com/@user/slug-id and user.medium.com/slug-id.
    // The trailing hex id is the only part both forms share.
    const post = u.hostname.endsWith('medium.com') && u.pathname.match(/-([0-9a-f]{10,12})\/?$/)?.[1]
    if (post) return `medium:${post}`
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`.toLowerCase()
  } catch {
    return href
  }
}
function sameLink(a, b) {
  return linkKey(a) === linkKey(b)
}

async function get(url, as = 'text') {
  const res = await fetch(url, { headers: HEADERS, redirect: 'follow' })
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`)
  return as === 'json' ? res.json() : res.text()
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
function decode(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m)
}
function stripHtml(s = '') {
  return decode(s)
    .replace(/<\/(p|div|h\d|li)>|<br\s*\/?>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}
function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))
  return m ? decode(m[1]).trim() : ''
}
function meta(html, key) {
  const k = key.replace(':', '\\:')
  const m =
    html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${k}["'][^>]+content=["']([^"']*)["']`, 'i')) ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name|itemprop)=["']${k}["']`, 'i'))
  return m ? decode(m[1]) : ''
}

/**
 * The opening of a description, as a starting point for the summary: the
 * first paragraph that isn't a greeting, cut to two sentences. Someone still
 * rewrites it; this just saves them from starting at a blank line.
 */
function draftSummary(text = '') {
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 40 && !/^(https?:|chapters|subscribe|follow)/i.test(p))
  const p = paras[0] ?? ''
  const sentences = p.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [p]
  return sentences.slice(0, 2).join('').trim().slice(0, 320)
}

function mentionsJay(...texts) {
  const hay = texts.join('\n').toLowerCase()
  return config.names.some((n) => hay.includes(n.toLowerCase()))
}

function isoDay(s) {
  if (!s) return ''
  // A timestamp that carries its own offset is already the local day it was
  // published on. Re-reading it through Date would shift late-evening posts.
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const d = new Date(s)
  return isNaN(d) ? '' : d.toISOString().slice(0, 10)
}

/** Files in public/ whose name appears nowhere in the site's source. */
async function unusedAssets() {
  const files = async (dir) =>
    (await readdir(join(ROOT, dir), { recursive: true, withFileTypes: true }))
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name))
  const code = (await Promise.all(['app', 'components', 'lib'].map(files))).flat()
  const text = (await Promise.all(code.map((f) => readFile(f, 'utf8')))).join('\n')
  // Compared without the extension: covers are looked up by their image's name.
  return (await files('public')).filter((f) => !text.includes(parse(f).name)).map((f) => relative(join(ROOT, 'public'), f))
}

// ------------------------------------------------------------------ readers
//
// Each returns items of { url, title, date, description, source }.

const readers = {
  async rss(src) {
    const xml = await get(src.url)
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
      url: tag(it, 'link').split('?')[0],
      title: stripHtml(tag(it, 'title')),
      date: isoDay(tag(it, 'pubDate')),
      byline: stripHtml(tag(it, 'dc:creator') || tag(it, 'author')),
      description: stripHtml(tag(it, 'content:encoded') || tag(it, 'description')),
    }))
  },

  async devto(src) {
    const list = await get(`https://dev.to/api/articles?username=${src.username}&per_page=30`, 'json')
    return list.map((a) => ({
      url: a.url,
      title: a.title,
      date: isoDay(a.published_at),
      description: a.description ?? '',
    }))
  },

  // Jay's games live in private repos. Once one is out, its row in the MIX3D
  // Games database is set to Live, and the entry is drafted from that row and
  // the public game page it links to. Nothing is read from the repos.
  async notion(src) {
    if (!process.env.NOTION_TOKEN) throw new Error('NOTION_TOKEN is not set')
    const res = await fetch(`https://api.notion.com/v1/data_sources/${src.dataSource}/query`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.NOTION_TOKEN}`,
        'notion-version': '2025-09-03',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ filter: { property: 'Status', select: { equals: 'Live' } }, page_size: 100 }),
    })
    if (!res.ok) throw new Error(`Notion returned ${res.status}`)
    const text = (p) => (p?.title ?? p?.rich_text ?? []).map((t) => t.plain_text).join('').trim()
    const items = []
    for (const row of (await res.json()).results) {
      const p = row.properties
      const item = { url: p['Game page']?.url ?? '', title: text(p.Name), date: p['Went live']?.date?.start ?? '', description: text(p.Summary) }
      if (!item.url) {
        problems.push(`${src.id}: ${item.title} is Live but has no Game page, so it was skipped.`)
        continue
      }
      // The game page has to be public, or the card would link nowhere.
      const page = await fetch(item.url, { headers: HEADERS, redirect: 'follow' }).catch(() => null)
      if (!page?.ok) {
        problems.push(`${src.id}: ${item.title}'s Game page ${item.url} didn't load${page ? ` (${page.status})` : ''}, so it was skipped.`)
        continue
      }
      items.push(item)
    }
    return items
  },

  async youtube(src) {
    const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${src.channelId}`)
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
      // Shorts are clips cut from the long videos. The long video is the entry.
      .filter(([, e]) => !e.includes('youtube.com/shorts/'))
      .map(([, e]) => ({
        url: `https://www.youtube.com/watch?v=${tag(e, 'yt:videoId')}`,
        title: tag(e, 'title'),
        date: isoDay(tag(e, 'published')),
        description: tag(e, 'media:description'),
      }))
  },
}

/** A single link from the queue, read from the page itself. */
async function readLink(url) {
  const id = youtubeId(url)
  if (id) {
    const [oembed, html] = await Promise.all([
      get(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`, 'json'),
      get(`https://www.youtube.com/watch?v=${id}`),
    ])
    const raw = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1]
    const channelId = html.match(/"channelId":"([\w-]+)"/)?.[1]
    return {
      url,
      title: oembed.title,
      date: isoDay(html.match(/"publishDate":"([^"]+)"/)?.[1] ?? meta(html, 'uploadDate')),
      description: raw ? JSON.parse(`"${raw}"`) : meta(html, 'description'),
      channelId,
    }
  }
  const html = await get(url)
  return {
    url,
    title: meta(html, 'og:title') || stripHtml(tag(html, 'title')),
    date: isoDay(meta(html, 'article:published_time') || meta(html, 'datePublished')),
    description: meta(html, 'og:description') || meta(html, 'description'),
  }
}

/** Which configured source a queued link belongs to, for its defaults. */
function sourceFor(item) {
  if (item.channelId) {
    const s = config.sources.find((s) => s.channelId === item.channelId)
    if (s) return s
  }
  const host = new URL(item.url).hostname.replace(/^www\./, '')
  return config.sources.find(
    (s) => (s.hosts ?? []).includes(host) || (s.url && new URL(s.url).hostname.replace(/^www\./, '') === host),
  )
}

// ------------------------------------------------------------------- gather

const src = await readFile(ENTRIES, 'utf8')
const known = new Set([...src.matchAll(/href: '([^']+)'/g)].map(([, h]) => linkKey(h)))
const ignored = new Set(queue.ignored.map(linkKey))
const slugs = new Set([...src.matchAll(/slug: '([^']+)'/g)].map(([, s]) => s))

// "Possibly yours" only looks back this far, so the same old videos are not
// offered again every week. Drafts from feeds marked mine have no cut-off.
const RECENT = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)

const drafts = []
const maybe = []
const problems = []
const seen = new Set()

for (const s of config.sources) {
  let items
  try {
    items = await readers[s.type](s)
  } catch (e) {
    problems.push(`${s.id}: ${e.message}. Anything new there needs --add.`)
    continue
  }
  for (const it of items) {
    const key = linkKey(it.url)
    if (known.has(key) || seen.has(key)) continue
    seen.add(key)
    if (s.mine || mentionsJay(it.description, it.byline)) drafts.push({ ...it, source: s, why: s.mine ? s.id : `${s.id}, names Jay` })
    else if (!ignored.has(key) && it.date >= RECENT) maybe.push({ ...it, source: s })
  }
}

const remaining = []
for (const q of queue.items) {
  const key = linkKey(q.url)
  if (known.has(key)) continue // already in, drop it from the queue
  if (seen.has(key)) {
    // A feed found it too. The queue wins: it was added on purpose, and may carry a note.
    const i = drafts.findIndex((d) => linkKey(d.url) === key)
    if (i >= 0) drafts.splice(i, 1)
    const j = maybe.findIndex((d) => linkKey(d.url) === key)
    if (j >= 0) maybe.splice(j, 1)
  }
  try {
    const it = await readLink(q.url)
    drafts.push({ ...it, note: q.note, source: sourceFor(it), why: 'queued' })
    seen.add(key)
  } catch (e) {
    problems.push(`${q.url}: ${e.message}. Left in the queue.`)
    remaining.push(q)
  }
}

// -------------------------------------------------------------------- draft

function slugify(title, date) {
  const base = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .split('-')
    .reduce((acc, w) => (acc.done || acc.s.length + w.length >= 48 ? { ...acc, done: true } : { s: acc.s ? `${acc.s}-${w}` : w }), { s: '' }).s
  let slug = base || `entry-${date}`
  for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`
  slugs.add(slug)
  return slug
}

const q = (s) => (s.includes("'") ? JSON.stringify(s) : `'${s}'`)
const list = (xs) => `[${xs.map(q).join(', ')}]`

function render(d) {
  const defaults = d.source?.defaults ?? { medium: 'writing', practices: [], domains: [] }
  const slug = slugify(d.title, d.date)
  const summary = draftSummary(d.description)
  const lines = [
    `  // sync: drafted ${new Date().toISOString().slice(0, 10)} from ${d.why}; summary taken from the source's own description.`,
    ...(d.note ? [`  // sync note: ${d.note.replace(/\n/g, ' ')}`] : []),
    '  {',
    `    slug: ${q(slug)},`,
    `    title: ${q(d.title)},`,
    ...(summary ? [`    summary:`, `      ${q(summary)},`] : []),
    `    date: ${q(d.date || new Date().toISOString().slice(0, 10))},`,
    `    medium: ${q(defaults.medium)},`,
    `    practices: ${list(defaults.practices ?? [])},`,
    `    domains: ${list(defaults.domains ?? [])},`,
    `    href: ${q(d.url)},`,
    ...(defaults.org ? [`    org: ${q(defaults.org)},`] : []),
    '  },',
  ]
  return { slug, text: lines.join('\n') }
}

const rendered = drafts.map((d) => ({ ...d, ...render(d) }))

// ------------------------------------------------------------------- report

const report = []
report.push(`## New entries (${rendered.length})`)
report.push(
  rendered.length
    ? rendered.map((d) => `- **${d.title}** (${d.date}, ${d.why}) \`${d.slug}\`\n  ${d.url}`).join('\n')
    : 'Nothing new.',
)
if (maybe.length) {
  report.push(`\n## Possibly yours (${maybe.length})`)
  report.push(
    'Recent items on shared channels and blogs that do not name you. Add one with `npm run sync -- --add <url>`, or hide it with `--ignore <url>`.\n',
  )
  report.push(maybe.map((m) => `- ${m.title} (${m.date}, ${m.source.id})\n  ${m.url}`).join('\n'))
}
if (problems.length) {
  report.push('\n## Could not check')
  report.push(problems.map((p) => `- ${p}`).join('\n'))
}
const unused = await unusedAssets()
if (unused.length) {
  report.push(`\n## Unused files (${unused.length})`)
  report.push('Nothing on the site mentions these. Delete them if they are left over.\n')
  report.push(unused.map((f) => `- public/${f}`).join('\n'))
}
const reportText = report.join('\n')
console.log(reportText)

if (DRY || rendered.length === 0) process.exit(0)

// -------------------------------------------------------------------- write

let out = src
for (const d of rendered) {
  const section = d.source?.section ?? 'new'
  const marker = `// @sync:${section}`
  const at = out.indexOf(marker)
  const anchor = at >= 0 ? at : out.indexOf('// @sync:new')
  if (anchor < 0) throw new Error(`entries.ts has no '${marker}' or '// @sync:new' marker`)
  const lineEnd = out.indexOf('\n', anchor) + 1
  out = out.slice(0, lineEnd) + d.text + '\n' + out.slice(lineEnd)
}
await writeFile(ENTRIES, out)
queue.items = remaining
await writeFile(QUEUE, JSON.stringify(queue, null, 2) + '\n')
console.log(`\nWrote ${rendered.length} draft(s) into entries.ts.`)

// ------------------------------------------------------------------- covers

const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit' })
try {
  run('node', ['scripts/fetch-covers.mjs'])
} catch {
  console.log('fetch-covers.mjs failed; the new entries render as typographic tiles until it succeeds.')
}

const files = (await readdir(IMAGES)).filter((f) => rendered.some((d) => f.startsWith(`${d.slug}.`)))
if (files.length) {
  try {
    run(process.env.PYTHON ?? 'python3', ['scripts/build-covers.py', ...files])
  } catch {
    console.log(
      'build-covers.py did not run (it needs Pillow: pip install pillow). Run it before merging:\n' +
        `  python3 scripts/build-covers.py ${files.join(' ')}`,
    )
  }
}

// ------------------------------------------------------------------- social

// Promotional drafts for each new entry, kept out of the PR. Skipped, not
// fatal, when the claude CLI is missing: the entries are still worth a PR.
try {
  run('node', ['scripts/social.mjs', ...rendered.map((d) => d.slug)])
} catch {
  console.log('Some social drafts were not written. Retry with: node scripts/social.mjs <slug>')
}

// ----------------------------------------------------------------------- PR

if (PR) {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim()
  const branch = `sync/${new Date().toISOString().slice(0, 10)}`
  git('switch', '-c', branch)
  git('add', 'lib/content', 'public/images', 'public/covers')
  git('commit', '-m', `Add ${rendered.map((d) => d.title).join(', ')}`)
  git('push', '-u', 'origin', branch)
  // The PR is a record of the change, written as Jay: what was added, nothing
  // else. The rest of the report (possibly-yours, sources that failed) stays
  // in the terminal.
  const body = `Adding ${rendered.length === 1 ? 'a new entry' : `${rendered.length} new entries`} to my portfolio:\n\n${rendered
    .map((d) => `- ${d.title} (${d.date})`)
    .join('\n')}`
  execFileSync('gh', ['pr', 'create', '--title', `Add new work to my portfolio`, '--body', body], {
    cwd: ROOT,
    stdio: 'inherit',
  })
}
