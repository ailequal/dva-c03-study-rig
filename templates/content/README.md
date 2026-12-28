# Your certification

This folder holds the study content of this kit: one certification. In the template it holds this page only.

To see the application with content first, run `just demo`. It starts the sample certification of `examples/sample/`.

To add your own exam, follow `docs/create-a-certification.md`. In short:

1. Run `just init`. It creates the starting files in this folder, with placeholder values.
2. Describe the exam in `certification.yaml`, and write its outline in `exam/outline.md`.
3. Add theory files with `just new-topic <category>/<name>`, and write questions in `questions/`.
4. Run `just content-build` and `just check`, then `just up`.

| Folder or file       | Content                                                        |
| -------------------- | -------------------------------------------------------------- |
| `certification.yaml` | The description of the exam                                    |
| `exam/`              | The exam format and the outline                                |
| `theory/`            | One file per topic, in one folder per category                 |
| `questions/`         | One file per question bank                                     |
| `exercises/`         | Ordering puzzles, find the bug, matching pairs, and quick pick |
| `paths/`             | Study paths: the theory files in a reading order               |
| `cheatsheets/`       | Review sheets, generated from the theory files                 |
| `study/`             | Resources and notes on how to study                            |
| `SOURCES.md`         | Where the content comes from                                   |

Everything else in the repository belongs to the template. Keep your changes in this folder, so that a newer version of the template can be merged later.
