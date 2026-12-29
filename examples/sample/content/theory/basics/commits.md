---
title: Commits and history
category: basics
subjects: [git commit, git log, git show, git diff]
outline: ["1.2.1", "1.2.2", "1.2.3"]
priority: high
last_verified: 2026-12-28
---

# Commits and history

A commit is a snapshot of the whole project with a message, an author, and a link to the commit before it. The history is the chain of these links.

## Core concepts

- **Snapshot.** A commit records the content of every tracked file as it is in the index. It does not store a list of changes. Git computes a diff when you ask for one.
- **Parent.** Each commit names the commit it follows. The first commit of a repository has no parent, and a merge commit has two or more.
- **Object name.** Git names a commit by the hash of its content. Any change to the content, the message, or the parent gives another name.
- **Author and committer.** The author wrote the change. The committer recorded it. They can differ when one person rebases or applies the commit of another.

## Details

### Creating a commit

```bash
git commit -m "Fix the date format in the report"  # commit the index
git commit                                         # write the message in the editor
git commit -a -m "Update the changelog"            # stage tracked files first, then commit
```

`git commit -a` stages the changed and the deleted tracked files. It does not add untracked files.

A commit message starts with a short summary line, then a blank line, then the details. Many commands show only the summary line, so it must make sense on its own.

### Reading the history

```bash
git log                       # newest first, with hash, author, date, message
git log --oneline             # one line per commit
git log --oneline --graph     # with the shape of branches and merges
git log -3                    # the last three commits
git log -p notes.md           # the commits that changed one file, with their diffs
git log --author="Ada"        # commits of one author
git log main..feature         # commits on feature that main does not have
git show a1b2c3d              # one commit: message and diff
git show HEAD~2:notes.md      # one file as it was two commits ago
```

`HEAD~1` is the parent of the current commit, and `HEAD~2` is the commit before that. `HEAD^` is also the first parent.

### Comparing versions

```bash
git diff                # working tree against the index: what is not staged
git diff --staged       # index against the last commit: what the next commit holds
git diff HEAD           # working tree against the last commit: both together
git diff main feature   # the tips of two branches
git diff main...feature # what feature changed since it left main
```

`--cached` is another name for `--staged`.

## Facts and numbers

| Item                                 | Value                  | Notes                                                |
| ------------------------------------ | ---------------------- | ---------------------------------------------------- |
| Length of a full SHA-1 object name   | 40 hexadecimal digits  | Any unique prefix of at least 4 digits also names it |
| Length of a full SHA-256 object name | 64 hexadecimal digits  | In a repository created with the SHA-256 format      |
| Suggested length of the summary line | 50 characters or fewer | Followed by a blank line                             |
| Parents of the first commit          | 0                      | It is called a root commit                           |
| Parents of an ordinary commit        | 1                      |                                                      |
| Parents of a merge commit            | 2 or more              | More than 2 is an octopus merge                      |
| Order of `git log`                   | Newest first           | `--reverse` shows the oldest first                   |

## Exam traps and tips

- **`git diff` prints nothing after `git add`.** Plain `git diff` shows unstaged changes only. Use `git diff --staged` to see what is staged.
- **`git commit -a` left a new file out.** The option stages tracked files only. Run `git add` on a new file first.
- **See what the next commit will contain.** `git diff --staged`, or `git status` for the list of files.
- **List the commits of a branch that are not on `main` yet.** `git log main..feature`. Two dots mean "reachable from the right side, not from the left".
- **Two dots or three dots in `git diff`.** `git diff main..feature` compares the two tips. `git diff main...feature` compares feature with the commit where it left main.
- **A commit stores changes.** It stores a snapshot. The diff you see is computed against the parent.
- **Show the history of one file only.** Add the path after the options: `git log -- notes.md`.

## Compared with

| Command                 | Left side     | Right side       | Shows                                   |
| ----------------------- | ------------- | ---------------- | --------------------------------------- |
| `git diff`              | Index         | Working tree     | Changes that are not staged             |
| `git diff --staged`     | Last commit   | Index            | Changes that are staged                 |
| `git diff HEAD`         | Last commit   | Working tree     | Staged and unstaged changes             |
| `git diff main feature` | Tip of `main` | Tip of `feature` | Everything that differs between the two |

## References

- [git-commit](https://git-scm.com/docs/git-commit)
- [git-log](https://git-scm.com/docs/git-log)
- [git-show](https://git-scm.com/docs/git-show)
- [git-diff](https://git-scm.com/docs/git-diff)
- [gitrevisions](https://git-scm.com/docs/gitrevisions)
- [gitglossary](https://git-scm.com/docs/gitglossary)
