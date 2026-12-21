/**
 * Draft social posts that promote portfolio entries.
 *
 * For each entry it writes social/drafts/<slug>.md with one post each for X, Threads
 * and LinkedIn, in the voice described in social/STYLE.md. The text is written
 * by the Claude CLI (`claude -p`) from the entry and its write-up, and nothing
 * else, so a post cannot claim more than the site does.
 *
 * Nothing is posted from here, and drafts are gitignored. Once a file's
 * status is `approved`, the posts go to Buffer as drafts, and you schedule them
 * there. See social/STYLE.md.
 *
 * Run from portfolio/:
 *   node scripts/social.mjs <slug> [<slug> ...]   draft these entries
 *   node scripts/social.mjs --force <slug>        redraft, overwriting the file
 *
 * sync.mjs calls this for every entry it drafts. Needs the `claude` CLI on PATH.
 */

import { readFile, writeFile, access, mkdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOCIAL = join(ROOT, 'social')
const DRAFTS = join(SOCIAL, 'drafts')
const SITE_URL = (await readFile(join(ROOT, 'lib/site.ts'), 'utf8')).match(/url: '([^']+)'/)?.[1]

const argv = process.argv.slice(2)
const FORCE = argv.includes('--force')
const slugs = argv.filter((a) => !a.startsWith('--'))
if (!slugs.length) {
  console.log('usage: node scripts/social.mjs [--force] <slug> [<slug> ...]')
  process.exit(1)
}

const entriesSrc = await readFile(join(ROOT, 'lib/content/entries.ts'), 'utf8')
const writeupsSrc = await readFile(join(ROOT, 'lib/content/writeups.ts'), 'utf8')
const style = await readFile(join(SOCIAL, 'STYLE.md'), 'utf8')

/** The source text of one object literal in a data file, found by its slug. */
function block(src, slug) {
  const at = src.indexOf(`slug: '${slug}'`)
  if (at < 0) return null
  const start = src.lastIndexOf('\n  {', at)
  const end = src.indexOf('\n  },', at)
  return src.slice(start, end + 5)
}

function claude(prompt) {
  const r = spawnSync('claude', ['-p', '--model', 'sonnet'], { input: prompt, encoding: 'utf8', timeout: 180_000 })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(r.stderr || `claude exited ${r.status}`)
  return r.stdout
}

await mkdir(DRAFTS, { recursive: true })
let failed = 0

for (const slug of slugs) {
  const out = join(DRAFTS, `${slug}.md`)
  if (!FORCE) {
    try {
      await access(out)
      console.log(`${slug}: already drafted (use --force to redraft)`)
      continue
    } catch {}
  }

  const entry = block(entriesSrc, slug)
  if (!entry) {
    console.log(`${slug}: no such entry`)
    failed++
    continue
  }
  const detail = entry.match(/detail: '([^']+)'/)?.[1]
  const href = entry.match(/href: '([^']+)'/)?.[1]
  const link = detail ? `${SITE_URL}/work/${detail}` : href ?? SITE_URL
  const writeup = detail ? block(writeupsSrc, detail) : null

  const prompt = `You write social posts for Jay Albert that promote one entry from his portfolio.

${style}

The entry, as TypeScript data. This and the write-up below are your only sources; do not add facts.
${entry}
${writeup ? `\nIts write-up page:\n${writeup}\n` : ''}
Link to use: ${link}

Reply with only a JSON object, no code fence, with keys "x", "threads" and "linkedin". Each value is the full post text including the link. The X post must be at most 280 characters.`

  let posts
  try {
    const raw = claude(prompt).trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
    posts = JSON.parse(raw)
    if (!posts.x || !posts.threads || !posts.linkedin) throw new Error('missing a platform')
  } catch (e) {
    console.log(`${slug}: drafting failed: ${e.message}`)
    failed++
    continue
  }
  const warn = posts.x.length > 280 ? `\n<!-- X post is ${posts.x.length} characters; trim it to 280. -->` : ''

  await writeFile(
    out,
    `---
slug: ${slug}
link: ${link}
status: draft
---

## X
${warn}
${posts.x.trim()}

## Threads

${posts.threads.trim()}

## LinkedIn

${posts.linkedin.trim()}
`,
  )
  console.log(`${slug}: drafted social/drafts/${slug}.md`)
}

process.exit(failed ? 1 : 0)
