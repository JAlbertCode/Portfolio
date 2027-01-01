import Anthropic from '@anthropic-ai/sdk'
import { cookies } from 'next/headers'
import type { NextRequest } from 'next/server'
import {
  ADDRESS_LIMIT,
  ASK_MODEL,
  DAILY_LIMIT,
  MAX_QUESTION,
  askReady,
  askSystem,
  countAddress,
  readCount,
  writeCount,
} from '@/lib/ask'

export const maxDuration = 60

const COOKIE = 'ask'
const say = (error: string, status: number) => Response.json({ error }, { status })

/** Alternating turns that start and end with the visitor, or null. */
function readTurns(body: unknown): Anthropic.MessageParam[] | null {
  const raw = (body as { turns?: unknown } | null)?.turns
  if (!Array.isArray(raw) || raw.length % 2 === 0 || raw.length > 11) return null
  const turns: Anthropic.MessageParam[] = []
  for (const [i, t] of raw.entries()) {
    const role = i % 2 === 0 ? 'user' : 'assistant'
    if (t?.role !== role || typeof t.content !== 'string' || !t.content.trim()) return null
    if (t.content.length > (role === 'user' ? MAX_QUESTION : 6000)) return null
    turns.push({ role, content: t.content })
  }
  return turns
}

export async function POST(request: NextRequest) {
  if (!askReady()) return say('The chat is off right now.', 503)

  // Only this site's own page may spend the budget.
  const origin = request.headers.get('origin')
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host')) {
    return say('Ask from the page on this site.', 403)
  }

  const turns = readTurns(await request.json().catch(() => null))
  if (!turns) return say('That question could not be read. Try a shorter one.', 400)

  const jar = await cookies()
  const count = readCount(jar.get(COOKIE)?.value)
  const address = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
  if (count >= DAILY_LIMIT || countAddress(address) > ADDRESS_LIMIT) {
    return say("That's today's limit. Come back tomorrow, or book a call.", 429)
  }
  jar.set(COOKIE, writeCount(count + 1), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/ask',
    maxAge: 86400,
  })

  const client = new Anthropic({ maxRetries: 1, timeout: 50_000 })
  const stream = client.messages.stream(
    {
      model: ASK_MODEL,
      max_tokens: 4000,
      system: [{ type: 'text', text: askSystem(), cache_control: { type: 'ephemeral' } }],
      messages: turns,
    },
    { signal: request.signal }
  )
  const events = stream[Symbol.asyncIterator]()

  // Wait for the first words, so a failure before them is a real error status.
  const nextText = async (): Promise<string | null> => {
    for (;;) {
      const { value, done } = await events.next()
      if (done) return null
      if (value.type === 'content_block_delta' && value.delta.type === 'text_delta') {
        return value.delta.text
      }
      if (value.type === 'message_delta' && value.delta.stop_reason === 'refusal') {
        return "\n\nI can't help with that one."
      }
    }
  }

  let first: string | null
  try {
    first = await nextText()
  } catch (error) {
    console.error('ask failed', error instanceof Anthropic.APIError ? error.status : 'connection')
    return say("The chat can't answer right now. Try again later, or book a call.", 502)
  }
  if (first === null) return say("The chat can't answer right now. Try again later.", 502)

  const encoder = new TextEncoder()
  let pending: string | null = first.trimStart()
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const text = pending ?? (await nextText())
        pending = null
        if (text === null) controller.close()
        else controller.enqueue(encoder.encode(text))
      } catch (error) {
        controller.error(error)
      }
    },
    cancel: () => stream.abort(),
  })
  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}
