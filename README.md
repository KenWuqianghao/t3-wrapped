# t3code-wrapped

Your year in [T3 Code](https://github.com/pingdotgg/t3code), as a set of story slides and a share card.

```sh
npx t3code-wrapped
```

![Four story slides: prompts, shell commands, Night Owl, and the share card](https://raw.githubusercontent.com/KenWuqianghao/t3code-wrapped/master/assets/slides.jpg)

The tool reads your local T3 Code database in read-only mode. It writes one HTML file and opens it in your browser. No data leaves your computer.

## Requirements

- Node.js 22.13 or later (the tool uses the built-in `node:sqlite` module)
- T3 Code, used at least once on this computer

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

The page opens in your browser. Use the arrow keys or tap to move between slides. Press Space to pause.

## Share it

The last slide shows your share card.

- **Post on X** copies the card to your clipboard and opens a post with your stats. Paste the image into the post. On a phone, the button opens the share sheet with the image attached.
- **Save image** downloads the card as a PNG.

Use `#T3CodeWrapped` so that other people can find your card.

<img src="https://raw.githubusercontent.com/KenWuqianghao/t3code-wrapped/master/assets/card.png" width="360" alt="Share card: The Conductor, Night Owl, 693 prompts, 313 agent hours">

## Options

| Option | Default | Effect |
|---|---|---|
| `--year <yyyy>` | this year | The year to show |
| `--base-dir <path>` | `$T3CODE_HOME` or `~/.t3` | The T3 Code data directory |
| `--db <path>` | `<base-dir>/userdata/statev2.sqlite` | The V2 database file. The tool also reads `state.sqlite` in the same directory. |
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
| Archetype | The tool you used most per turn: subagents (Conductor), shell commands (Operator), web searches (Researcher), or file edits (Builder) |

T3 Code keeps two databases. `statev2.sqlite` is the current one. `state.sqlite` is the V1 database from releases before v0.1.11. When V2 starts for the first time, it copies your V1 threads and messages, but not your turns or tool calls. The tool reads both files and adds the V1 turns and tool calls, so your full year is counted one time.

## Privacy

The HTML file contains only counts, project names, model names, and the title of your longest thread. It contains no message text and no file contents. The share card contains no project names and no thread titles.

## License

MIT. The page embeds the [Archivo](https://github.com/Omnibus-Type/Archivo) font, which uses the SIL Open Font License 1.1 (see `src/fonts/OFL.txt`).
