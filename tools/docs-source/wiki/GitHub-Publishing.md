# GitHub publishing

BenchNext includes a separate executable to generate the repository README and Wiki documentation from the sources in `tools/docs-source/`. It requires Node.js 22.13 or later. Publication also requires Git and working GitHub push access.

## Generate locally

From the project folder, run either command.

```sh
./tools/benchnext-docs.mjs
node tools/benchnext-docs.mjs
```

Use `--check` to check whether generated files are current. From a standalone copy of the executable, pass `--project /path/to/BenchNext`. Edit the source files under `tools/docs-source/` and regenerate.

## Publish to your repository and Wiki

1. Push the project to a GitHub repository you control. Configure your working Git identity and GitHub authentication in Git. Keep credentials out of shell arguments and source files.
2. Enable Wiki for the repository and create its first page so GitHub initializes the separate Wiki repository. Availability depends on the repository's plan and visibility. See [GitHub's Wiki documentation](https://docs.github.com/en/communities/documenting-your-project-with-wikis/adding-or-editing-wiki-pages).
3. Run the following command. Only this explicit publishing option performs remote writes.

```sh
node tools/benchnext-docs.mjs --publish OWNER/REPOSITORY
```

The executable prepares the README and project documentation on the `benchnext/docs` branch and prints a link for opening a pull request. It writes BenchNext-named pages to the Wiki default branch. It leaves the existing Wiki home and unrelated pages in place. It refuses to replace an existing README that lacks its generated marker unless you explicitly add `--replace-readme`.

GitHub stores the repository and Wiki in separate Git repositories. If either push fails after the other succeeds, correct the reported problem and rerun. The tool skips already-current content and uses ordinary Git pushes without a force push. The main repository's recording branch and the Wiki can be reviewed and reverted independently.

## Publish a release

Push the project files, including `.github/`, to the target repository. The check workflow runs the automated tests and verifies that the documentation is current. The project includes issue and pull request templates and a changelog. Use `docs/Release-1.3.0.md` for the 1.3.0 release description and repository summary. Attach the distributable archive to the release after checking its contents.
