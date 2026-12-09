/**
 * @typedef {{ name: string, count: number }} Ranked
 * @typedef {{
 *   year: number,
 *   firstActivity: string | null,
 *   lastActivity: string | null,
 *   prompts: { total: number, words: number, fromPhone: number },
 *   agentMessages: number,
 *   threads: { byYou: number, byAgents: number, subagents: number, withPullRequests: number },
 *   runs: { total: number, agentHours: number, longest: { minutes: number, title: string } | null },
 *   models: Ranked[],
 *   efforts: Ranked[],
 *   providers: Ranked[],
 *   tools: { commands: number, fileEdits: number, filesTouched: number, webSearches: number, fileSearches: number, reads: number, subagents: number, compactions: number },
 *   topCommands: Ranked[],
 *   topTools: Ranked[],
 *   languages: Ranked[],
 *   projects: Ranked[],
 *   hours: number[],
 *   weekdays: number[],
 *   activeDays: number,
 *   longestStreak: { days: number, start: string, end: string } | null,
 *   busiestDay: { date: string, runs: number } | null,
 *   biggestContext: number,
 *   overloaded: number,
 *   usageLimits: number,
 *   interrupts: number,
 *   archetype: { name: string, line: string },
 *   clock: { name: string, line: string, night: boolean },
 * }} Wrapped
 *
 * One database's activity in a common shape, so V1 and V2 history merge by concatenation.
 * @typedef {{
 *   prompts: { at: string, words: number, source: string | null }[],
 *   agentMessages: number,
 *   threads: { byAgent: boolean, subagent: boolean, pullRequest: boolean }[],
 *   runs: { title: string, project: string, provider: string | null, model: string | null, effort: string | null, requestedAt: string, startedAt: string | null, completedAt: string | null }[],
 *   commands: string[],
 *   files: string[],
 *   tools: Map<string, number>,
 *   counts: { commands: number, fileEdits: number, webSearches: number, fileSearches: number, reads: number, subagents: number, compactions: number, interrupts: number, overloaded: number, usageLimits: number },
 *   biggestContext: number,
 * }} Activity
 */

const LANGUAGES = {
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", cts: "TypeScript",
  js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  py: "Python", ipynb: "Python", rs: "Rust", go: "Go", swift: "Swift", kt: "Kotlin",
  java: "Java", rb: "Ruby", php: "PHP", c: "C", h: "C", cc: "C++", cpp: "C++", hpp: "C++",
  cs: "C#", m: "Objective-C", lua: "Lua", zig: "Zig", ex: "Elixir", exs: "Elixir",
  md: "Markdown", mdx: "Markdown", tex: "LaTeX", html: "HTML", css: "CSS", scss: "CSS",
  json: "JSON", yml: "YAML", yaml: "YAML", toml: "TOML", sql: "SQL", sh: "Shell",
  bash: "Shell", zsh: "Shell", vue: "Vue", svelte: "Svelte", dart: "Dart", r: "R",
  jl: "Julia", nix: "Nix", txt: "Text", csv: "CSV", tsv: "CSV",
};

const SKIPPED_COMMANDS = new Set([
  "cd", "export", "set", "source", ".", "echo", "printf", "sleep", "true", "false",
  "done", "fi", "esac", "}", ")", "exit", "unset", "local", "for", "case", "wait",
]);
const COMMAND_PREFIXES = new Set([
  "sudo", "time", "nohup", "env", "command", "exec", "then", "do", "else", "elif",
  "if", "while", "until", "!", "{", "(",
]);

/** First meaningful program name in a shell command line, e.g. `cd x && pnpm test` -> `pnpm`. */
export function commandName(line) {
  for (const segment of line.split(/&&|\|\||;|\n|\|/)) {
    const tokens = segment.trim().split(/\s+/).filter(Boolean);
    while (tokens.length > 0) {
      const head = tokens[0];
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(head) || COMMAND_PREFIXES.has(head)) tokens.shift();
      else if (head === "timeout") tokens.splice(0, 2);
      else break;
    }
    const program = tokens[0]?.replace(/^["'(]+|["')]+$/g, "").split("/").pop();
    if (!program || SKIPPED_COMMANDS.has(program) || !/^[\w.+-]+$/.test(program)) continue;
    return program;
  }
  return null;
}

const words = (text) => text?.split(/\s+/).filter(Boolean).length ?? 0;
const localDay = (iso) => new Date(iso).toLocaleDateString("en-CA");
const prettyTool = (name) => name.replace(/^mcp__[^_]+(?:_[^_]+)*?__/, "").replace(/^t3_/, "");

function rank(counts, limit = 10) {
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function tally(values) {
  const counts = new Map();
  for (const value of values) if (value != null) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

function longestStreak(days) {
  const sorted = [...days].sort();
  let best = null;
  let start = sorted[0];
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[i + 1];
    if (next && Date.parse(next) - Date.parse(sorted[i]) === 86_400_000) continue;
    const length = Math.round((Date.parse(sorted[i]) - Date.parse(start)) / 86_400_000) + 1;
    if (!best || length > best.days) best = { days: length, start, end: sorted[i] };
    start = next;
  }
  return best;
}

function clockPersona(hours) {
  const total = Math.max(1, hours.reduce((a, b) => a + b, 0));
  const share = (range) => range.reduce((sum, h) => sum + hours[h], 0) / total;
  const night = share([22, 23, 0, 1, 2, 3, 4]);
  const morning = share([5, 6, 7, 8, 9]);
  if (night >= 0.3) return { name: "Night Owl", night: true, line: `${Math.round(night * 100)}% of your prompts came after 10 PM.` };
  if (morning >= 0.25) return { name: "Early Bird", night: false, line: `${Math.round(morning * 100)}% of your prompts came before 10 AM.` };
  return { name: "Day Shifter", night: false, line: "You kept your agents on business hours." };
}

function archetype({ runs, tools, threads }) {
  const per = Math.max(1, runs.total);
  const [best] = [
    { name: "The Conductor", line: "You ran agents that ran agents.", score: ((tools.subagents + threads.byAgents) / per) * 3 },
    { name: "The Operator", line: "Your agents lived in the terminal.", score: tools.commands / per / 15 },
    { name: "The Researcher", line: "You sent your agents to read the internet.", score: tools.webSearches / per / 1.5 },
    { name: "The Builder", line: "You came here to change files.", score: tools.fileEdits / per / 1.5 },
  ].sort((a, b) => b.score - a.score);
  return best.score > 0 ? { name: best.name, line: best.line } : { name: "The Explorer", line: "You are just getting started." };
}

const yearRange = (year) => [new Date(year, 0, 1).toISOString(), new Date(year + 1, 0, 1).toISOString()];

const hasColumn = (db, table, column) => db.prepare(`SELECT 1 FROM pragma_table_info('${table}') WHERE name = ?`).get(column) != null;

/** The moment V2 copied the V1 threads and messages. V1 rows after it are not in V2. */
export function v2ImportedAt(db) {
  return db.prepare("SELECT MIN(shell_imported_at) AS at FROM orchestration_v2_legacy_imports").get()?.at ?? null;
}

/** @returns {Activity} */
export function readV2(db, year) {
  const [lo, hi] = yearRange(year);
  const all = (sql) => db.prepare(sql).all(lo, hi);

  const threads = all(`
    SELECT json_extract(payload_json, '$.createdBy') AS created_by,
      json_extract(payload_json, '$.lineage.relationshipToParent') AS relationship,
      COALESCE(json_array_length(payload_json, '$.pullRequests'), 0) AS pull_requests
    FROM orchestration_v2_projection_threads
    WHERE created_at >= ? AND created_at < ?`);

  const messages = all(`
    SELECT role, created_at,
      json_extract(payload_json, '$.createdBy') AS created_by,
      json_extract(payload_json, '$.creationSource') AS source,
      CASE WHEN json_extract(payload_json, '$.createdBy') = 'user'
        THEN json_extract(payload_json, '$.text') END AS text
    FROM orchestration_v2_projection_messages
    WHERE streaming = 0 AND created_at >= ? AND created_at < ?`);
  const prompts = messages.filter((m) => m.role === "user" && m.created_by === "user");

  const runs = all(`
    SELECT r.provider, r.requested_at, r.completed_at,
      json_extract(r.payload_json, '$.startedAt') AS started_at,
      json_extract(r.payload_json, '$.modelSelection.model') AS model,
      (SELECT json_extract(o.value, '$.value') FROM json_each(r.payload_json, '$.modelSelection.options') o
        WHERE json_extract(o.value, '$.id') = 'effort') AS effort,
      COALESCE(t.title, '') AS title, COALESCE(p.title, 'No project') AS project
    FROM orchestration_v2_projection_runs r
    LEFT JOIN orchestration_v2_projection_threads t ON t.thread_id = r.thread_id
    LEFT JOIN projection_projects p ON p.project_id = t.project_id
    WHERE r.requested_at >= ? AND r.requested_at < ?`);

  const itemTypes = new Map(
    all(`SELECT type, COUNT(*) AS n FROM orchestration_v2_projection_turn_items
      WHERE updated_at >= ? AND updated_at < ? GROUP BY type`).map((r) => [r.type, r.n]),
  );
  const commands = all(`
    SELECT substr(json_extract(payload_json, '$.input'), 1, 400) AS line
    FROM orchestration_v2_projection_turn_items
    WHERE type = 'command_execution' AND updated_at >= ? AND updated_at < ?
      AND json_type(payload_json, '$.input') = 'text'`);
  const files = all(`
    SELECT json_extract(payload_json, '$.fileName') AS file
    FROM orchestration_v2_projection_turn_items
    WHERE type = 'file_change' AND updated_at >= ? AND updated_at < ?
      AND json_extract(payload_json, '$.fileName') IS NOT NULL`);
  const tools = new Map(
    all(`SELECT json_extract(payload_json, '$.toolName') AS name, COUNT(*) AS n
      FROM orchestration_v2_projection_turn_items
      WHERE type = 'dynamic_tool' AND updated_at >= ? AND updated_at < ? GROUP BY name`).map((t) => [t.name, t.n]),
  );
  const failures = all(`
    SELECT json_extract(payload_json, '$.failure.class') AS class,
      json_extract(payload_json, '$.failure.code') AS code, COUNT(*) AS n
    FROM orchestration_v2_projection_turn_items
    WHERE type = 'error' AND updated_at >= ? AND updated_at < ? GROUP BY class, code`);
  const [{ biggest }] = all(`
    SELECT COALESCE(MAX(json_extract(payload_json, '$.tokenUsage.usedTokens')), 0) AS biggest
    FROM orchestration_v2_projection_provider_turns
    WHERE started_at >= ? AND started_at < ?`);

  const reads = tools.get("Read") ?? 0;
  tools.delete("Read");
  const failureCount = (pick) => failures.filter(pick).reduce((sum, f) => sum + f.n, 0);

  return {
    prompts: prompts.map((m) => ({ at: m.created_at, words: words(m.text), source: m.source })),
    agentMessages: messages.length - prompts.length,
    threads: threads.map((t) => ({ byAgent: t.created_by === "agent", subagent: t.relationship === "subagent", pullRequest: t.pull_requests > 0 })),
    runs: runs.map((r) => ({
      title: r.title, project: r.project, provider: r.provider, model: r.model, effort: r.effort,
      requestedAt: r.requested_at, startedAt: r.started_at, completedAt: r.completed_at,
    })),
    commands: commands.map((c) => c.line),
    files: files.map((f) => f.file),
    tools,
    counts: {
      commands: itemTypes.get("command_execution") ?? 0,
      fileEdits: itemTypes.get("file_change") ?? 0,
      webSearches: itemTypes.get("web_search") ?? 0,
      fileSearches: itemTypes.get("file_search") ?? 0,
      reads,
      subagents: itemTypes.get("subagent") ?? 0,
      compactions: itemTypes.get("compaction") ?? 0,
      interrupts: itemTypes.get("run_interrupt_request") ?? 0,
      overloaded: failureCount((f) => f.code === "api_error_529"),
      usageLimits: failureCount((f) => f.class === "usage_limit"),
    },
    biggestContext: biggest,
  };
}

/**
 * V1 (`state.sqlite`). Turns and tool calls are always counted: V2 never copies them.
 * Threads and messages count only after `copiedUntil`, because V2 already holds the older ones.
 * @returns {Activity}
 */
export function readV1(db, year, copiedUntil) {
  const [yearLo, hi] = yearRange(year);
  const lo = copiedUntil && copiedUntil > yearLo ? copiedUntil : yearLo;
  const modelColumn = hasColumn(db, "projection_threads", "model_selection_json") ? "t.model_selection_json" : "NULL";
  const prColumn = hasColumn(db, "projection_threads", "linked_pull_request_json") ? "linked_pull_request_json" : "NULL";

  const threads = db.prepare(`SELECT ${prColumn} AS pr FROM projection_threads WHERE created_at >= ? AND created_at < ?`).all(lo, hi);
  const messages = db.prepare(`
    SELECT role, created_at, CASE WHEN role = 'user' THEN text END AS text
    FROM projection_thread_messages
    WHERE is_streaming = 0 AND created_at >= ? AND created_at < ?`).all(lo, hi);
  const prompts = messages.filter((m) => m.role === "user");

  const runs = db.prepare(`
    SELECT tu.state, tu.requested_at, tu.started_at, tu.completed_at,
      json_extract(${modelColumn}, '$.instanceId') AS provider,
      json_extract(${modelColumn}, '$.model') AS model,
      (SELECT json_extract(o.value, '$.value') FROM json_each(${modelColumn}, '$.options') o
        WHERE json_extract(o.value, '$.id') = 'effort') AS effort,
      COALESCE(t.title, '') AS title, COALESCE(p.title, 'No project') AS project
    FROM projection_turns tu
    LEFT JOIN projection_threads t ON t.thread_id = tu.thread_id
    LEFT JOIN projection_projects p ON p.project_id = t.project_id
    WHERE tu.requested_at >= ? AND tu.requested_at < ?`).all(yearLo, hi);

  const activities = db.prepare(`
    SELECT kind,
      json_extract(payload_json, '$.itemType') AS item,
      json_extract(payload_json, '$.data.toolName') AS tool,
      substr(COALESCE(json_extract(payload_json, '$.data.input.command'), json_extract(payload_json, '$.data.command')), 1, 400) AS command,
      json_extract(payload_json, '$.data.input.file_path') AS file,
      json_extract(payload_json, '$.usedTokens') AS used_tokens
    FROM projection_thread_activities
    WHERE kind IN ('tool.completed', 'context-compaction', 'context-window.updated')
      AND created_at >= ? AND created_at < ?`).all(yearLo, hi);

  const activity = {
    prompts: prompts.map((m) => ({ at: m.created_at, words: words(m.text), source: null })),
    agentMessages: messages.length - prompts.length,
    threads: threads.map((t) => ({ byAgent: false, subagent: false, pullRequest: t.pr != null })),
    runs: runs.map((r) => ({
      title: r.title, project: r.project, provider: r.provider, model: r.model, effort: r.effort,
      requestedAt: r.requested_at, startedAt: r.started_at, completedAt: r.completed_at,
    })),
    commands: [],
    files: [],
    tools: new Map(),
    counts: { commands: 0, fileEdits: 0, webSearches: 0, fileSearches: 0, reads: 0, subagents: 0, compactions: 0, interrupts: runs.filter((r) => r.state === "interrupted").length, overloaded: 0, usageLimits: 0 },
    biggestContext: 0,
  };
  const { counts } = activity;
  for (const a of activities) {
    if (a.kind === "context-compaction") counts.compactions++;
    else if (a.kind === "context-window.updated") activity.biggestContext = Math.max(activity.biggestContext, a.used_tokens ?? 0);
    else if (a.item === "command_execution") {
      counts.commands++;
      if (a.command) activity.commands.push(a.command);
    } else if (a.item === "file_change") {
      counts.fileEdits++;
      if (a.file) activity.files.push(a.file);
    } else if (a.item === "web_search") counts.webSearches++;
    else if (a.item === "collab_agent_tool_call") counts.subagents++;
    else if (a.item === "image_view" || a.tool === "Read") counts.reads++;
    else if (a.tool === "Grep" || a.tool === "Glob") counts.fileSearches++;
    else if (a.tool) activity.tools.set(a.tool, (activity.tools.get(a.tool) ?? 0) + 1);
  }
  return activity;
}

/**
 * @param {number} year
 * @param {Activity[]} sources
 * @returns {Wrapped}
 */
export function summarize(year, sources) {
  const prompts = sources.flatMap((s) => s.prompts);
  const threads = sources.flatMap((s) => s.threads);
  const runs = sources.flatMap((s) => s.runs);
  const files = new Set(sources.flatMap((s) => s.files));
  const count = (key) => sources.reduce((sum, s) => sum + s.counts[key], 0);
  const tools = new Map();
  for (const s of sources) for (const [name, n] of s.tools) tools.set(prettyTool(name), (tools.get(prettyTool(name)) ?? 0) + n);

  let agentMs = 0;
  let longest = null;
  for (const run of runs) {
    if (!run.startedAt || !run.completedAt) continue;
    const ms = Date.parse(run.completedAt) - Date.parse(run.startedAt);
    if (!(ms > 0 && ms < 86_400_000)) continue;
    agentMs += ms;
    if (!longest || ms > longest.ms) longest = { ms, title: run.title };
  }

  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0);
  for (const { at } of prompts) {
    const date = new Date(at);
    hours[date.getHours()]++;
    weekdays[date.getDay()]++;
  }
  const activityDays = new Set([...prompts.map((p) => p.at), ...runs.map((r) => r.requestedAt)].map(localDay));
  const [busiest] = rank(tally(runs.map((r) => localDay(r.requestedAt))), 1);
  const timestamps = [...prompts.map((p) => p.at), ...runs.map((r) => r.requestedAt)].sort();
  const topLevel = threads.filter((t) => !t.subagent);

  const wrapped = {
    year,
    firstActivity: timestamps[0] ?? null,
    lastActivity: timestamps.at(-1) ?? null,
    prompts: {
      total: prompts.length,
      words: prompts.reduce((sum, p) => sum + p.words, 0),
      fromPhone: prompts.filter((p) => p.source === "mobile").length,
    },
    agentMessages: sources.reduce((sum, s) => sum + s.agentMessages, 0),
    threads: {
      byYou: topLevel.filter((t) => !t.byAgent).length,
      byAgents: topLevel.filter((t) => t.byAgent).length,
      subagents: threads.length - topLevel.length,
      withPullRequests: threads.filter((t) => t.pullRequest).length,
    },
    runs: {
      total: runs.length,
      agentHours: Math.round(agentMs / 3_600_000),
      longest: longest && { minutes: Math.round(longest.ms / 60_000), title: longest.title },
    },
    models: rank(tally(runs.map((r) => r.model))),
    efforts: rank(tally(runs.map((r) => r.effort))),
    providers: rank(tally(runs.map((r) => r.provider))),
    tools: {
      commands: count("commands"),
      fileEdits: count("fileEdits"),
      filesTouched: files.size,
      webSearches: count("webSearches"),
      fileSearches: count("fileSearches"),
      reads: count("reads"),
      subagents: count("subagents"),
      compactions: count("compactions"),
    },
    topCommands: rank(tally(sources.flatMap((s) => s.commands).map(commandName))),
    topTools: rank(tools, 8),
    languages: rank(
      tally([...files].map((file) => {
        const ext = /\.([A-Za-z0-9]+)$/.exec(file)?.[1]?.toLowerCase();
        return ext ? (LANGUAGES[ext] ?? `.${ext}`) : null;
      })),
      8,
    ),
    projects: rank(tally(runs.map((r) => r.project)), 5),
    hours,
    weekdays,
    activeDays: activityDays.size,
    longestStreak: longestStreak(activityDays),
    busiestDay: busiest ? { date: busiest.name, runs: busiest.count } : null,
    biggestContext: Math.max(0, ...sources.map((s) => s.biggestContext)),
    overloaded: count("overloaded"),
    usageLimits: count("usageLimits"),
    interrupts: count("interrupts"),
  };
  return { ...wrapped, archetype: archetype(wrapped), clock: clockPersona(hours) };
}
