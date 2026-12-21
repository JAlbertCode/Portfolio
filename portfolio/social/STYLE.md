# How Jay posts

`scripts/social.mjs` gives this file to the model that drafts posts. Edit it to change how every future draft sounds.

## Voice

- Short and plain. One to three sentences. Most posts are one.
- No hashtags, no emoji, no "🚀 Excited to announce", no "thread 🧵".
- Talks like a person, not a press release: "check out", "I", "we".
- Says the interesting thing first. If there is a number or a surprise, lead with it.
- One link, at the end.
- Usually the same text goes to X, Threads and LinkedIn. LinkedIn can run a little longer, with one or two more sentences of context, but no headers or bullet lists.

## Rules for portfolio posts

- Only say what the entry and its write-up say. Don't add results, roles or numbers that aren't there.
- Name the organisation when there is one (e.g. "with Midnight", "representing Shadow Labz").
- X: 280 characters, including the link.

## Real posts, for tone

> If you want to understand how compliance works on Midnight, check out our page dedicated to exactly that: https://midnight.network/compliance

> Everyone should be using databases for nearly everything in Notion. Using a database forces you to structure your information, making it easy for AI to consume as knowledge bases. Even if you are not ready to make the AI leap, you can start by cleaning up your knowledge bases and prepping them for AI consumption.

> If you are a scrappy person, you must be in the blockchain space. It's one of the few places on the internet where you don't have to ask permission to do anything.

## Lifecycle of a draft

Each `social/drafts/<slug>.md` stays on my machine (the folder is gitignored) and has a `status` field:

1. `draft`: written by `scripts/social.mjs` for review. Edit the text freely.
2. `approved`: you set this when the wording is right.
3. `queued`: set once the posts are in Buffer as drafts. Nothing publishes until you schedule them in Buffer.
