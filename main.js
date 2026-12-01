/**
 * Crytonix AI Workshop - Multi-Agent System with Claude (Node.js): Mobile Top-up
 * Instructor / Author: Keerthivasan
 *
 * main.js - run the multi-agent team from the command line.
 *
 *   node main.js "Recharge 9876543210 with the ₹299 plan. Also refund TX1001"
 *   npm start      (default question)
 *   npm run demo   (three questions)
 *
 * Output is indented by agent, so you can SEE the supervisor hand work to
 * the specialists and get their answers back.
 */

import { supervisor } from './agents/supervisor.js';
import { MOCK_LLM } from './agent.js';

const ICON = { Supervisor: '🧭', 'Topup Agent': '📱', 'Refunds Agent': '💰' };

function printEvent(e) {
  const pad = '    '.repeat(e.depth);
  const who = `${ICON[e.agent] || '🤖'} ${e.agent}`;
  if (e.type === 'start' && e.depth > 0) console.log(`${pad}${who} ← task: "${e.task}"`);
  if (e.type === 'tool_call') {
    const isDelegation = e.name.startsWith('ask_');
    console.log(`${pad}${who} ${isDelegation ? '➜ delegates' : '🔧 calls'} ${e.name}${isDelegation ? '' : `(${JSON.stringify(e.input)})`}`);
  }
  if (e.type === 'tool_result' && !e.name.startsWith('ask_'))
    console.log(`${pad}${ICON[e.agent] || '🤖'}  ↳ ${e.name} → ${JSON.stringify(e.result)}`);
  if (e.type === 'final' && e.depth > 0) console.log(`${pad}${who} ✔ reports back: ${e.answer}\n`);
  if (e.type === 'stopped') console.log(`${pad}${who} ⚠ stopped (MAX_STEPS)`);
}

const question =
  process.argv.slice(2).join(' ') ||
  'Please recharge my number 98765324243210 with the ₹1099 plan. Also my top-up TX1001 failed but money was debited, please refund it.';

console.log(`\nMode: ${MOCK_LLM ? 'mock (offline)' : 'Claude API'}`);
console.log(`\n👤 Customer: ${question}\n`);

const started = Date.now();
supervisor
  .run(question, printEvent)
  .then((answer) => {
    console.log(`🧭 Supervisor → customer:\n${answer}\n`);
    console.log(`(done in ${((Date.now() - started) / 1000).toFixed(1)}s)`);
  })
  .catch((err) => {
    console.error('Failed:', err.message);
    process.exit(1);
  });
