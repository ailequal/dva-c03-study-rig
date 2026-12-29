# Contributing to study-rig

`study-rig` is a template for a local study kit for any certification exam. A contribution changes the template: the toolkit, the application, the sample, the commands, or the documentation.

Read [docs/architecture.md](docs/architecture.md) before a change to the code. Its last section lists the rules that keep the template usable for every kit.

## What fits

- A fix for a bug in the toolkit, the application, the containers, or the commands.
- A new content format or check that works for any certification.
- An application feature that works for any certification, and takes every exam value from the certification file.
- A correction or an addition to the documentation or to the Git sample.

These do not fit:

- The content of a real exam. A kit lives in its own repository, and the template ships no certification in `content/`. [docs/content-and-copyright.md](docs/content-and-copyright.md) explains why.
- Anything that serves one vendor or one exam only, such as a hard-coded name, a fixed outline, or a rule of one exam.

## Setup

You need Docker with Docker Compose, `just`, and Git. The [README](README.md#requirements) names the versions. Every command runs in a container, so the host needs no Node.js.

Clone the repository, then install the dependencies in its folder:

```bash
just install
```

Then start the application in one of three ways. Each one stops the others first:

| Command           | What it does                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `just install`    | Installs the dependencies from the lockfile into the volumes of the containers             |
| `just demo`       | Builds and starts the application with the sample on `http://localhost:3001`               |
| `just dev`        | Starts the development server with live reload on `http://localhost:3000`                  |
| `just dev-sample` | Starts the same development server with the sample certification. Its progress is not kept |
| `just down`       | Stops every container of the project                                                       |
| `just shell`      | Opens a shell in the development image, for `npm` commands                                 |

`just dev` reads `content/`, which holds no certification in the template, so it shows the welcome page. To work on the application with content, run `just dev-sample`. It reads the sample certification in `examples/sample/`, and it keeps its progress in a throwaway folder of the container, so `data/` stays as it is.

`just dev` and `just dev-sample` use the same port, and each one stops the other containers of the project first.

`just` alone lists every command, and [docs/commands.md](docs/commands.md) describes them.

## Checks before a pull request

Run both of these, and make both pass:

```bash
just check
just test-e2e
```

| Command             | What it runs                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `just check`        | `check-docs`, `check-questions`, `check-sample`, `lint`, `format-check`, `typecheck`, and `test`, in this order |
| `just test-e2e`     | The Playwright tests, against a fresh container of the production image with the sample and empty progress      |
| `just format`       | Oxfmt on code and Markdown. Run it when `just check` reports a formatting problem                               |
| `just sample-build` | The generators, on the sample                                                                                   |

`just check` runs these recipes. Each one is a command of its own, so you can run the one that failed.

| Recipe            | What it checks                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------- |
| `check-docs`      | The docs check on the repository root: in the template, the Markdown files of the documentation |
| `check-questions` | The questions check on `content/`: in the template, nothing, because there is no certification  |
| `check-sample`    | Both content checks on the sample certification                                                 |
| `lint`            | The code, with Oxlint                                                                           |
| `format-check`    | The formatting of code and Markdown, with Oxfmt                                                 |
| `typecheck`       | The types of every package and of the scripts                                                   |
| `test`            | The unit tests                                                                                  |

`just check` stops at the first recipe that fails. It does not run the end-to-end tests, which build the production image first.

`check-docs` and `check-questions` are the two halves of `just check-content`, the command that the author of a kit runs day to day. An author runs `just check` before sharing a kit and after an update of the template.

Run `just sample-build` when you change a theory file or the question bank of the sample, or the code that generates files. It rewrites the cheatsheets, the theory index, the study path in outline order, and the coverage report in `examples/sample/content/`. Commit the files that it changes.

On GitHub, the workflow `.github/workflows/check.yml` runs `just check` and `just test-e2e` on Linux for every pull request and every push to `main`.

## Conventions

### Commits

Commit messages follow Conventional Commits: `type(scope): description`. The scopes in use are `content` (the toolkit, the sample, the templates), `web` (the application), and `skills`. A change to the whole repository has no scope.

```text
feat(content): add the scaffolding commands
feat(web): add the study application
build: name Compose resources after the kit folder
```

Signed commits are not required of contributors.

### Tests

Every change of behavior comes with a test.

- A change to the toolkit has a unit test in `packages/content/tests/`.
- A change to a rule or a service of the application has a unit test next to the file, in `apps/web/src/server/`.
- A change to what a page does has an end-to-end test in `apps/web/tests/e2e/`.

[docs/architecture.md](docs/architecture.md#tests) describes the test setup.

### Documentation

Update the documentation in the same pull request as the code. A new `just` recipe goes into [docs/commands.md](docs/commands.md), a change to a format into [docs/content-formats.md](docs/content-formats.md), and a new key of the certification file into [docs/certification-file.md](docs/certification-file.md).

`just check` checks every Markdown file of the documentation: one H1, a language on every fenced block, relative links that resolve, and no em dash or en dash. Format the files that you changed with `just format-md <file> <file>`.

Keep these words the same on every page: the author loop is `just format`, `just content-build`, `just check-content`, and `just up`, in this order. A page states no value that goes out of date with a release, such as a number of tests or files, a duration, an image size, or a package version.

Write the name of the project as `study-rig`.

### The sample

The sample must keep passing `just check-sample`. It is the content of the demo and of the tests, so it must also keep one example of every content format.

### Changelog

Every change that an author or a learner can notice gets an entry in [CHANGELOG.md](CHANGELOG.md). The file follows Keep a Changelog.

- Put the entry under `## [Unreleased]`, in the group that fits: `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, or `Security`. Add the heading of the group when it is not there yet.
- Write one bullet per change.
- Say what changes for the author of a kit. Leave out the reason and the way the code does it.
- Start a breaking change with `**Breaking:**`, in the group that fits. A change is breaking when a kit that passed its checks must be edited after the update, for example when a format gets stricter or a command gets another name.

```markdown
## [Unreleased]

### Changed

- **Breaking:** The certification file reports a key that it does not know as a problem.
```

[docs/updating.md](docs/updating.md) shows how an author uses the changelog.

## Content of the sample

The sample certification, "Git Essentials", is a made-up exam about everyday Git. Two rules apply to its content:

- Write every text yourself. Copy nothing from a course, a book, a practice test, or an exam.
- Check every fact against the [Git documentation](https://git-scm.com/docs). In a theory file, set `last_verified` to the day of the check.

`examples/sample/content/SOURCES.md` records where the content comes from. [docs/content-and-copyright.md](docs/content-and-copyright.md) has the full rules.

## Dependencies

Every `package.json` names exact versions, and the container images are pinned by tag and digest. `.npmrc` sets `min-release-age`, so npm does not install a release that is younger than that number of days.

The repository uses no update bot. `just deps-check` lists the updates that the project may take, for npm packages and for the pinned images, and changes nothing. It prints the steps as well:

1. Run `just deps-check`.
2. For an npm package, set the new versions in the `package.json` files. Then run `npm install` in `just shell`, so that `package-lock.json` follows.
3. For a container image, the script prints a line that starts with `pin:`. Copy the `image:tag@digest` text of that line over the old one in `docker/web/Dockerfile` or `compose.yaml`.
4. Run `just check` and `just test-e2e`.

The script never proposes a release that is younger than `min-release-age`. For an image, it lists such a release as too new for now.

The version of the Playwright image in `compose.yaml` must match the version of `@playwright/test` in `apps/web/package.json`. Update the two together. The script proposes the image that matches the package.

## Releases

A release is a version in four places, and a tag. A unit test fails while the places disagree.

1. Set the new version in `package.json`, `apps/web/package.json`, and `packages/content/package.json`, and as the default of `APP_VERSION` in `compose.yaml`.
2. Run `npm install` in `just shell`, so that `package-lock.json` follows.
3. In `CHANGELOG.md`, move the entries of `## [Unreleased]` under a new heading with the version and the date, such as `## [0.2.0] - 2027-01-15`. Leave `## [Unreleased]` in place, empty. At the end of the file, add the link of the new version and point the link of `Unreleased` to the new tag.
4. Run `just check` and `just test-e2e`.
5. Commit, then tag the commit with the version and a leading `v`, such as `v0.2.0`. [Updating](docs/updating.md) tells the owners of kits to merge these tags.

While the version starts with `0.`, any release may change a format or a command. Mark such an entry in the changelog with `**Breaking:**`.

## Bugs and proposals

Report a bug or propose a change in the [issue tracker of the repository](https://github.com/ailequal/study-rig/issues).

For a bug, give the command that you ran, its output, what you expected, and the versions of Docker and just. For a proposal, describe the problem first, then the change that you have in mind.

[docs/troubleshooting.md](docs/troubleshooting.md) covers the common failures of a kit.

## License

`study-rig` is under the MIT license, in [LICENSE](LICENSE). A contribution is under the same license.
