# Your certification

This folder holds the study content of this kit: one certification. It is empty in the template.

To see the application with content first, run `just demo`. It starts the sample certification of `examples/sample/`.

To add your own exam, follow `docs/create-a-certification.md`. In short:

1. Run `just init` to create the starting files in this folder.
2. Describe the exam in `certification.yaml` and write its outline in `exam/outline.md`.
3. Add theory files, questions, and exercises.
4. Run `just check`, then `just up`.

Everything else in the repository belongs to the template. Keep your changes in this folder, so that a newer version of the template can be merged later.
