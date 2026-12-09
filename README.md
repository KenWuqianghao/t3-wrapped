# T3 Wrapped

Your year in [T3 Code](https://github.com/pingdotgg/t3code), as a set of story slides and a share card.

```sh
npx t3-wrapped
```

![Four story slides: prompts, shell commands, Night Owl, and the share card](https://raw.githubusercontent.com/KenWuqianghao/t3-wrapped/master/assets/slides.jpg)

The tool reads your local T3 Code database in read-only mode. It writes one HTML file and opens it in your browser. No data leaves your computer.

## Requirements

- Node.js 22.13 or later (the tool uses the built-in `node:sqlite` module)
- T3 Code, used at least once on this computer

## Run it

```sh
npx t3-wrapped
# or
pnpm dlx t3-wrapped
# or, straight from GitHub
npx github:KenWuqianghao/t3-wrapped
```

or, from a clone of this repository:

```sh
node src/cli.mjs
```

The page opens in your browser. Tap the first slide to start the story and the music. Use the arrow keys or tap to move between slides. Press Space to pause. Press M or click the speaker button to mute.

## Styles

The page has five styles. Each style has its own colors and its own music. The page opens in the style for your archetype. Click the palette button in the top right to change the style. The share card uses the style that you choose.

The page makes the music and the sound effects in your browser with the Web Audio API. It contains no audio files.

| Style | Default for |
|---|---|
| Acid | The Conductor |
| Terminal | The Operator |
| Paper | The Researcher |
| Hi-Vis | The Builder |
| Sunset | The Explorer |

## Share it

Click the share button in the top right of any slide, or **Share** on the last slide. The share panel opens.

1. Pick **Image** for the share card, or **Video** for a 20-second clip with music. Click **Make video** to make the clip. Keep the tab open while the video records.
2. Change the post text if you want to.
3. Click **Post on X**. X opens with your text.
   - For the image: the page copies the image to your clipboard. Paste it into the post.
   - For the video: the page saves the video file. Attach it to the post.
   - On a phone: the system share sheet opens with the text and the file.

X links cannot attach files, so you must paste or attach the media yourself. The video is MP4 (H.264) in Chrome, Edge, and Safari. Firefox can make only WebM, which X does not accept.

Use `#T3Wrapped` so that other people can find your card.

<img src="https://raw.githubusercontent.com/KenWuqianghao/t3-wrapped/master/assets/card.png" width="360" alt="Example share card in the Acid style">

## Options

| Option | Default | Effect |
|---|---|---|
| `--year <yyyy>` | this year | The year to show |
| `--base-dir <path>` | `$T3CODE_HOME` or `~/.t3` | The T3 Code data directory |
| `--db <path>` | `<base-dir>/userdata/statev2.sqlite` | The V2 database file. The tool also reads `state.sqlite` in the same directory. |
| `--out <path>` | `./t3-wrapped-<year>.html` | The output file |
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
