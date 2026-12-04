# BenchNext

Batch-first diagnostic planning for electronics refurbishment.

BenchNext calculates a recovery plan from verified evidence, then asks which test could improve the whole batch enough to pay for the time it takes. One result can change which devices to refurbish, which parts to buy, and which units to harvest.

**Version {{VERSION}}** · English and Italian interface · Light and dark themes · Local and self-hosted use

## Start locally

1. Install [Node.js 22.13 or later](https://nodejs.org/en/download/).
2. Extract the complete project. On Windows open `Launch-BenchNext.cmd`. On macOS open `Launch-BenchNext.command`. On Linux open the launcher or run `./Launch-BenchNext.command` from this folder.
3. The launcher opens [the local workbench](http://127.0.0.1:3210). Keep the launcher running while you work. Alternatively, run `npm start` and open the same address.
4. Create a personal or business workspace. Enable the example batch for a walkthrough. Use the language picker or **Settings** to switch to Italian. Select **System**, **Light** or **Dark** in the toolbar to set your theme.

BenchNext requires no package installation. A local instance listens on loopback and stores its workspace and batches in `data/`.

## Update an existing installation

Stop the previous server, back up the existing data directory, and update the project files. Keep the existing `data/` directory or point `BENCH_DATA_DIR` to that directory. Restart BenchNext and open the batch. Releases 1.1 and 1.2 add hardware reports without requiring a database conversion.

## Try the example

1. Open the example ThinkPad batch. Under **Recovery plan**, the initial plan calls for two display purchases.
2. In **Overview**, record a pass for **LCD-03**, the suggested donor display test.
3. Open **Recovery plan** again. It now buys one display and assigns the verified donor display to a repair. **History** records the four bench minutes.

## Operate a workspace

- Import acquisition records from [device CSV](examples/intake.csv) or [full batch JSON](examples/thinkpad-batch.json).
- Use **Devices** to describe expected sale value, residual value, labor and required parts. Use **Parts & prices** to enter individually tracked donor and stock items and purchase quotes.
- In **Hardware diagnostics**, run a local scan or attach a portable report for another device. Use the visual screen test for connected panels.
- In **Overview**, compare expected diagnostic value and record verification results. Review allocations and shopping quantities in **Recovery plan**.
- Export the underlying batch as JSON or download the current recovery plan as CSV. JSON batches imported into a new workspace start with a fresh diagnostic history.
- Use **Settings** for planning economics, currency, language, access, licensing and the optional explanation assistant with OpenAI or Ollama.

## Deploy on your own domain

Use the supplied Docker Compose setup with Caddy and a dedicated HTTPS domain. Follow the [deployment guide](docs/wiki/Deployment.md) for secrets, backups and verified restore steps. This release is designed for one authenticated workspace per installation and one app process per SQLite volume.

## License

Personal use is free and has no expiry. Commercial users receive a single 30-day evaluation and need an issuer-signed commercial grant to continue. An expired workspace can view and export existing batch data. See the [software terms](LICENSE.txt) and [issuer guide](docs/wiki/Licensing.md).

## Documentation

- [Documentation index](docs/wiki/Home.md)
- [Local and hosted deployment](docs/wiki/Deployment.md)
- [Operator workflow and import formats](docs/wiki/Operator-Guide.md)
- [Phone and tablet diagnostics](docs/wiki/Mobile-Diagnostics.md)
- [Hardware diagnostics and portable reports](docs/wiki/Hardware-Diagnostics.md)
- [Planner and diagnostic scoring](docs/wiki/Planning-Engine.md)
- [AI settings and data handling](docs/wiki/AI-Setup.md)
- [Commercial licensing and activation](docs/wiki/Licensing.md)
- [Documentation generator and GitHub publishing](docs/wiki/GitHub-Publishing.md)
{{WIKI_LINK}}

Run the checks with `npm test`. See the [changelog](CHANGELOG.md), [contribution guide](CONTRIBUTING.md) and [design system](docs/design/DESIGN.md).
