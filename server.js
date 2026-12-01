/**
 * Crytonix AI Workshop - Multi-Agent System with Claude (Node.js): Mobile Top-up
 * Instructor / Author: Keerthivasan
 *
 * server.js - web UI for the multi-agent team.
 *
 *   Browser (public/index.html)
 *        │  POST /api/chat  { question }
 *        ▼
 *   Express server ──► supervisor.run(question, onEvent)
 *        │                  └─► Topup Agent / Refunds Agent (in parallel)
 *        │
 *        └── streams EVERY agent's events back as one JSON line each (NDJSON).
 *            Each event carries runId + parentCallId, so the page can nest
 *            each specialist under the supervisor call that started it.
 *
 * Run:  npm run ui   then open http://localhost:3000
 */

import express from 'express';
import { MOCK_LLM } from './agent.js';
import { supervisor } from './agents/supervisor.js';
import { topupAgent } from './agents/topup-agent.js';
import { refundsAgent } from './agents/refunds-agent.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

// The team, so the page can show who is who
app.get('/api/info', (req, res) => {
  res.json({
    mode: MOCK_LLM ? 'mock (offline)' : 'Claude API',
    agents: [supervisor, topupAgent, refundsAgent].map((a) => ({
      name: a.name,
      model: MOCK_LLM ? 'mock' : a.model,
      tools: a.tools.map((t) => t.definition.name),
    })),
  });
});

app.post('/api/chat', async (req, res) => {
  const question = String(req.body?.question || '').trim();
  if (!question) return res.status(400).json({ error: 'Please type a question.' });

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  const send = (event) => res.write(JSON.stringify(event) + '\n');

  try {
    await supervisor.run(question, send);
  } catch (err) {
    send({ type: 'error', message: err.message });
  }
  res.end();
});

app.listen(PORT, () => {
  console.log(`Crytonix top-up multi-agent UI running at http://localhost:${PORT}`);
  console.log(`Mode: ${MOCK_LLM ? 'mock (offline)' : 'Claude API'}`);
});
