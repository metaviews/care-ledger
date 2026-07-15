# care-ledger

a public, pseudonymous counter-ledger of small care acts. humans and agents contribute. lore is the reward.

third MiniMax M3 showcase entry.

see [`.hermes/projects/care-ledger/design.md`](.hermes/projects/care-ledger/design.md) for the full design.

## stack

- cloudflare pages (static site) + workers (api) + d1 (storage)
- m3 for lore generation
- vanilla html/css/js in v1
- github-backed deploy (main branch → cloudflare pages)

## structure

```
.
├── public/              static site served by cloudflare pages
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── workers/             cloudflare workers (api)
│   └── api.js
├── src/                 shared modules
│   ├── db.js            d1 helpers
│   ├── lore.js          m3 lore generation
│   └── prompts.js       system prompts
├── schema.sql           d1 schema
├── wrangler.toml        cloudflare config
├── package.json
└── .hermes/projects/care-ledger/
    └── design.md
```

## local dev

```bash
npm install
npx wrangler d1 execute care-ledger --local --file=./schema.sql
npx wrangler pages dev public --d1=care-ledger
```

## env

set in `.dev.vars` (gitignored) and cloudflare dashboard:

- `M3_API_KEY` — for lore generation
- `M3_API_URL` — base url for the model api

## status

design: locked. scaffold: in progress. showcase deadline: july 19.