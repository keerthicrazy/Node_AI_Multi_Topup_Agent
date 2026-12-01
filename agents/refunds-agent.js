/**
 * Crytonix AI Workshop - Multi-Agent System with Claude (Node.js): Mobile Top-up
 * Instructor / Author: Keerthivasan
 *
 * Specialist 2: Refunds Agent
 * Job: refunds for failed top-ups. Nothing else.
 * Tools: get_transaction, get_refund_policy, create_refund_ticket
 */

import fs from 'node:fs';
import { Agent, mockToolCalls, mockAnswer, mockSeen } from '../agent.js';
import { findTransaction, REFUND_POLICY } from '../data.js';

const tools = [
  {
    definition: {
      name: 'get_transaction',
      description: 'Look up a top-up transaction by ID (e.g. TX1001). Returns mobile, plan, amount, status, whether money was debited, and age in days.',
      input_schema: {
        type: 'object',
        properties: { txn_id: { type: 'string' } },
        required: ['txn_id'],
      },
    },
    run: ({ txn_id }) => findTransaction(txn_id),
  },
  {
    definition: {
      name: 'get_refund_policy',
      description: 'Returns the top-up refund policy. Always check it before deciding.',
      input_schema: { type: 'object', properties: {} },
    },
    run: () => REFUND_POLICY,
  },
  {
    definition: {
      name: 'create_refund_ticket',
      description: 'Raise a refund ticket. Only call this when the transaction is eligible under the policy.',
      input_schema: {
        type: 'object',
        properties: {
          txn_id: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['txn_id', 'reason'],
      },
    },
    run: ({ txn_id, reason }) => {
      // Validate in code as well: only failed + debited transactions inside the window
      const t = findTransaction(txn_id);
      if (t.error) return t;
      if (t.status !== 'failed' || !t.moneyDebited || t.daysAgo > REFUND_POLICY.windowDays) {
        return { error: `Transaction ${t.txn_id} is not eligible for a refund under the policy.` };
      }
      const ticket = { ticket_id: 'R' + Date.now().toString().slice(-6), txn_id: t.txn_id, amount: t.amount, reason, created_at: new Date().toISOString() };
      fs.appendFileSync('refund_tickets.jsonl', JSON.stringify(ticket) + '\n');
      return { success: true, ...ticket };
    },
  },
];

// Offline stand-in for Claude: transaction + policy → (ticket) → answer
function mock(messages) {
  const task = messages[0].content;
  const txnId = (task.match(/\bTX\d{4}\b/i) || [])[0];
  const seen = mockSeen(messages);

  if (!txnId) return mockAnswer('I need the transaction ID (for example TX1001) to check the refund.');
  if (!seen.get_transaction) return mockToolCalls(['get_transaction', { txn_id: txnId }], ['get_refund_policy', {}]);

  const t = seen.get_transaction[0];
  const policy = seen.get_refund_policy[0];
  if (t.error) return mockAnswer(`Transaction ${txnId.toUpperCase()} was not found.`);
  if (t.status === 'success') return mockAnswer(`Not eligible: ${t.txn_id} was a successful top-up, and successful top-ups are not refundable.`);
  if (!t.moneyDebited) return mockAnswer(`No refund needed: money was not debited for ${t.txn_id}.`);
  if (t.daysAgo > policy.windowDays)
    return mockAnswer(`Not eligible: ${t.txn_id} was ${t.daysAgo} days ago, outside the ${policy.windowDays}-day refund window.`);
  if (!seen.create_refund_ticket)
    return mockToolCalls(['create_refund_ticket', { txn_id: t.txn_id, reason: 'Top-up failed but money was debited' }]);

  const r = seen.create_refund_ticket[0];
  if (r.error) return mockAnswer(r.error);
  return mockAnswer(`Eligible: refund ticket ${r.ticket_id} raised for ${t.txn_id} (₹${t.amount}); money returns in 3-5 working days.`);
}

export const refundsAgent = new Agent({
  name: 'Refunds Agent',
  model: process.env.WORKER_MODEL || 'claude-haiku-5-5',
  system: `You are the Refunds specialist at Crytonix Mobile.
You ONLY handle refunds for top-up transactions.
Check the transaction and the refund policy before deciding. If eligible, create a refund ticket.
Reply in 1-2 factual sentences for the supervisor (not the customer), including any ticket ID.`,
  tools,
  mock,
});
