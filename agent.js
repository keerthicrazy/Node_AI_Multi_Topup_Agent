/**
 * Crytonix AI Workshop - Multi-Agent System with Claude (Node.js): Mobile Top-up
 * Instructor / Author: Keerthivasan
 *
 * agent.js - ONE reusable Agent class.
 *
 * Every agent in this project (supervisor and specialists) is the SAME
 * Think → Act → Observe loop from the single-agent class. They differ only in:
 *   - name and model
 *   - system prompt (its job)
 *   - tools (what it is allowed to do)
 *
 * The key multi-agent trick is agentAsTool(): it wraps a whole agent so that
 * another agent can call it like any other tool.
 */

import dotenv from 'dotenv';
dotenv.config({ quiet: true });

export const MOCK_LLM = (process.env.MOCK_LLM || 'false').toLowerCase() === 'true';
const MOCK_DELAY_MS = Number(process.env.MOCK_DELAY_MS || 0); // slows the mock so the UI animates
const MAX_STEPS = 8; // guardrail per agent
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let runCounter = 0;

let client; // one shared Anthropic client
async function getClient() {
  if (!client) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    client = new Anthropic(); // reads ANTHROPIC_API_KEY
  }
  return client;
}

export class Agent {
  /**
   * @param {object}   cfg
   * @param {string}   cfg.name    e.g. "Topup Agent"
   * @param {string}   cfg.model   Claude model ID
   * @param {string}   cfg.system  the agent's job description
   * @param {Array}    cfg.tools   [{ definition, run(input, ctx) }]
   * @param {Function} cfg.mock    offline stand-in for Claude (MOCK_LLM=true)
   */
  constructor({ name, model, system, tools = [], mock }) {

    console.log("Create Agent :: "+name);

    Object.assign(this, { name, model, system, tools, mock });
  }

  // Ask Claude (or the mock) for the next step
  async think(messages) {

    // console.log("LLM API Call :: messages "+JSON.stringify(messages));

    if (MOCK_LLM) {
      if (MOCK_DELAY_MS) await sleep(MOCK_DELAY_MS);
      return this.mock(messages);
    }
    const anthropic = await getClient();
    return anthropic.messages.create({
      model: this.model,
      max_tokens: 1024,
      system: this.system,
      messages,
      ...(this.tools.length && { tools: this.tools.map((t) => t.definition) }),
    });
  }

  /**
   * Run this agent on one task. Returns the agent's final text answer.
   * onEvent reports every step; depth = how deep in the agent tree we are;
   * parent = { runId, callId } of the agent + tool call that delegated to us.
   */
  async run(task, onEvent = () => {}, depth = 0, parent = null) {
    const runId = `run_${++runCounter}`; // unique per run, so a UI can tell parallel runs apart
    const emit = (e) =>
      onEvent({ agent: this.name, depth, runId, parentRunId: parent?.runId, parentCallId: parent?.callId, ...e });

    console.log("Agent Name :: "+ this.name + " :: Task :: "+ task);

    const messages = [{ role: 'user', content: task }];
    emit({ type: 'start', task, model: MOCK_LLM ? 'mock' : this.model });

    for (let step = 1; step <= MAX_STEPS; step++) {
      // THINK
      emit({ type: 'thinking', step });
      const response = await this.think(messages);
      messages.push({ role: 'assistant', content: response.content });

      // console.log(" LLM Response :: "+ JSON.stringify(response));

      // DONE?
      if (response.stop_reason !== 'tool_use') {
        const answer = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
        emit({ type: 'final', step, answer });
        return answer;
      }

      // ACT - Claude may ask for several tools at once; run them in parallel
      const calls = response.content.filter((b) => b.type === 'tool_use');
      const toolResults = await Promise.all(
        calls.map(async (call) => {
          emit({ type: 'tool_call', step, callId: call.id, name: call.name, input: call.input });
          const tool = this.tools.find((t) => t.definition.name === call.name);
          const ctx = { onEvent, depth: depth + 1, parent: { runId, callId: call.id } };
          let result;
          try {
            result = tool ? await tool.run(call.input, ctx) : { error: `Unknown tool ${call.name}` };
          } catch (err) {
            result = { error: err.message };
          }
          emit({ type: 'tool_result', step, callId: call.id, name: call.name, result });

          // console.log("Agent Name :: "+call.name+" :: Tool Result :: "+JSON.stringify(result));
          return {
            type: 'tool_result',
            tool_use_id: call.id,
            content: JSON.stringify(result),
            is_error: Boolean(result?.error),
          };
        })
      );

      // OBSERVE
      messages.push({ role: 'user', content: toolResults });
    }

    emit({ type: 'stopped', step: MAX_STEPS });
    return `${this.name} stopped after ${MAX_STEPS} steps without an answer.`;
  }
}

/**
 * Wrap an agent so another agent can call it as a tool.
 * The calling agent only sees a tool with a "task" input; inside, a whole
 * agent loop runs and its final answer comes back as the tool result.
 */
export function agentAsTool(agent, toolName, description) {
  return {
    definition: {
      name: toolName,
      description,
      input_schema: {
        type: 'object',
        properties: { task: { type: 'string', description: 'A clear, self-contained task for this agent' } },
        required: ['task'],
      },
    },
    run: async ({ task }, { onEvent, depth, parent }) => ({
      agent: agent.name,
      answer: await agent.run(task, onEvent, depth, parent),
    }),
  };
}

// ------------------------------------------------------------------
// Helpers for the offline mocks (same response shape as the real API)
// ------------------------------------------------------------------
let mockId = 0;
export const mockToolCalls = (...calls) => ({
  stop_reason: 'tool_use',
  content: calls.map(([name, input]) => ({ type: 'tool_use', id: `mock_${++mockId}`, name, input })),
});
export const mockAnswer = (text) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });

// Collect tool results so far as { toolName: [result, ...] }
export function mockSeen(messages) {
  const nameById = {};
  const seen = {};
  for (const m of messages) {
    if (!Array.isArray(m.content)) continue;
    for (const b of m.content) {
      if (b.type === 'tool_use') nameById[b.id] = b.name;
      if (b.type === 'tool_result') (seen[nameById[b.tool_use_id]] ||= []).push(JSON.parse(b.content));
    }
  }
  return seen;
}
