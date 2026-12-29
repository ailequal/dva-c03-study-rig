# Commands of study-rig.
#
# Run `just` to list the recipes. Needs just 1.55 or later and Docker.
# Every command runs in a container, so the host needs no Node.js.
# Manual: https://just.systems/man/en/

set minimum-version := '1.55.0'
set default-list
# A recipe prints its result, not the Docker command behind it.
set quiet
# A `.env` file next to this one may hold WEB_PORT and DEMO_PORT. Docker Compose reads it too.
set dotenv-load

# One-off commands run in the development image. `--progress quiet` and `-T`
# keep the output plain, so it can be redirected to a file.

tools := "docker compose --progress quiet --profile tools run --rm -T tools"
content := tools + " npm run --silent content --"

# The same commands on the sample certification in examples/sample.

sample := "docker compose --progress quiet --profile tools run --rm -T -e CONTENT_ROOT=examples/sample tools npm run --silent content --"

# Install the dependencies from the lockfile into the development volumes
[group('app')]
install:
    {{ tools }} npm ci

# Start the development server with live reload on http://localhost:3000
[group('app')]
dev: down
    docker compose --profile dev up --build dev

# Start the development server with the sample certification, to work on the template itself. Its progress is not kept
[group('app')]
dev-sample: down
    docker compose --profile dev run --rm --build --service-ports -e CONTENT_ROOT=/workspace/examples/sample -e DATA_DIR=/tmp/sample-progress dev

# Build the production image of the application
[group('app')]
build:
    docker compose build web

# Build and start the application on http://localhost:3000, and wait until it is healthy
[group('app')]
up:
    docker compose up --build --detach --wait web

# Start the application with the sample certification on http://localhost:3001, to try it. Its progress is not kept
[group('app')]
demo:
    docker compose --profile demo up --build --detach --wait demo
    @echo "The demo runs on http://localhost:${DEMO_PORT:-3001} with the sample certification. Stop it with 'just down'."

# Stop and remove every container of the project, the demo included. Your progress in data/ stays
[group('app')]
down:
    docker compose --profile dev --profile tools --profile e2e --profile demo down --remove-orphans

# Remove every container, volume, and image of the project, to free disk space or uninstall. Your progress in data/ stays
[group('app')]
[confirm("Remove the containers, volumes, and images of this project? Your progress in data/ stays. Type y to continue")]
clean:
    docker compose --profile dev --profile tools --profile e2e --profile demo down --volumes --rmi local --remove-orphans
    @echo "Removed. 'just up' builds everything again. To uninstall completely, back up data/ if you want it, then delete this folder."

# Follow the logs of the application
[group('app')]
logs:
    docker compose logs --follow web

# Show the state of the containers
[group('app')]
ps:
    docker compose ps --all

# Open a shell in the development image
[group('app')]
shell:
    docker compose --profile tools run --rm tools bash

# Install the dependencies into the development volumes when any is missing, as on a fresh clone
[private]
ensure-deps:
    {{ tools }} sh -c 'npm ls --workspaces --include-workspace-root --depth=0 > /dev/null 2>&1 || npm ci --no-fund --no-audit'

# Back up the study progress to data/backups/, also while the application runs
[group('data')]
db-backup: ensure-deps
    {{ tools }} node apps/web/scripts/db-backup.ts /workspace/data

# Replace the study progress with a backup, for example one from another computer. The current progress is saved first
[group('data')]
[confirm("Replace the study progress in data/ with this backup? The current progress is saved to data/backups/ first. Type y to continue")]
db-restore file: ensure-deps
    #!/usr/bin/env bash
    set -uo pipefail
    # The development server uses the same data/ folder, so it stops too.
    docker compose --profile dev stop web dev
    # The path counts from where the command runs, and the tools container sees the repository as its working folder.
    {{ tools }} node apps/web/scripts/db-restore.ts /workspace/data {{ quote(replace(join(invocation_directory(), file), justfile_directory() + '/', '')) }}
    status=$?
    # The application starts again also after a refused restore, with the progress it had.
    docker compose up --build --detach --wait web || status=$((status == 0 ? 1 : status))
    exit $status

# Delete the study progress in data/ after a confirmation. Back it up first with `just db-backup`
[group('data')]
[confirm("Delete all study progress in data/progress.sqlite? This cannot be undone. Type y to continue")]
db-reset:
    docker compose --profile dev stop web dev
    rm -f data/progress.sqlite data/progress.sqlite-wal data/progress.sqlite-shm
    @echo "Progress deleted. Run 'just up' to start the application with empty progress."

# List the updates the project may take (npm packages and pinned images), each at least min-release-age old. Changes nothing
[group('maintenance')]
deps-check: ensure-deps
    {{ tools }} node scripts/deps-check.ts

# Run every check: content, lint, formatting, types, and unit tests
[group('check')]
check: ensure-deps check-docs check-questions check-sample lint format-check typecheck test
    echo "Every check passed."

# Regenerate the generated content, then run every check
[group('check')]
all: content-build check

# Lint the code with Oxlint, including the type-aware rules
[group('check')]
lint:
    {{ tools }} npm run --silent lint

# Check the formatting of code and Markdown without changing files
[group('check')]
format-check:
    {{ tools }} npm run --silent format:check

# Type-check every package
[group('check')]
typecheck:
    {{ tools }} npm run --silent typecheck

# Run the unit tests
[group('check')]
test:
    {{ tools }} npm run --silent test

# Run the end-to-end tests against a fresh production container with empty progress
[group('check')]
test-e2e: ensure-deps
    docker compose --profile e2e build web-test
    docker compose --profile e2e rm --stop --force web-test
    docker compose --profile e2e run --rm e2e; status=$?; docker compose --profile e2e rm --stop --force web-test; exit $status

# Format code and Markdown with Oxfmt
[group('check')]
format:
    {{ tools }} npm run --silent format

# Format the given files with Oxfmt
[group('check')]
format-md +paths:
    {{ tools }} npx oxfmt {{ paths }}

# Create the starting files of your certification in content/. Files that exist stay as they are
[group('content')]
init: ensure-deps
    {{ content }} init

# Create a theory file from the template, for example `just new-topic units/base-units "The seven base units"`
[group('content')]
new-topic topic title="": ensure-deps
    {{ content }} new-topic {{ quote(topic) }} {{ if title == "" { "" } else { quote(title) } }}

# Create a question bank and add it to the certification file, for example `just new-bank X extra.md "Extra questions"`
[group('content')]
new-bank prefix file title="": ensure-deps
    {{ content }} new-bank {{ quote(prefix) }} {{ quote(file) }} {{ if title == "" { "" } else { quote(title) } }}

# Check your content only: the docs check and the questions check, without the checks of the code
[group('content')]
check-content: ensure-deps
    {{ content }} check

# Check the docs: structure, links, theory frontmatter, outline coverage
[group('content')]
check-docs:
    {{ content }} check-docs

# Check the question banks and the exercises against their formats
[group('content')]
check-questions:
    {{ content }} check-questions

# Check the sample certification in examples/sample
[group('content')]
check-sample:
    {{ sample }} check

# Regenerate the generated files of the sample certification
[group('content')]
sample-build:
    {{ sample }} build

# Fetch every Reference URL of the question banks and the exercises, and report dead links (needs network)
[group('content')]
check-links:
    {{ content }} links

# Regenerate every generated content file: cheatsheets, theory index, outline path, question coverage
[group('content')]
content-build: ensure-deps
    {{ content }} build

# Regenerate the cheatsheets, the theory index, and the path in outline order from the theory files
[group('content')]
build-docs:
    {{ content }} build-docs

# Regenerate content/questions/coverage.md from the question banks
[group('content')]
coverage:
    {{ content }} coverage

# Print the flashcard counts per type and every table row or item that gives no card
[group('content')]
cards:
    {{ content }} cards

# List the theory files by the date they are due for a recheck against the primary source
[group('content')]
recheck:
    {{ content }} recheck

# List the facts that are still marked as unverified in the docs
[group('content')]
unverified:
    @grep -rn "unverified" content/theory --include='*.md' --exclude='README.md' 2> /dev/null || echo "No unverified markers."

# Print question counts per bank: type, status, and domain share
[group('questions')]
stats:
    @{{ content }} stats

# Print the outline with question counts per bank
[group('questions')]
categories:
    @{{ content }} categories

# Print the question IDs under an outline item at any level, for example `just ids 2.3` or `just ids 1.2 4.1`
[group('questions')]
ids +selectors:
    @{{ content }} ids {{ selectors }}

# Print every question bank as JSON, for example `just export > data/questions.json`
[group('questions')]
export:
    @{{ content }} export

# Show one question with its answer, for example `just show Q-014`
[group('questions')]
show id:
    @{{ content }} show {{ id }}
