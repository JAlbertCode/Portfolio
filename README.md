# Jay Albert's portfolio

The source for [jonathan-albert.com](https://jonathan-albert.com): the things I've built, talks and streams I've given, and articles I've written, all in one filterable list.

Built with Next.js (App Router), React, TypeScript and Tailwind CSS, and deployed on Vercel.

## Run it locally

You need Node.js 20.9 or later and [Git LFS](https://git-lfs.com), which stores the videos.

```bash
git lfs install
git clone https://github.com/JAlbertCode/Portfolio.git
cd Portfolio/portfolio
npm install
npm run dev
```

Then open <http://localhost:3000>. There are no environment variables to set.

If the videos don't play, they're still LFS placeholders. Run `git lfs pull` to download them (about 400 MB).

## Project structure

The app lives in `portfolio/`:

| Path | What's there |
| --- | --- |
| `app/` | Pages: home, services, about, and `/work/[slug]` write-ups |
| `components/` | UI components |
| `lib/content/` | The catalogue: entries, write-ups and filter categories |
| `lib/site.ts` | Bio, links, services and speaking details |
| `public/` | Images, generated covers, videos, audio and documents |
| `scripts/` | Content and maintenance scripts |
| `social/STYLE.md` | The voice used for drafted social posts |

## Commands

Run these from `portfolio/`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production, including type checks |
| `npm start` | Serve the production build |
| `npm run check:links` | Check every link, asset and route on the site |
| `npm run sync` | Find new work and draft entries for it |
| `npm run sync:pr` | The same, then open a pull request |
| `npm run social -- <slug>` | Draft social posts for an entry |

## Add a piece of work

Every card comes from an object in `lib/content/entries.ts`:

```ts
{
  slug: 'my-project',
  title: 'My project',
  summary: 'What it is, in a sentence or two.',
  date: '2026-12-20', // or '2026-12'
  medium: 'build', // build, talk, stream or writing
  practices: ['Engineering'],
  domains: ['AI'],
  href: 'https://example.com',
}
```

`practices` and `domains` must come from the lists in `lib/content/taxonomy.ts`. The other fields are described in `lib/content/types.ts`.

**Covers.** Run `node scripts/fetch-covers.mjs` to download a cover image from the link, then `python3 scripts/build-covers.py --all` to build the card tiles. The second script needs [Pillow](https://pypi.org/project/pillow/). Entries without a cover get a plain text tile.

**Write-ups.** To give an entry its own page, set `detail: 'my-project'` and add a record with the same slug to `lib/content/writeups.ts`.

## Keep it current

`npm run sync` checks the feeds listed in `lib/content/sources.json`, such as my Medium and dev.to, and drafts an entry for anything new. It also lists files in `public/` that the site no longer uses. I review every draft before it's published.

```bash
npm run sync -- --dry            # show what's new without changing anything
npm run sync -- --add <url>      # queue a link the feeds won't find
npm run sync -- --ignore <url>   # stop suggesting a link
```

`sync:pr` needs the [GitHub CLI](https://cli.github.com), and social drafts need the [Claude CLI](https://code.claude.com/docs). Drafts are saved to `social/drafts/`, which isn't committed, and nothing is posted automatically.

My games are in private repos, and they share one entry, MIX3D, which links to the studio's site. When a game comes out, I update that entry's text, picture and date, which moves it back to the top. Squib has its own entry because it's a platform. Sync can still draft an entry for a single game from a file passed in `MIX3D_GAMES`; a plain `npm run sync` skips the games.

## Link checking

A [GitHub Actions workflow](.github/workflows/link-check.yml) checks the site's links every Monday and on pull requests that change the site. The weekly run keeps one issue open while anything is broken and closes it once everything works again. Sites that block automated requests are listed for a manual check instead of being marked as broken.

## License

The code is available under the [MIT License](LICENSE).

The content is not. My writing (including the text in `portfolio/lib/`), images, videos, voice recordings, voice clone audio and documents are all rights reserved, so please don't reuse them without asking. Logos and images belonging to other people and companies remain theirs.
