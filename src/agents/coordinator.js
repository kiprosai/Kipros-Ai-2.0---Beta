/**
 * Kipros AI 2.0-Free — Multi-Agent Collaboration System
 * =======================================================
 * Autonomous agent framework with:
 *  - Agent roles (Planner, Coder, Reviewer, Researcher)
 *  - Task decomposition and execution
 *  - Agent-to-agent messaging
 *  - Autonomous task pipelines
 *  - Result aggregation
 *
 * Author: topr4kdev
 */

import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import { detectIntent } from '../core/brain.js';
import { CodingIntelligence } from '../coding/intelligence.js';

// ─── Agent Roles ────────────────────────────────────────────────
export const AGENT_ROLES = {
  PLANNER:    'planner',
  CODER:      'coder',
  REVIEWER:   'reviewer',
  RESEARCHER: 'researcher',
  EXECUTOR:   'executor',
  SUMMARIZER: 'summarizer',
};

// ─── Task Status ────────────────────────────────────────────────
export const TASK_STATUS = {
  PENDING:   'pending',
  RUNNING:   'running',
  DONE:      'done',
  FAILED:    'failed',
  CANCELLED: 'cancelled',
};

// ─── Message Types ──────────────────────────────────────────────
export const MSG = {
  TASK:    'task',
  RESULT:  'result',
  REQUEST: 'request',
  ERROR:   'error',
  STATUS:  'status',
};

// ─── Agent Message ──────────────────────────────────────────────
class AgentMessage {
  constructor({ from, to, type, content, taskId, metadata = {} }) {
    this.id       = randomUUID();
    this.from     = from;
    this.to       = to;
    this.type     = type;
    this.content  = content;
    this.taskId   = taskId;
    this.metadata = metadata;
    this.timestamp = Date.now();
  }
}

// ─── Task ───────────────────────────────────────────────────────
class Task {
  constructor({ id, title, description, assignee, priority = 5, dependencies = [] }) {
    this.id           = id || randomUUID();
    this.title        = title;
    this.description  = description;
    this.assignee     = assignee;
    this.priority     = priority;
    this.dependencies = dependencies;
    this.status       = TASK_STATUS.PENDING;
    this.result       = null;
    this.error        = null;
    this.createdAt    = Date.now();
    this.startedAt    = null;
    this.completedAt  = null;
    this.steps        = [];
  }

  addStep(step) {
    this.steps.push({ ...step, timestamp: Date.now() });
  }

  start() {
    this.status    = TASK_STATUS.RUNNING;
    this.startedAt = Date.now();
  }

  complete(result) {
    this.status      = TASK_STATUS.DONE;
    this.result      = result;
    this.completedAt = Date.now();
  }

  fail(error) {
    this.status      = TASK_STATUS.FAILED;
    this.error       = error;
    this.completedAt = Date.now();
  }

  get duration() {
    if (!this.startedAt) return 0;
    return (this.completedAt || Date.now()) - this.startedAt;
  }
}

// ─── Base Agent ──────────────────────────────────────────────────
export class Agent extends EventEmitter {
  constructor({ name, role, brain, capabilities = [] }) {
    super();
    this.id           = randomUUID();
    this.name         = name;
    this.role         = role;
    this.brain        = brain;
    this.capabilities = capabilities;
    this.inbox        = [];
    this.busy         = false;
    this.taskHistory  = [];
    this.coordinator  = null;
  }

  // Override in subclasses to handle tasks
  async handleTask(task) {
    throw new Error(`Agent ${this.name} must implement handleTask()`);
  }

  // Send a message to another agent through the coordinator
  send(to, type, content, taskId = null) {
    const msg = new AgentMessage({
      from: this.name, to, type, content, taskId,
    });
    this.coordinator?.routeMessage(msg);
    return msg;
  }

  // Receive a message
  receive(msg) {
    this.inbox.push(msg);
    this.emit('message', msg);
  }

  // Use the AI brain to generate text
  async think(prompt, sessionId = null) {
    if (!this.brain) return `[${this.name} thinking: ${prompt}]`;

    const sid = sessionId || `agent-${this.id}`;
    return await this.brain.respond(prompt, sid, {
      temperature: 0.7,
      maxTokens:   512,
    });
  }

  log(msg) {
    console.log(`[Agent:${this.name}] ${msg}`);
    this.emit('log', { agent: this.name, message: msg, timestamp: Date.now() });
  }
}

// ─── Planner Agent ──────────────────────────────────────────────
export class PlannerAgent extends Agent {
  constructor(brain) {
    super({
      name:         'Planner',
      role:         AGENT_ROLES.PLANNER,
      brain,
      capabilities: ['task-decomposition', 'prioritization', 'workflow-design'],
    });
  }

  async handleTask(task) {
    this.log(`Planning: ${task.title}`);
    task.start();

    task.addStep({ type: 'analysis', description: 'Analyzing task requirements' });

    // Detect the nature of the task
    const intent = detectIntent(task.description);
    task.addStep({ type: 'intent', description: `Intent detected: ${intent}` });

    // Build a plan
    const plan = await this._createPlan(task.description, intent);
    task.addStep({ type: 'plan', description: `Plan created: ${plan.steps.length} steps` });

    task.complete({ plan, intent });
    this.log(`Plan complete: ${plan.steps.length} steps`);
    return task;
  }

  async _createPlan(description, intent) {
    const isCode = intent.startsWith('code') || intent === 'roblox';

    if (isCode) {
      return {
        type: 'code',
        steps: [
          { agent: AGENT_ROLES.RESEARCHER, action: 'research',  description: 'Research requirements and patterns' },
          { agent: AGENT_ROLES.CODER,      action: 'implement', description: 'Write the implementation' },
          { agent: AGENT_ROLES.REVIEWER,   action: 'review',    description: 'Review code quality and bugs' },
          { agent: AGENT_ROLES.SUMMARIZER, action: 'summarize', description: 'Summarize the solution' },
        ],
      };
    }

    return {
      type: 'general',
      steps: [
        { agent: AGENT_ROLES.RESEARCHER, action: 'research',  description: 'Gather relevant information' },
        { agent: AGENT_ROLES.SUMMARIZER, action: 'summarize', description: 'Synthesize and present findings' },
      ],
    };
  }
}

// ─── Coder Agent ─────────────────────────────────────────────────
export class CoderAgent extends Agent {
  constructor(brain) {
    super({
      name:         'Coder',
      role:         AGENT_ROLES.CODER,
      brain,
      capabilities: ['javascript', 'lua', 'debugging', 'refactoring'],
    });
  }

  async handleTask(task) {
    this.log(`Coding task: ${task.title}`);
    task.start();

    const intent = detectIntent(task.description);
    task.addStep({ type: 'analysis', description: 'Analyzing coding requirements' });

    // Use coding intelligence for analysis
    const context = this._buildCodeContext(task.description, intent);

    const code = await this.think(
      `You are an expert programmer. ${context}\n\nTask: ${task.description}\n\nProvide a complete, working implementation with comments.`
    );

    task.addStep({ type: 'code_written', description: 'Implementation complete' });

    // Detect language and run static analysis
    const lang   = CodingIntelligence.detectLanguage(code);
    const bugs   = CodingIntelligence.detectBugs(code, lang);
    const struct = CodingIntelligence.parseCodeStructure(code, lang);

    task.addStep({
      type:        'analysis_done',
      description: `Language: ${lang}, Functions: ${struct.functions.length}, Issues: ${bugs.length}`,
    });

    task.complete({ code, language: lang, bugs, structure: struct });
    this.log(`Code complete (${lang}), ${bugs.length} issues found`);
    return task;
  }

  _buildCodeContext(description, intent) {
    if (intent === 'roblox' || /lua|roblox/i.test(description)) {
      return 'Focus on Roblox Lua scripting. Use modern Roblox APIs (task.wait, task.spawn), proper service references via GetService, and follow Roblox best practices.';
    }
    return 'Focus on modern JavaScript (ES2022+), clean code, proper error handling, and production-ready patterns.';
  }
}

// ─── Reviewer Agent ──────────────────────────────────────────────
export class ReviewerAgent extends Agent {
  constructor(brain) {
    super({
      name:         'Reviewer',
      role:         AGENT_ROLES.REVIEWER,
      brain,
      capabilities: ['code-review', 'security-audit', 'performance-review'],
    });
  }

  async handleTask(task) {
    this.log(`Reviewing: ${task.title}`);
    task.start();

    const { code, language, bugs } = task.context || {};

    if (!code) {
      task.complete({ review: 'No code to review', score: 0, suggestions: [] });
      return task;
    }

    task.addStep({ type: 'static_analysis', description: 'Running static analysis' });

    const refactors  = CodingIntelligence.suggestRefactoring(code, language || 'javascript');
    const explanation = CodingIntelligence.explainCode(code, language || 'javascript');

    task.addStep({ type: 'review_done', description: `${refactors.length} suggestions generated` });

    // Score the code
    const score = this._scoreCode(bugs || [], refactors);

    const review = await this.think(
      `You are a senior code reviewer. Review this ${language} code and provide feedback:\n\n\`\`\`${language}\n${code.slice(0, 2000)}\n\`\`\`\n\nStatic analysis found: ${bugs?.length || 0} issues, ${refactors.length} suggestions. Score: ${score}/10\n\nProvide concise, actionable review feedback.`
    );

    task.complete({ review, score, suggestions: refactors, bugs: bugs || [], explanation });
    this.log(`Review complete. Score: ${score}/10`);
    return task;
  }

  _scoreCode(bugs, refactors) {
    let score = 10;
    for (const b of bugs) {
      if (b.severity === 'error')   score -= 2;
      if (b.severity === 'warning') score -= 0.5;
    }
    score -= refactors.filter(r => r.type !== 'clean').length * 0.3;
    return Math.max(1, Math.min(10, Math.round(score * 10) / 10));
  }
}

// ─── Researcher Agent ────────────────────────────────────────────
export class ResearcherAgent extends Agent {
  constructor(brain) {
    super({
      name:         'Researcher',
      role:         AGENT_ROLES.RESEARCHER,
      brain,
      capabilities: ['knowledge-retrieval', 'fact-checking', 'summarization'],
    });
  }

  async handleTask(task) {
    this.log(`Researching: ${task.title}`);
    task.start();

    task.addStep({ type: 'kb_search', description: 'Searching knowledge base' });

    // Search knowledge base
    const rag     = this.brain?.rag;
    const results = rag ? rag.store.search(task.description, 5) : [];

    task.addStep({
      type:        'kb_results',
      description: `Found ${results.length} relevant documents`,
    });

    const contextText = results.length > 0
      ? results.map(r => r.text).join('\n\n')
      : '';

    const research = await this.think(
      `You are a research specialist. Research the following topic:\n\n${task.description}\n\n${contextText ? `Relevant context:\n${contextText}\n\n` : ''}Provide a comprehensive research summary with key points and insights.`
    );

    task.complete({ research, sources: results });
    this.log(`Research complete. Found ${results.length} sources`);
    return task;
  }
}

// ─── Summarizer Agent ────────────────────────────────────────────
export class SummarizerAgent extends Agent {
  constructor(brain) {
    super({
      name:         'Summarizer',
      role:         AGENT_ROLES.SUMMARIZER,
      brain,
      capabilities: ['synthesis', 'formatting', 'explanation'],
    });
  }

  async handleTask(task) {
    this.log(`Summarizing: ${task.title}`);
    task.start();

    const { inputs = [], originalRequest } = task.context || {};

    const combined = inputs.map(inp => {
      if (inp.code)     return `**Code:**\n\`\`\`${inp.language || ''}\n${inp.code}\n\`\`\``;
      if (inp.research) return `**Research:**\n${inp.research}`;
      if (inp.review)   return `**Review (${inp.score}/10):**\n${inp.review}`;
      return JSON.stringify(inp);
    }).join('\n\n');

    const summary = await this.think(
      `You are a synthesis specialist. The user asked: "${originalRequest}"\n\nHere are the results from multiple agents:\n\n${combined}\n\nSynthesize this into a clear, comprehensive, well-formatted final response for the user.`
    );

    task.complete({ summary });
    this.log('Summary complete');
    return task;
  }
}

// ─── Agent Coordinator ───────────────────────────────────────────
export class AgentCoordinator extends EventEmitter {
  constructor(brain) {
    super();
    this.brain  = brain;
    this.agents = new Map();
    this.tasks  = new Map();
    this.queue  = [];

    // Register default agents
    this._registerDefaults();
  }

  _registerDefaults() {
    const agents = [
      new PlannerAgent(this.brain),
      new CoderAgent(this.brain),
      new ReviewerAgent(this.brain),
      new ResearcherAgent(this.brain),
      new SummarizerAgent(this.brain),
    ];

    for (const agent of agents) {
      agent.coordinator = this;
      this.agents.set(agent.role, agent);

      agent.on('log', (entry) => this.emit('agentLog', entry));
    }

    console.log(`[Coordinator] Registered ${agents.length} agents`);
  }

  registerAgent(agent) {
    agent.coordinator = this;
    this.agents.set(agent.role, agent);
    agent.on('log', (entry) => this.emit('agentLog', entry));
  }

  routeMessage(msg) {
    const target = this.agents.get(msg.to);
    if (target) {
      target.receive(msg);
    } else {
      console.warn(`[Coordinator] No agent found for role: ${msg.to}`);
    }
  }

  /**
   * Execute a multi-agent task pipeline.
   * Returns the final result.
   */
  async execute(userRequest, options = {}) {
    const executionId = randomUUID();
    const startTime   = Date.now();
    const log         = [];
    const addLog      = (msg) => {
      log.push({ timestamp: Date.now(), message: msg });
      this.emit('progress', { executionId, message: msg });
    };

    addLog(`Starting multi-agent execution: "${userRequest.slice(0, 60)}..."`);

    // Step 1: Plan
    addLog('→ Planner: analyzing task...');
    const planTask = new Task({
      title:       'Plan execution',
      description: userRequest,
      assignee:    AGENT_ROLES.PLANNER,
    });

    const planner = this.agents.get(AGENT_ROLES.PLANNER);
    await planner.handleTask(planTask);
    const { plan, intent } = planTask.result;

    addLog(`→ Plan: ${plan.steps.length} steps, intent: ${intent}`);

    // Step 2: Execute plan steps
    const stepResults = [];
    let prevResult    = null;

    for (const step of plan.steps) {
      const agent = this.agents.get(step.agent);
      if (!agent) {
        addLog(`⚠ No agent for role: ${step.agent}`);
        continue;
      }

      addLog(`→ ${agent.name}: ${step.action}...`);

      const task = new Task({
        title:       step.description,
        description: userRequest,
        assignee:    step.agent,
      });

      // Pass context from previous steps
      task.context = {
        originalRequest: userRequest,
        intent,
        ...(prevResult || {}),
        inputs: stepResults,
      };

      try {
        await agent.handleTask(task);
        stepResults.push(task.result);
        prevResult = task.result;
        addLog(`✓ ${agent.name} complete`);
      } catch (err) {
        addLog(`✗ ${agent.name} failed: ${err.message}`);
      }
    }

    // Step 3: Extract final result
    const finalResult = stepResults[stepResults.length - 1] || {};
    const output = finalResult.summary ||
                   finalResult.code ||
                   finalResult.research ||
                   JSON.stringify(finalResult, null, 2);

    const duration = Date.now() - startTime;
    addLog(`✅ Execution complete in ${(duration/1000).toFixed(1)}s`);

    this.tasks.set(executionId, {
      id: executionId, userRequest, plan, stepResults, output, log, duration,
    });

    return {
      executionId,
      output,
      plan,
      steps:    plan.steps.length,
      duration,
      log,
    };
  }

  /**
   * Get execution details.
   */
  getExecution(id) {
    return this.tasks.get(id);
  }

  /**
   * List all agents.
   */
  listAgents() {
    return [...this.agents.values()].map(a => ({
      id:           a.id,
      name:         a.name,
      role:         a.role,
      busy:         a.busy,
      capabilities: a.capabilities,
    }));
  }
}

// ─── Singleton ───────────────────────────────────────────────────
let _coordinator = null;

export function getCoordinator(brain) {
  if (!_coordinator) _coordinator = new AgentCoordinator(brain);
  return _coordinator;
}
