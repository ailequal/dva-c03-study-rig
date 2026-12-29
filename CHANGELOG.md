# Changelog

All notable changes to `study-rig` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/2.0.0/), and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html). While the version starts with `0.`, a release may change a format or a command. Such a change is marked **Breaking**.

## [Unreleased]

## [0.1.0] - 2026-12-29

### Added

- The study application: quizzes, an exam simulation, flashcards on a spaced schedule, recaps, ordering puzzles, find the bug, matching pairs, quick pick rounds, study paths, a progress map of the outline, and stats.
- The certification file, `content/certification.yaml`, which holds every exam value: names, outline levels, exam size, time and pass mark, question banks, theory categories, and exercises.
- Exam outlines of one to four levels, with exact, approximate, or ranged weights.
- The content toolkit: checks of every content format, cheatsheets, a theory index, a coverage report, and a study path in outline order, all generated from the content.
- `just check-content`, which checks the content and reports a generated file that is out of date.
- A draft mode, `draft: true`, in which the checks accept outline items without theory and an empty question bank.
- The scaffolding commands `just init`, `just new-topic`, and `just new-bank`.
- A welcome page in the application for a kit without a certification, and a page that lists the problems of a certification file or an outline that breaks a rule.
- The sample certification "Git Essentials" and `just demo`, which starts the application with it.
- Four skills for Claude Code: `tutor`, `write-topic`, `write-questions`, and `check-facts`.
- Backup, restore, and reset of the study progress.
- The documentation: a tutorial, guides, and references in `docs/`.
- A GitHub Actions workflow that runs the checks and the end-to-end tests on Linux.

[Unreleased]: https://github.com/ailequal/study-rig/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/ailequal/study-rig/releases/tag/v0.1.0
