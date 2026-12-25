# CORNER Arena

A single-player webcam sports game with boxing, darts and table tennis. Play seated or standing, with English and Thai controls. Camera processing runs locally.

## Play offline

Download the [all-in-one ZIP](https://github.com/NarawitDotTech/corner-arena/releases/latest/download/CORNER-Arena-All-in-One.zip) and extract the entire folder. You need Python 3.8 or newer, a webcam and a WebGL browser such as Chrome or Edge.

- **macOS** — open `Install Mac.command` or run `python3 start.py` for portable play.
- **Windows** — open `Install Windows.cmd` or use `Windows.cmd` for portable play.

Allow camera access, then choose **Play** or calibrate your reach. Keep the terminal open during play. Close the game tab and press Ctrl+C in the terminal to stop.

See [setup](START%20HERE.txt), [English and Thai controls](README.txt), [optional paddle marker](TAG.md) and [asset credits and licenses](SOURCES.md).

## Development

Use Node.js 24 or 26. Run `npm ci`, then `npm test` and `npm run build`. Run `npm run dev` for the development server. The Python launcher serves the prebuilt `dist` folder.

Run `python3 evidence/verify.py` on a fresh checkout to verify the packaged files before rebuilding. See [test notes](evidence/README.md) for simulated tracking coverage and hardware limitations.
