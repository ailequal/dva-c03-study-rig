---
title: The three areas
category: basics
subjects: [git status, git add, git restore, git rm, gitignore]
outline: ["1.1.1", "1.1.2", "1.1.3"]
priority: high
last_verified: 2026-12-28
---

# The three areas

A change passes through three places before it is part of the history: the working tree, the index, and the repository. Most everyday commands move content between two of them.

## Core concepts

- **Working tree.** The files you see and edit in the project folder.
- **Index.** The content of the next commit. It is also called the staging area. `git add` copies content from the working tree into the index.
- **Repository.** The commits and every other object, stored in the `.git` folder. `git commit` records the index as a new commit.
- **Tracked file.** A file that is in the index. Git reports its changes.
- **Untracked file.** A file in the working tree that Git does not know yet. It is never committed until you add it.

`git status` shows where each change is: staged for the next commit, changed but not staged, or untracked.

## Details

### Staging and unstaging

```bash
git add notes.md              # stage one file
git add .                     # stage every change below the current folder
git add -p                    # choose the parts of each change to stage
git restore --staged notes.md # unstage the file, keep the edit
git restore notes.md          # discard the unstaged edit of the file
```

A file can be staged and changed again. The index then holds the version of the last `git add`, and the working tree holds a newer one. A commit records the staged version only.

`git rm --cached notes.md` removes a file from the index and keeps it in the working tree. The file becomes untracked, and the next commit records its deletion.

### The short status

`git status -s` prints two letters per file. The first column is the index, the second is the working tree.

```console
$ git status -s
M  staged.md
 M edited.md
MM both.md
A  new.md
?? unknown.md
```

### Ignore rules

A `.gitignore` file lists patterns of files that Git must leave untracked. Each line is one pattern.

```ini
# A comment
*.log
build/
/config.local
!important.log
```

- A pattern without a slash matches at every level below the `.gitignore` file.
- A slash at the end matches folders only.
- A slash at the start, or in the middle, ties the pattern to the folder of the `.gitignore` file.
- An exclamation mark re-includes a file that an earlier pattern ignored.

Ignore rules apply to untracked files only. A file that is already tracked stays tracked until you remove it from the index with `git rm --cached`.

`git check-ignore -v <path>` prints the rule that ignores a path.

## Facts and numbers

| Item                              | Value               | Notes                                  |
| --------------------------------- | ------------------- | -------------------------------------- |
| Areas a change passes through     | 3                   | Working tree, index, repository        |
| Status code of an untracked file  | `??`                | In `git status -s`                     |
| Status code of an ignored file    | `!!`                | Shown only with `--ignored`            |
| Columns of the short status       | 2                   | The index first, then the working tree |
| Ignore file shared with the team  | `.gitignore`        | Committed like any other file          |
| Ignore file for one clone only    | `.git/info/exclude` | Never committed                        |
| Character that re-includes a file | `!`                 | At the start of the pattern            |

## Exam traps and tips

- **A tracked file is listed in `.gitignore` but still shows as modified.** Ignore rules do not apply to tracked files. Run `git rm --cached` on it, then commit.
- **A file was staged, then edited again.** The commit records the staged version. Run `git add` again to include the later edit.
- **Unstage a file without losing the edit.** `git restore --staged <file>`. Without `--staged`, the command discards the edit.
- **`!file` does not bring a file back.** A file cannot be re-included when its parent folder is ignored. Ignore the content of the folder with `folder/*`, not the folder.
- **Ignore a file in one clone only.** Use `.git/info/exclude`. A change to `.gitignore` would be shared with everyone.
- **Find out why a file is ignored.** `git check-ignore -v <path>` names the file and the line of the rule.

## Compared with

| Need                     | `git restore <file>` | `git restore --staged <file>`  | `git rm --cached <file>` |
| ------------------------ | -------------------- | ------------------------------ | ------------------------ |
| Changes the working tree | Yes                  | No                             | No                       |
| Changes the index        | No                   | Yes                            | Yes                      |
| The file stays tracked   | Yes                  | Yes, unless it was newly added | No                       |
| Typical use              | Discard an edit      | Unstage an edit                | Stop tracking a file     |

## References

- [git-status](https://git-scm.com/docs/git-status)
- [git-add](https://git-scm.com/docs/git-add)
- [git-restore](https://git-scm.com/docs/git-restore)
- [git-rm](https://git-scm.com/docs/git-rm)
- [gitignore](https://git-scm.com/docs/gitignore)
- [git-check-ignore](https://git-scm.com/docs/git-check-ignore)
