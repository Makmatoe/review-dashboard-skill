# Review dashboard

A skill for building your Roblox game with an AI. It gives you one private page for everything the AI needs from you: which shop screen, how hard the obby should be, what only you can test on your phone. You answer when it suits you, press Send once, and it gets to work.

It is made for Roblox development, and works just as well for [other projects](#not-only-for-roblox).

Made by Studstar Studios. The skill itself is [`SKILL.md`](SKILL.md).

![The page: questions and a review on the left, all work on the right](docs/overview.jpg)

## Why

With one chat on the UI, one on the map and one on the scripts, the same things go wrong every time: a question scrolls away, "still working" turns out not to be true, and every small answer wakes the AI and costs usage. This page fixes those three.

- **Everything that waits for you is in one place**, with the context you need to decide.
- **You see what really happens.** A subject counts as "working" only while the AI gives a sign of life.
- **One mailbox, one Send.** Tap, type or talk, change your mind, and send it all together.
- **It is your own site**, with your own password and storage. It works on a phone.

## An example

This is a real run, done with Claude Code on one computer. The game is made up, and a test script played the developer in a browser.

> Make me a review page on this computer for my Roblox obby, Cloud Hopper. Let me pick the shop screen there, and ask me what you still need to know.

It started the page, wrote five subjects (screens, map, scripts and sound), two questions and one small job, and put up three shop screens to choose from:

![Three shop screens side by side with a button under each](docs/review.jpg)

The developer picked "Four cards", wrote "Make the buy buttons bigger, I keep missing them on my phone", answered both questions and pressed Send once:

![The mailbox with three answers and one Send button](docs/mailbox.jpg)

The AI heard it at once and took all three answers. It wrote the number of stages and the fall rule in a small Luau settings module, drew the shop again with bigger buttons, and put it back for a second look with the old remark above it:

![After Send: the new shop screen waits, two answers are done](docs/after-send.jpg)

On a phone:

<img src="docs/phone.jpg" width="300" alt="The page on a phone">

## What it is good for in a Roblox project

- **Looks:** UI screens, icons, thumbnails, map and creature drafts next to each other, with a remark per picture
- **Sound and motion:** sounds and short films play on the page
- **Design choices:** prices, odds, difficulty, what goes in the next update
- **Playtests:** the things only you can check, such as a jump on a real phone

The page doesn't connect to Roblox or Studio. Your AI builds and exports the way it already does, and shows you the result here.

## Not only for Roblox

Nothing in the skill is tied to Roblox. This is the same page for a made-up garden open day:

![The page in another look, for a garden open day](docs/other-uses.jpg)

## Install

Read [`SKILL.md`](SKILL.md) and the files in [`app/`](app) first, and try it in a spare project without secrets.

- **Claude Code:** clone this repository into `~/.claude/skills/review-dashboard`.
- **Codex:** clone it into your skills folder, or put it in your project and tell Codex to follow `SKILL.md`.

Then ask: "Set up a review page for this project on this computer." To only look at the page, without an AI: `cd app && node server.mjs`, open the address it prints, and type the setup code it shows. You need Node 22 or newer. There is nothing to install.

## What it runs, changes and contacts

| | |
|---|---|
| **Scripts** | `app/server.mjs` is the website on your own computer. `app/worker.js` is the same site for Cloudflare. `tests/api.mjs` checks the rules on a throwaway database. No install scripts. |
| **Files** | One SQLite database, `app/data.db` unless you choose another place. The AI may write the address of your page in your project's notes. It changes nothing else by itself. |
| **Services** | Google Fonts, for the letters. Cloudflare, only if you host it there. The address you fill in yourself to wake your AI on Send. The microphone button uses your browser's own speech recognition, and some browsers send that sound to their maker. No tracking. |
| **Permissions** | Your AI needs to run `node`, and `npx wrangler` if you want Cloudflare. It asks before anything goes online. |
| **Keys** | You choose a password on your own page and let each AI in there. Never put a password or key in a chat, a repository or an issue here. |
| **Costs** | The skill is free. On your own computer it costs nothing. Cloudflare's free plan was enough for us, but check today's limits. Your AI's usage counts as normal, also when it checks the page by itself. You choose how often it does that. |

## What was tested

| | |
|---|---|
| Claude Code | Used for real: setting up, asking, reading answers, new rounds |
| Codex | One full trial on a local copy |
| Hosting | Node on Linux, and Cloudflare Workers |
| Screens | Chromium at phone and desktop size |
| The connector (MCP with login) | With the official MCP client and the tests in this repository |
| The ChatGPT app, and connecting through Claude's own connector screen | **Not tested yet.** The steps are in the skill. Tell us how it goes. |

Good to know: a connection lets an AI read and write the page, but doesn't wake it. Something has to be listening, or your AI looks at set times. `SKILL.md` part 4 has the ways.

## License

[MIT](LICENSE)
