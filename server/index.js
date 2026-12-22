import { openDb } from './db.js'; import { createAI } from './ai.js'; import { createApp } from './app.js';
const ai = await createAI(), port = Number(process.env.PORT) || 3000;
createApp({ db: openDb(process.env.DB_PATH || 'data/smarty.db'), ai }).listen(port, () => console.log(`SMARTY → http://localhost:${port} (AI: ${ai.name})`));
