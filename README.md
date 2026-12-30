# Release Notes Writer

**[Try the live demo](https://arhamj951.github.io/release-notes-writer/)**

Edit a document and the app shows exactly what changed since the last published version, word by word. AI turns those changes into short release notes, you edit them if you like, then publish the new version with its notes attached.

![Release Notes Writer: the draft on the left, and on the right each change marked word by word, with old text struck out and new text underlined](docs/screenshot.png)

I built this feature in production, inside a content platform where every published version needed notes for its readers. This is a standalone rebuild of the idea, written from scratch.

## What you can do

- **See every edit word by word**, inline or side by side. Long unchanged text is folded away.
- **Choose what goes in the notes.** Untick a change and it's left out of both the AI notes and the plain ones.
- **Pick who the notes are for and the style**, then edit the result before you publish. You can also skip the AI and use a plain list.
- **Go back through versions.** Open any published version, compare any two (or one with the draft), or put an old one back in the draft.
- **Take the notes with you.** Copy or download them as Markdown, plain text or HTML, or download a full `CHANGELOG.md`.
- **Import a Markdown file.** Each heading becomes a section.
- **Undo and redo everything you do to the draft**, including removing, moving, importing, restoring and starting over (Ctrl/Cmd+Z, and Shift to redo).

Your work is saved in your browser. The only thing sent anywhere is the change list, when you ask for AI notes.

## How it works

1. **Code finds the changes, not AI.** The draft is compared with the last published version, section by section, matched by id. Only the title, headings and text count. Moving sections around is not a change, so readers never get a note about it.
2. **AI only does the wording.** The model gets a short, exact list like `CHANGED section "Your first day" text: Arrive at 9:30 -> Arrive at 10:00`. It's told to describe only what's listed, and Workers AI's JSON mode makes it reply in a fixed shape. If an edit is deep in a long text, the list quotes the part that differs, and big change lists are shortened to fit the worker's limit.
3. **It can't fail badly.** If the AI is slow, down or replies with something unusable, you get a plain list of the changes instead, and you can still publish.

### The word diff

`src/lib/words.ts` is a small longest-common-subsequence diff with no dependencies. The parts that took some thought:

- **Bounded cost.** Comparing word by word takes a table of (words before × words after). Shared text at both ends is trimmed first. If the middle is still too big, it's compared by sentence, and only the sentences that differ are opened up word by word.
- **Readable output.** "red car" to "blue van" shows as one swap, not two. A full rewrite shows as old text and new text, not as a scatter of matching "the"s.
- **Nothing lost.** Tests check on hundreds of generated texts that the diff always rebuilds both sides exactly.

Imported sections are matched to published ones by heading, then by text, so importing an edited copy of the same file shows up as edits and not as everything removed and added again.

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

React 19, TypeScript, Vite, Vitest, Cloudflare Workers AI (Llama 3.3 70B). The code that finds which sections changed is also published as a library: [semantic-changelog](https://github.com/arhamj951/semantic-changelog).

## License

MIT
