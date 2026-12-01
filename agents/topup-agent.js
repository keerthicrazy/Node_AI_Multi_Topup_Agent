/**
 * Crytonix AI Workshop - Multi-Agent System with Claude (Node.js): Mobile Top-up
 * Instructor / Author: Keerthivasan
 *
 * Specialist 1: Topup Agent
 * Job: account balance, plans, and recharging a mobile number. Nothing else.
 * Tools: get_account, get_topup_plans, do_topup
 */

import fs from 'node:fs';
import { Agent, mockToolCalls, mockAnswer, mockSeen } from '../agent.js';
import { findAccount, PLANS } from '../data.js';

const tools = [
  {
    definition: {
      name: 'get_account',
      description: 'Look up a prepaid account by 10-digit mobile number. Returns name, talktime balance (INR), current plan and validity left.',
      input_schema: {
        type: 'object',
        properties: { mobile: { type: 'string', description: '10-digit mobile number' } },
        required: ['mobile'],
      },
    },
    run: ({ mobile }) => findAccount(mobile),
  },
  {
    definition: {
      name: 'get_topup_plans',
      description: 'List available top-up plans with plan ID, price (INR), data, calls and validity.',
      input_schema: { type: 'object', properties: {} },
    },
    run: () => PLANS,
  },
  {
    definition: {
      name: 'do_topup',
      description:
        'Recharge a mobile number with a plan. Only call after checking the account exists and the plan ID is valid. ' +
        'The customer must have clearly asked for this recharge.',
      input_schema: {
        type: 'object',
        properties: {
          mobile: { type: 'string' },
          plan_id: { type: 'string', description: 'Plan ID from get_topup_plans, e.g. P299' },
        },
        required: ['mobile', 'plan_id'],
      },
    },
    run: ({ mobile, plan_id }) => {
      // Validate in code: never trust the LLM alone with a money action
      const account = findAccount(mobile);
      if (account.error) return account;
      const plan = PLANS[String(plan_id).toUpperCase()];
      if (!plan) return { error: `Unknown plan ${plan_id}` };

      const txn = {
        txn_id: 'TX' + Date.now().toString().slice(-6),
        mobile: account.mobile,
        plan_id: String(plan_id).toUpperCase(),
        amount: plan.price,
        status: 'success',
        created_at: new Date().toISOString(),
      };
      fs.appendFileSync('topups.jsonl', JSON.stringify(txn) + '\n');
      return { success: true, ...txn, new_validity_days: plan.validityDays || account.validityDaysLeft };
    },
  },
];

// Offline stand-in for Claude: account (+ plans) → (top-up) → answer
function mock(messages) {
  const task = messages[0].content;
  const mobile = (task.match(/\b\d{10}\b/) || [])[0];
  const wantsTopup = /recharge|top.?up|topup/i.test(task);
  const price = Number((task.match(/(?:₹|rs\.?\s?|inr\s?)(\d{2,4})|\b(\d{3})\s*plan/i) || []).slice(1).find(Boolean));
  const planIdInText = (task.match(/\b[PT]\d{3}\b/i) || [])[0];
  const seen = mockSeen(messages);

  if (!mobile) return mockAnswer('I need the 10-digit mobile number.');
  // Step 1: look up the account and the plans together (parallel tool calls)
  if (!seen.get_account) return mockToolCalls(['get_account', { mobile }], ['get_topup_plans', {}]);

  const acc = seen.get_account[0];
  const plans = seen.get_topup_plans[0];
  if (acc.error) return mockAnswer(`No account found for ${mobile}.`);

  if (!wantsTopup) {
    return mockAnswer(
      `${acc.name} (${acc.mobile}) has ₹${acc.talktimeBalance} talktime on plan ${acc.plan || 'none'}, ` +
        `${acc.validityDaysLeft} day(s) validity left.`
    );
  }

  const planId =
    planIdInText?.toUpperCase() || Object.keys(plans).find((id) => plans[id].price === price);
  if (!planId || !plans[planId]) {
    return mockAnswer(`Plan not clear. Available: ${Object.entries(plans).map(([id, p]) => `${id} ₹${p.price}`).join(', ')}.`);
  }
  if (!seen.do_topup) return mockToolCalls(['do_topup', { mobile: acc.mobile, plan_id: planId }]);

  const t = seen.do_topup[0];
  if (t.error) return mockAnswer(`Top-up failed: ${t.error}`);
  const p = plans[planId];
  return mockAnswer(`Recharged ${acc.mobile} with ${planId} (₹${p.price}, ${p.data}, ${p.validityDays} days). Transaction ${t.txn_id}.`);
}

export const topupAgent = new Agent({
  name: 'Topup Agent',
  model: process.env.WORKER_MODEL || 'claude-haiku-5-5',
  system: `You are the Top-up specialist at Crytonix Mobile.
You ONLY handle prepaid balance, plan questions and recharges.
Always check the account with get_account. Use get_topup_plans to map a price or plan name to a plan ID.
Only call do_topup if the task clearly asks for a recharge.
Reply in 1-2 factual sentences for the supervisor (not the customer), including any transaction ID.`,
  tools,
  mock,
});
