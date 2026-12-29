# Find the bug

Each snippet has exactly one defective line. The learner picks it in two tries.

## BUG-001

A team wants Git to ignore everything in `dist/` except `dist/keep.txt`. With this `.gitignore`, the file `dist/keep.txt` is still ignored.

```text
# Build output
dist/
!dist/keep.txt
*.log
node_modules/
```

<details>
<summary>Answer</summary>

- **Line:** 2
- **Fix:** `dist/*`
- **Explanation:** A file cannot be re-included when its parent folder is ignored. `dist/*` ignores the content of the folder and leaves the folder itself, so the negation on the next line works. That line looks suspect, but it is correct.
- **Outline:** 1.1.3
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [gitignore](https://git-scm.com/docs/gitignore)

</details>

## BUG-002

This script must publish a fix on its own new branch and link the branch to its upstream. After it runs, the remote has no branch `fix/typo`.

```bash
#!/usr/bin/env bash
set -euo pipefail

git switch -c fix/typo
git add README.md
git commit -m "Fix a typo in the README"
git push origin main
```

<details>
<summary>Answer</summary>

- **Line:** 7
- **Fix:** `git push -u origin fix/typo`
- **Explanation:** The last line pushes the local `main`, which has no new commit, so the new branch never reaches the remote. The fix pushes the new branch, and `-u` links it to its upstream. The `git switch -c` line is correct: it creates the branch before the commit.
- **Outline:** 3.1.2
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-push](https://git-scm.com/docs/git-push)

</details>

## BUG-003

A developer adds the alias `unstage` to the Git configuration. It must take a file out of the index and leave the working tree alone. When they run `git unstage notes.md`, their unstaged edits to the file are gone.

```ini
[user]
    name = Sample Author
    email = author@example.com
[alias]
    last = log -1 HEAD
    unstage = restore --source HEAD
[pull]
    rebase = true
```

<details>
<summary>Answer</summary>

- **Line:** 6
- **Fix:** `unstage = restore --staged`
- **Explanation:** Without `--staged`, `git restore` writes to the working tree, so the alias replaces the file with its last committed version. `--staged` restores the index only. The `--source HEAD` part is not the fault by itself: the missing `--staged` is.
- **Outline:** 1.1.2
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-restore](https://git-scm.com/docs/git-restore)

</details>
