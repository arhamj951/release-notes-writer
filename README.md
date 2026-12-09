# Release Notes Writer

**[Try the live demo](https://arhamj951.github.io/release-notes-writer/)**

Edit a document and the app shows exactly what changed since the last published version. One click and AI turns those changes into short release notes for readers, then you publish the new version with its notes attached.

![Release Notes Writer: the draft editor on the left; the change list, AI-written release notes and version history on the right](docs/screenshot.png)

I built this feature in production, inside a content platform where every published version needed notes for its readers. This is a standalone rebuild of the idea, written from scratch.

## How it works

1. **Code finds the changes, not AI.** The draft is compared with the last published version, section by section, matched by id. Only the title, headings and text count. Moving sections around is not a change, so readers never get a note about it.
2. **AI only does the wording.** The model gets a short, exact list like `CHANGED section "Your first day" text: Arrive at 9:30 -> Arrive at 10:00`. It's told to describe only what's listed, and Workers AI's JSON mode makes it reply in a fixed shape.
3. **It can't fail badly.** If the AI is slow, down or replies with something unusable, you get a plain list of the changes instead, and you can still publish.

## Run it yourself

```sh
npm install
npm run dev      # http://localhost:5173
npm test
```

The AI runs on a small Cloudflare Worker using the free Workers AI tier (`worker/`). To use your own:

```sh
cd worker && npx wrangler deploy
VITE_AI_URL=https://<your-worker>.workers.dev npm run dev
```

Add your site's address to `ALLOWED` in `worker/src/index.js`.

## Stack

React 19, TypeScript, Vite, Vitest, Cloudflare Workers AI (Llama 3.3 70B). The change-detection code is also published as a library: [semantic-changelog](https://github.com/arhamj951/semantic-changelog).

## License

MIT
