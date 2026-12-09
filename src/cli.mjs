#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { computeWrapped } from "./stats.mjs";

// node:sqlite prints an ExperimentalWarning on every run; it is noise for end users.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) =>
  String(warning).includes("SQLite") ? undefined : emitWarning.call(process, warning, ...rest);
const { DatabaseSync } = await import("node:sqlite");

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

const fail = (message) => {
  console.error(`t3code-wrapped: ${message}`);
  process.exit(1);
};

const year = Number(args.year ?? new Date().getFullYear());
if (!Number.isInteger(year)) fail(`--year must be a year, got "${args.year}"`);

const baseDir = resolve(args["base-dir"] ?? process.env.T3CODE_HOME ?? join(homedir(), ".t3"));
const dbPath = resolve(args.db ?? join(baseDir, "userdata", "statev2.sqlite"));
if (!existsSync(dbPath)) {
  const legacy = join(baseDir, "userdata", "state.sqlite");
  fail(
    existsSync(legacy)
      ? `found only ${legacy}. Update T3 Code to v0.1.15 or later and open it once to migrate.`
      : `no T3 Code database at ${dbPath}. Pass --db or --base-dir.`,
  );
}

const db = new DatabaseSync(dbPath, { readOnly: true });
const wrapped = computeWrapped(db, year);
db.close();

if (args.json) {
  console.log(JSON.stringify(wrapped, null, 2));
  process.exit(0);
}
if (wrapped.runs.total === 0 && wrapped.prompts.total === 0) fail(`no T3 Code activity in ${year}.`);

const template = readFileSync(new URL("./template.html", import.meta.url), "utf8");
const data = JSON.stringify(wrapped).replaceAll("<", "\\u003c");
const outPath = resolve(args.out ?? `t3code-wrapped-${year}.html`);
const font = readFileSync(new URL("./fonts/archivo-latin-wdth.woff2", import.meta.url)).toString("base64");
writeFileSync(outPath, template.replace("/*__FONT__*/", font).replace("/*__WRAPPED_DATA__*/null", data));
console.log(`Wrote ${outPath}`);

if (args.open) {
  const [command, ...extra] =
    process.platform === "darwin" ? ["open"] : process.platform === "win32" ? ["cmd", "/c", "start", ""] : ["xdg-open"];
  spawn(command, [...extra, outPath], { detached: true, stdio: "ignore" })
    .on("error", () => console.log("Open the file above in a browser."))
    .unref();
}
