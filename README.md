# SMARTY — Learn. Explore. Create. Grow.
Learning app for ages 11–12 in French, Arabic (RTL) and English. Needs Node 22.13+.

    npm install
    npm start        # http://localhost:3000
    npm test

Or try it in the browser, with nothing to install: [open in GitHub Codespaces](https://codespaces.new/domainlyon/smarty). Its data is for testing only.

Create the parent account first; the child then logs in with their username.

## Single-file version
`docs/index.html` is the whole app in one file: open it in a browser, no server needed. Progress stays in that browser; the tutor is the demo one, and the parent code is not strong protection. Photo to lesson works offline there: text is read on the device with [tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0) and turned into a lesson by fixed rules. Rebuild with `npm run build`, check with `node test/standalone.cjs` and `node test/photo.cjs`.

## Turn on real AI
Copy `.env.example` to `.env`, set `ANTHROPIC_API_KEY`, restart. Without it the app runs in a labelled demo mode (fixed rules, no photo reading). With it, the child's messages and photos are sent to Anthropic; the default model requires 30-day data retention. Check the provider's terms for services used by minors before launch.

## Before going online
Serve over HTTPS with `COOKIE_SECURE=1`, back up `data/smarty.db`, set `TZ` to the families' time zone, and get legal advice on children's data (GDPR, Moroccan law 09-08, COPPA).

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
