/**
 * Crytonix AI Workshop - Multi-Agent System with Claude (Node.js): Mobile Top-up
 * Instructor / Author: Keerthivasan
 *
 * The Supervisor (orchestrator) agent.
 * Job: understand the customer, split the request into tasks, delegate each
 * task to the right specialist, then write ONE reply to the customer.
 *
 * Its "tools" are the other agents (wrapped with agentAsTool).
 * It never touches account or transaction data itself.
 */

import { Agent, agentAsTool, mockToolCalls, mockAnswer, mockSeen } from '../agent.js';
import { topupAgent } from './topup-agent.js';
import { refundsAgent } from './refunds-agent.js';

const tools = [
  agentAsTool(
    topupAgent,
    'ask_topup_agent',
    'Delegate a balance, plan or recharge request to the Top-up specialist. Include the mobile number and the plan or amount.'
  ),
  agentAsTool(
    refundsAgent,
    'ask_refunds_agent',
    'Delegate a refund request for a failed top-up to the Refunds specialist. Include the transaction ID and the reason.'
  ),
];

// Offline stand-in for Claude: split the message and route each part
function mock(messages) {
  const question = messages[0].content;
  const seen = mockSeen(messages);
  const answers = [...(seen.ask_topup_agent || []), ...(seen.ask_refunds_agent || [])];

  if (answers.length) {
    return mockAnswer('Thanks for contacting Crytonix Mobile! Here is an update:\n' + answers.map((a) => `- ${a.answer}`).join('\n'));
  }

  // One clause per mobile number or transaction ID
  const clauses = question
    .split(/(?<=[.?!])\s+|\balso\b/i)
    .filter((c) => /\b\d{10}\b|\bTX\d{4}\b/i.test(c));
  if (!clauses.length) {
    return mockAnswer('Please share your 10-digit mobile number, or the transaction ID (for example TX1001) for a refund.');
  }

  const calls = clauses.map((clause) => {
    const txn = (clause.match(/\bTX\d{4}\b/i) || [])[0];
    return txn
      ? ['ask_refunds_agent', { task: `Customer asks for a refund of transaction ${txn.toUpperCase()}. Their words: ${clause.trim()}` }]
      : ['ask_topup_agent', { task: `Customer request: ${clause.trim()}` }];
  });
  return mockToolCalls(...calls); // several delegations in ONE step → they run in parallel
}

export const supervisor = new Agent({
  name: 'Supervisor',
  model: process.env.SUPERVISOR_MODEL || 'claude-sonnet-5-5',
  system: `You are the Supervisor of the Crytonix Mobile support team.
You do not look up data yourself. You have two specialists:
- ask_topup_agent: prepaid balance, plans and recharges (needs the mobile number)
- ask_refunds_agent: refunds for failed top-ups (needs the transaction ID)
Break the customer's message into separate tasks and delegate each one with a clear, self-contained task.
If tasks are independent, delegate them in the same step so they run in parallel.
When all specialists have answered, write ONE short, friendly reply to the customer. Amounts are in INR.`,
  tools,
  mock,
});
