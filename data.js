/**
 * Crytonix AI Workshop - Multi-Agent System with Claude (Node.js): Mobile Top-up
 * Instructor / Author: Keerthivasan
 *
 * data.js - fake telecom data shared by the specialist agents
 * (stands in for a real billing system or API).
 */

export const ACCOUNTS = {
  9876543210: { name: 'Priya', talktimeBalance: 45, plan: 'P199', validityDaysLeft: 2 },
  9123456780: { name: 'Rahul', talktimeBalance: 0, plan: null, validityDaysLeft: 0 },
};

export const PLANS = {
  P199: { price: 199, data: '1.5 GB/day', calls: 'Unlimited', validityDays: 28 },
  P299: { price: 299, data: '2 GB/day', calls: 'Unlimited', validityDays: 28 },
  P599: { price: 599, data: '2 GB/day', calls: 'Unlimited', validityDays: 84 },
  T100: { price: 100, data: 'None', calls: '₹81.75 talktime', validityDays: 0 },
};

export const TRANSACTIONS = {
  TX1001: { mobile: '9876543210', plan: 'P299', amount: 299, status: 'failed', moneyDebited: true, daysAgo: 1 },
  TX1002: { mobile: '9876543210', plan: 'P199', amount: 199, status: 'success', moneyDebited: true, daysAgo: 26 },
  TX1003: { mobile: '9123456780', plan: 'P599', amount: 599, status: 'failed', moneyDebited: true, daysAgo: 12 },
};

export const REFUND_POLICY = {
  windowDays: 7,
  rules: [
    'Only FAILED top-ups where money was debited can be refunded.',
    'Refund must be requested within 7 days of the transaction.',
    'Successful top-ups are not refundable.',
    'Refunds go back to the original payment method in 3-5 working days.',
  ],
};

export function findAccount(mobile) {
  const m = String(mobile || '').replace(/\D/g, '');
  return ACCOUNTS[m] ? { mobile: m, ...ACCOUNTS[m] } : { error: `No account found for mobile ${mobile}` };
}

export function findTransaction(txnId) {
  const id = String(txnId || '').toUpperCase();
  return TRANSACTIONS[id] ? { txn_id: id, ...TRANSACTIONS[id] } : { error: `No transaction found with ID ${txnId}` };
}
