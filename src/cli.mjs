#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { readV1, readV2, summarize, v2ImportedAt } from "./stats.mjs";

const fail = (message) => {
  console.error(`t3code-wrapped: ${message}`);
  process.exit(1);
};

// node:sqlite prints an ExperimentalWarning on every run; it is noise for end users.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) =>
  String(warning).includes("SQLite") ? undefined : emitWarning.call(process, warning, ...rest);
const { DatabaseSync } = await import("node:sqlite").catch(() =>
  fail(`needs Node.js 22.13 or later (you have ${process.version}). Update Node, then run it again.`),
);

const HELP = `Usage: t3code-wrapped [options]

Makes your T3 Code year in review as one HTML file and opens it.

Options:
  --year <yyyy>    Year to wrap (default: this year)
  --base-dir <p>   T3 Code data directory (default: $T3CODE_HOME or ~/.t3)
  --db <path>      Path to statev2.sqlite (overrides --base-dir)
  --out <path>     Output file (default: ./t3code-wrapped-<year>.html)
  --json           Print the stats as JSON and write no HTML
  --no-open        Do not open the page in a browser
  -h, --help       Show this help`;

const { values: args } = parseArgs({
  options: {
    year: { type: "string" },
    "base-dir": { type: "string" },
    db: { type: "string" },
    out: { type: "string" },
    json: { type: "boolean" },
    open: { type: "boolean", default: true },
    help: { type: "boolean", short: "h" },
  },
  allowNegative: true,
});

if (args.help) {
  console.log(HELP);
  process.exit(0);
}

const year = Number(args.year ?? new Date().getFullYear());
if (!Number.isInteger(year)) fail(`--year must be a year, got "${args.year}"`);

const baseDir = resolve(args["base-dir"] ?? process.env.T3CODE_HOME ?? join(homedir(), ".t3"));
const v2Path = resolve(args.db ?? join(baseDir, "userdata", "statev2.sqlite"));
const v1Path = join(dirname(v2Path), "state.sqlite");
if (!existsSync(v2Path) && !existsSync(v1Path)) fail(`no T3 Code database at ${v2Path}. Pass --db or --base-dir.`);

const open = (path) => (existsSync(path) ? new DatabaseSync(path, { readOnly: true }) : null);
const v2 = open(v2Path);
const v1 = open(v1Path);
const sources = [];
if (v2) sources.push(readV2(v2, year));
if (v1) sources.push(readV1(v1, year, v2 ? v2ImportedAt(v2) : null));
v2?.close();
v1?.close();
const wrapped = summarize(year, sources);

if (args.json) {
  console.log(JSON.stringify(wrapped, null, 2));
  process.exit(0);
}
if (wrapped.runs.total === 0 && wrapped.prompts.total === 0) fail(`no T3 Code activity in ${year}.`);

const template = readFileSync(new URL("./template.html", import.meta.url), "utf8");
const font = readFileSync(new URL("./fonts/archivo-latin-wdth.woff2", import.meta.url)).toString("base64");
const data = JSON.stringify(wrapped).replaceAll("<", "\\u003c");
const outPath = resolve(args.out ?? `t3code-wrapped-${year}.html`);
writeFileSync(outPath, template.replace("/*__FONT__*/", font).replace("/*__WRAPPED_DATA__*/null", data));

const fmt = (n) => n.toLocaleString("en-US");
const bold = (s) => (process.stdout.isTTY ? `\x1b[1m${s}\x1b[0m` : s);
console.log(`
  ${bold(`T3 Code Wrapped ${year}`)}

  ${fmt(wrapped.prompts.total)} prompts · ${fmt(wrapped.runs.agentHours)} agent hours · ${fmt(wrapped.tools.commands)} shell commands
  You are ${bold(wrapped.archetype.name)}, and a ${wrapped.clock.name}.

  Your story: ${outPath}
  Share it with ${bold("npx t3code-wrapped")} #T3CodeWrapped
`);

if (args.open) {
  const [command, ...extra] =
    process.platform === "darwin" ? ["open"] : process.platform === "win32" ? ["cmd", "/c", "start", ""] : ["xdg-open"];
  spawn(command, [...extra, outPath], { detached: true, stdio: "ignore" })
    .on("error", () => console.log("  Open the file above in a browser."))
    .unref();
}
