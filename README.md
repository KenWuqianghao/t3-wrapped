# t3code-wrapped

Your year in [T3 Code](https://github.com/pingdotgg/t3code), as a set of story slides and a share card.

The tool reads your local T3 Code database in read-only mode. It writes one HTML file and opens it in your browser. No data leaves your computer.

## Requirements

- Node.js 22.13 or later (the tool uses the built-in `node:sqlite` module)
- T3 Code v0.1.15 or later, opened once (this creates `statev2.sqlite`)

## Run it

```sh
npx t3code-wrapped
# or
pnpm dlx t3code-wrapped
# or, straight from GitHub
npx github:KenWuqianghao/t3code-wrapped
```

or, from a clone of this repository:

```sh
node src/cli.mjs
```

The page opens in your browser. Use the arrow keys or tap to move between slides. Press Space to pause. On the last slide, click **Save image** to download the share card as a PNG.

## Options

| Option | Default | Effect |
|---|---|---|
| `--year <yyyy>` | this year | The year to show |
| `--base-dir <path>` | `$T3CODE_HOME` or `~/.t3` | The T3 Code data directory |
| `--db <path>` | `<base-dir>/userdata/statev2.sqlite` | The database file |
| `--out <path>` | `./t3code-wrapped-<year>.html` | The output file |
| `--json` | off | Print the stats as JSON and write no HTML |
| `--no-open` | off | Do not open a browser |

## What it counts

| Stat | Source |
|---|---|
| Prompts | Messages that you typed (web, desktop, or mobile). Messages from agents are not counted. |
| Agent hours | The sum of the run time of all turns. Turns that run at the same time each count. |
| Turns | Agent runs. One prompt can start more than one turn. |
| Shell commands, file edits, searches | Tool calls that your agents made |
| Top commands | The first program in each shell command (`cd x && pnpm test` counts as `pnpm`) |
| Languages | File extensions of the files that your agents changed |
| Biggest context | The largest context window in one turn. T3 Code does not store total token use. |
| Clock and weekday | Your prompts, in your local time zone |

## Privacy

The HTML file contains only counts, project names, model names, and the title of your longest thread. It contains no message text and no file contents. The share card contains no project names and no thread titles.

## License

MIT. The page embeds the [Archivo](https://github.com/Omnibus-Type/Archivo) font, which uses the SIL Open Font License 1.1 (see `src/fonts/OFL.txt`).
