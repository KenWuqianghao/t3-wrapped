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
 * }} Wrapped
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

const localDay = (iso) => new Date(iso).toLocaleDateString("en-CA");

function longestStreak(days) {
  const sorted = [...days].sort();
  let best = null;
  let start = sorted[0];
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[i + 1];
    const contiguous = next && Date.parse(next) - Date.parse(sorted[i]) === 86_400_000;
    if (contiguous) continue;
    const length = Math.round((Date.parse(sorted[i]) - Date.parse(start)) / 86_400_000) + 1;
    if (!best || length > best.days) best = { days: length, start, end: sorted[i] };
    start = next;
  }
  return best;
}

/**
 * @param {import("node:sqlite").DatabaseSync} db
 * @param {number} year
 * @returns {Wrapped}
 */
export function computeWrapped(db, year) {
  const lo = new Date(year, 0, 1).toISOString();
  const hi = new Date(year + 1, 0, 1).toISOString();
  const all = (sql) => db.prepare(sql).all(lo, hi);

  const threads = all(`
    SELECT t.thread_id, t.title, t.created_at,
      COALESCE(p.title, 'No project') AS project,
      json_extract(t.payload_json, '$.createdBy') AS created_by,
      json_extract(t.payload_json, '$.lineage.relationshipToParent') AS relationship,
      COALESCE(json_array_length(t.payload_json, '$.pullRequests'), 0) AS pull_requests
    FROM orchestration_v2_projection_threads t
    LEFT JOIN projection_projects p ON p.project_id = t.project_id
    WHERE t.created_at >= ? AND t.created_at < ?`);
  const threadTitle = new Map(threads.map((t) => [t.thread_id, t.title]));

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
    SELECT thread_id, provider, requested_at, completed_at,
      json_extract(payload_json, '$.startedAt') AS started_at,
      json_extract(payload_json, '$.modelSelection.model') AS model,
      (SELECT json_extract(o.value, '$.value') FROM json_each(payload_json, '$.modelSelection.options') o
        WHERE json_extract(o.value, '$.id') = 'effort') AS effort
    FROM orchestration_v2_projection_runs
    WHERE requested_at >= ? AND requested_at < ?`);

  let agentMs = 0;
  let longest = null;
  for (const run of runs) {
    if (!run.started_at || !run.completed_at) continue;
    const ms = Date.parse(run.completed_at) - Date.parse(run.started_at);
    if (!(ms > 0 && ms < 86_400_000)) continue;
    agentMs += ms;
    if (!longest || ms > longest.ms) longest = { ms, thread: run.thread_id };
  }

  const itemTypes = new Map(
    all(`SELECT type, COUNT(*) AS n FROM orchestration_v2_projection_turn_items
      WHERE updated_at >= ? AND updated_at < ? GROUP BY type`).map((r) => [r.type, r.n]),
  );
  const commandLines = all(`
    SELECT substr(json_extract(payload_json, '$.input'), 1, 400) AS line
    FROM orchestration_v2_projection_turn_items
    WHERE type = 'command_execution' AND updated_at >= ? AND updated_at < ?
      AND json_type(payload_json, '$.input') = 'text'`);
  const files = all(`
    SELECT DISTINCT json_extract(payload_json, '$.fileName') AS file
    FROM orchestration_v2_projection_turn_items
    WHERE type = 'file_change' AND updated_at >= ? AND updated_at < ?
      AND json_extract(payload_json, '$.fileName') IS NOT NULL`);
  const tools = all(`
    SELECT json_extract(payload_json, '$.toolName') AS name, COUNT(*) AS n
    FROM orchestration_v2_projection_turn_items
    WHERE type = 'dynamic_tool' AND updated_at >= ? AND updated_at < ? GROUP BY name`);
  const failures = all(`
    SELECT json_extract(payload_json, '$.failure.class') AS class,
      json_extract(payload_json, '$.failure.code') AS code, COUNT(*) AS n
    FROM orchestration_v2_projection_turn_items
    WHERE type = 'error' AND updated_at >= ? AND updated_at < ? GROUP BY class, code`);
  const [{ biggest }] = all(`
    SELECT COALESCE(MAX(json_extract(payload_json, '$.tokenUsage.usedTokens')), 0) AS biggest
    FROM orchestration_v2_projection_provider_turns
    WHERE started_at >= ? AND started_at < ?`);

  const toolCounts = new Map(tools.map((t) => [t.name, t.n]));
  const reads = toolCounts.get("Read") ?? 0;
  toolCounts.delete("Read");
  const prettyTool = (name) => name.replace(/^mcp__[^_]+(?:_[^_]+)*?__/, "").replace(/^t3_/, "");

  const languages = tally(
    files.map(({ file }) => {
      const ext = /\.([A-Za-z0-9]+)$/.exec(file)?.[1]?.toLowerCase();
      return ext ? (LANGUAGES[ext] ?? `.${ext}`) : null;
    }),
  );

  const activityDays = new Set([...prompts.map((m) => m.created_at), ...runs.map((r) => r.requested_at)].map(localDay));
  const runsPerDay = tally(runs.map((r) => localDay(r.requested_at)));
  const [busiest] = rank(runsPerDay, 1);
  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0);
  for (const { created_at } of prompts) {
    const date = new Date(created_at);
    hours[date.getHours()]++;
    weekdays[date.getDay()]++;
  }

  const projectRuns = new Map();
  const projectOf = new Map(threads.map((t) => [t.thread_id, t.project]));
  for (const run of runs) {
    const project = projectOf.get(run.thread_id);
    if (project) projectRuns.set(project, (projectRuns.get(project) ?? 0) + 1);
  }

  const timestamps = [...messages.map((m) => m.created_at), ...runs.map((r) => r.requested_at)].sort();
  const failureCount = (pick) => failures.filter(pick).reduce((sum, f) => sum + f.n, 0);
  const topLevel = threads.filter((t) => t.relationship !== "subagent");

  return {
    year,
    firstActivity: timestamps[0] ?? null,
    lastActivity: timestamps.at(-1) ?? null,
    prompts: {
      total: prompts.length,
      words: prompts.reduce((sum, m) => sum + (m.text?.split(/\s+/).filter(Boolean).length ?? 0), 0),
      fromPhone: prompts.filter((m) => m.source === "mobile").length,
    },
    agentMessages: messages.length - prompts.length,
    threads: {
      byYou: topLevel.filter((t) => t.created_by !== "agent").length,
      byAgents: topLevel.filter((t) => t.created_by === "agent").length,
      subagents: threads.length - topLevel.length,
      withPullRequests: threads.filter((t) => t.pull_requests > 0).length,
    },
    runs: {
      total: runs.length,
      agentHours: Math.round(agentMs / 3_600_000),
      longest: longest && { minutes: Math.round(longest.ms / 60_000), title: threadTitle.get(longest.thread) ?? "" },
    },
    models: rank(tally(runs.map((r) => r.model))),
    efforts: rank(tally(runs.map((r) => r.effort))),
    providers: rank(tally(runs.map((r) => r.provider))),
    tools: {
      commands: itemTypes.get("command_execution") ?? 0,
      fileEdits: itemTypes.get("file_change") ?? 0,
      filesTouched: files.length,
      webSearches: itemTypes.get("web_search") ?? 0,
      fileSearches: itemTypes.get("file_search") ?? 0,
      reads,
      subagents: itemTypes.get("subagent") ?? 0,
      compactions: itemTypes.get("compaction") ?? 0,
    },
    topCommands: rank(tally(commandLines.map((c) => commandName(c.line)))),
    topTools: rank(new Map([...toolCounts].map(([name, n]) => [prettyTool(name), n])), 8),
    languages: rank(languages, 8),
    projects: rank(projectRuns, 5),
    hours,
    weekdays,
    activeDays: activityDays.size,
    longestStreak: longestStreak(activityDays),
    busiestDay: busiest ? { date: busiest.name, runs: busiest.count } : null,
    biggestContext: biggest,
    overloaded: failureCount((f) => f.code === "api_error_529"),
    usageLimits: failureCount((f) => f.class === "usage_limit"),
    interrupts: itemTypes.get("run_interrupt_request") ?? 0,
  };
}
