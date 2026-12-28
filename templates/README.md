# Templates

The starting files of a kit. The scaffolding commands copy them into `content/`, and fill the placeholders in double braces.

| File or folder | Used by          | Becomes                                             |
| -------------- | ---------------- | --------------------------------------------------- |
| `content/`     | `just init`      | The same files in `content/`, when they are missing |
| `topic.md`     | `just new-topic` | A theory file in `content/theory/<category>/`       |
| `bank.md`      | `just new-bank`  | A question bank in `content/questions/`             |

These files belong to the template. To change what a new file of your kit starts with, edit the file after the command created it.
