# Multi-Agent System with Claude (Node.js): Mobile Top-up

**Crytonix AI Workshop** · Instructor / Author: **Keerthivasan**

The same **supervisor + specialists** architecture as `ai_multi_agent_claude_node`, applied to
a new domain: **Crytonix Mobile prepaid support**. A Supervisor agent reads the customer's
message, splits it into tasks, and delegates to a **Topup Agent** and a **Refunds Agent**.

> Teaching point: only the specialists, their tools and the data changed.
> `agent.js` (the Agent class and `agentAsTool`), `server.js` and the UI are reused as-is.

![Architecture](architecture.png)

---

## The agents

| Agent | Model | Job | Tools |
|---|---|---|---|
| 🧭 Supervisor | `claude-sonnet-5-5` | Split, delegate, write the reply | `ask_topup_agent`, `ask_refunds_agent` (the other agents) |
| 📱 Topup Agent | `claude-haiku-5-5` | Balance, plans and recharges | `get_account`, `get_topup_plans`, `do_topup` |
| 💰 Refunds Agent | `claude-haiku-5-5` | Refunds for failed top-ups | `get_transaction`, `get_refund_policy`, `create_refund_ticket` |

## Sample data (`data.js`)

| Mobile | Name | Talktime | Plan | Validity left |
|---|---|---|---|---|
| 9876543210 | Priya | ₹45 | P199 | 2 days |
| 9123456780 | Rahul | ₹0 | none | 0 days |

| Plan | Price | Data | Validity |
|---|---|---|---|
| P199 | ₹199 | 1.5 GB/day | 28 days |
| P299 | ₹299 | 2 GB/day | 28 days |
| P599 | ₹599 | 2 GB/day | 84 days |
| T100 | ₹100 | Talktime ₹81.75 | none |

| Transaction | Mobile | Amount | Status | Age | Refundable? |
|---|---|---|---|---|---|
| TX1001 | 9876543210 | ₹299 | failed, money debited | 1 day | Yes |
| TX1002 | 9876543210 | ₹199 | success | 26 days | No (successful) |
| TX1003 | 9123456780 | ₹599 | failed, money debited | 12 days | No (outside 7 days) |

**Refund policy:** only failed top-ups where money was debited, within 7 days.

## Files

| File | What it shows |
|---|---|
| `agent.js` | Reused: one `Agent` class (Think → Act → Observe) + `agentAsTool()` |
| `agents/supervisor.js` | The orchestrator; its tools are the two specialists |
| `agents/topup-agent.js` | Specialist 1: balance, plans, recharge |
| `agents/refunds-agent.js` | Specialist 2: refunds for failed top-ups |
| `data.js` | Fake accounts, plans, transactions and refund policy |
| `main.js` | Terminal run, indented by agent |
| `server.js` + `public/index.html` | Web UI: chat + the team at work |

## Run it

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env
# add your ANTHROPIC_API_KEY  (or set MOCK_LLM=true to run offline)

npm run ui                  # web UI → open http://localhost:3000
npm start                   # default question (terminal)
npm run demo                # 3 questions (terminal)
```

### Try these questions

| Question | What happens |
|---|---|
| Please recharge my number 9876543210 with the ₹299 plan. Also my top-up TX1001 failed but money was debited, please refund it. | Both specialists **in parallel**: recharge done + refund ticket raised |
| What is the balance on 9123456780? | Topup Agent only, no recharge |
| Refund my top-up TX1003, it failed. | Refunds Agent: refused, outside the 7-day window |
| Refund TX1002 please. | Refunds Agent: refused, successful top-ups are not refundable |

### Web UI

![Web UI](ui_screenshot.png)

## Safety points to discuss

1. **Money actions are validated in code.** `do_topup` checks the account and plan; `create_refund_ticket`
   re-checks the policy. Never rely on the LLM alone to enforce rules.
2. **Least privilege.** The Topup Agent cannot raise refunds; the Refunds Agent cannot recharge.
3. **In production**, `do_topup` would need customer confirmation and a real payment step before it runs.

## Class exercises

1. Add a confirmation step: the Topup Agent must ask "Recharge 9876543210 with P299 for ₹299?" before `do_topup`.
2. Add a **Plans Advisor Agent** that recommends a plan from the customer's data usage.
3. Ask "Recharge 9876543210 and refund TX1001" in one sentence. Does the Supervisor still split it correctly with real Claude?

---
*Crytonix AI Workshop · Instructor / Author: Keerthivasan*
