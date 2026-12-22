# SMARTY architecture

## Stack
Node 22 (`node:http`, `node:sqlite`), plain ES-module frontend with no build step, one dependency (`@anthropic-ai/sdk`). Few parts to patch in a children's product. To scale: move `server/db.js` to PostgreSQL.

## Layout
- `server/app.js` routes, validation, permissions · `auth.js` passwords, lockout · `db.js` schema
- `server/ai.js` AI providers: `chat`, `lesson`, `quiz`. Swap vendor by returning another object from `createAI()`
- `server/quiz.js` question generators and grading · `content.js` trilingual lessons and question bank
- `public/core.js` escaping templates, API client, i18n, voice · `app.js` shell, home, My World, parents · `study.js`, `play.js` pages

## Database
`parents` 1–n `children` 1–n { `events` (XP, streaks, badges, missions), `quizzes`, `messages`, `tasks`, `items` (journal, goals, books, stories, drawings), `usage` (minutes/day) }; `sessions` stores token hashes. Deleting a child cascades.

## Security
scrypt passwords; HttpOnly SameSite=Strict cookies; JSON-only writes; strict CSP (no third-party code); login lockout; ownership check on every record. Quiz answers never reach the browser before submission. Time limit, tutor and game switches are enforced by the server. The API key stays on the server.

## Roadmap
| Phase | State |
|---|---|
| 1 Foundation | Done |
| 2 AI core | Done; live AI calls not yet tested with a key |
| 3 Content | Working, starter size: 16 lessons, 3 games, 1 interactive story |
| 4 Discovery & creativity | Working subset. To do: comics, posters, character creator, human body, history, robotics, game maker |
| 5 Personalisation | Planner, XP, badges, adaptive quizzes. To do: push reminders, richer analytics |
| 6 Parents & security | Dashboard, limits, export, delete. To do: email verification, password reset, AI-written reports, parent-approved friend challenges, independent security audit |
| 7 Polish | To do: load tests, accessibility audit, teacher review of content |
