---
title: Undoing changes
category: collaboration
subjects: [git restore, git reset, git revert, git commit --amend, git reflog]
outline: ["3.2.1", "3.2.2", "3.2.3"]
priority: medium
last_verified: 2026-12-28
---

# Undoing changes

Git has a different command for each thing you may want to undo: an edit, a staged change, the last commit, or a commit that is already shared. The right one depends on where the change is and on who else has it.

## Core concepts

- **Discard.** Throw away an uncommitted change. Git keeps no copy of an edit that was never staged.
- **Rewrite.** Replace existing commits with new ones. Safe only for commits that nobody else has.
- **Revert.** Add a commit that does the opposite of an earlier one. The history grows, and nothing is rewritten.
- **Reflog.** A local list of the commits that `HEAD` and each branch pointed at. It finds commits that no branch names any more.

## Details

### Undo an uncommitted change

```bash
git restore notes.md            # discard the unstaged edit of one file
git restore --staged notes.md   # unstage the file, keep the edit
git restore --source=HEAD~2 notes.md   # take the file as it was two commits ago
git clean -n                    # list the untracked files that would be removed
git clean -f                    # remove the untracked files
git clean -fd                   # remove untracked files and folders
```

### Move a branch back with reset

`git reset <commit>` moves the current branch to another commit. The mode decides what happens to the index and the working tree.

```bash
git reset --soft HEAD~1    # undo the commit, keep its changes staged
git reset HEAD~1           # undo the commit, keep its changes unstaged (--mixed)
git reset --hard HEAD~1    # undo the commit and discard its changes
```

`--hard` also discards every uncommitted change to tracked files. A reset rewrites the branch, so use it on commits that are not pushed.

### Undo a shared commit with revert

```bash
git revert a1b2c3d         # add a commit that undoes a1b2c3d
git revert --no-commit a1b2c3d   # prepare the undo in the index, commit later
git revert -m 1 d4e5f6a    # undo a merge commit, relative to its first parent
```

### Change the last commit

```bash
git commit --amend -m "Fix the date format"   # replace the message
git add forgotten.md
git commit --amend --no-edit                  # add a file, keep the message
```

`--amend` does not edit the commit. It creates a new commit that replaces the old one, with a new name. Amend a commit only while it is not pushed.

### Recover with the reflog

```console
$ git reflog
e3f4a5b HEAD@{0}: reset: moving to HEAD~1
9c8d7e6 HEAD@{1}: commit: Add the summary table
```

The entry `HEAD@{1}` is where `HEAD` was one move ago. To get the commit back:

```bash
git branch rescue 9c8d7e6   # put a branch on the lost commit
git reset --hard HEAD@{1}   # or move the current branch back to it
```

The reflog is kept in your clone only. It is not pushed, and a fresh clone has none of the entries of the clone it came from.

## Facts and numbers

| Item                                                | Value      | Notes                                    |
| --------------------------------------------------- | ---------- | ---------------------------------------- |
| Default mode of `git reset`                         | `--mixed`  | Resets the index, keeps the working tree |
| Days a reflog entry is kept by default              | 90         | Setting `gc.reflogExpire`                |
| Days an unreachable reflog entry is kept by default | 30         | Setting `gc.reflogExpireUnreachable`     |
| Position of `HEAD` one move ago                     | `HEAD@{1}` | `HEAD@{0}` is the current position       |
| Parent of the current commit                        | `HEAD~1`   | Also `HEAD^`                             |
| Option to see what `git clean` would remove         | `-n`       | Long form `--dry-run`                    |
| Commits that `git revert` adds for one commit       | 1          | The reverted commit stays in the history |

## Exam traps and tips

- **Undo a commit that is already pushed.** `git revert`. A reset or an amend would rewrite a history that others have.
- **Undo the last commit but keep the work staged.** `git reset --soft HEAD~1`.
- **`git reset --hard` removed a commit you need.** Find its name with `git reflog`, then run `git reset --hard <name>`, or `git branch rescue <name>` to put a new branch on it.
- **`--amend` changed the name of the commit.** It always creates a new commit. After a push, others still have the old one.
- **Uncommitted edits lost by `git restore` or `git reset --hard`.** The reflog records commits only. An edit that was never staged, committed, or stashed cannot be recovered.
- **Remove untracked files.** `git clean`, not `git reset`. Run it with `-n` first, and add `-d` for folders.
- **Find a lost commit on another computer.** The reflog is local. Only the clone where the commit was made has the entry.

## Compared with

| Need                        | `git reset --soft` | `git reset --mixed` | `git reset --hard` |
| --------------------------- | ------------------ | ------------------- | ------------------ |
| Moves the branch            | Yes                | Yes                 | Yes                |
| Resets the index            | No                 | Yes                 | Yes                |
| Resets the working tree     | No                 | No                  | Yes                |
| State of the undone changes | Staged             | Unstaged            | Discarded          |

| Pair             | Difference                                                                      |
| ---------------- | ------------------------------------------------------------------------------- |
| Reset vs revert  | A reset removes commits from the branch, a revert adds a commit that undoes one |
| Amend vs revert  | An amend replaces the last commit, a revert keeps it and adds another           |
| Restore vs clean | Restore brings tracked files back, clean deletes untracked files                |

## References

- [git-restore](https://git-scm.com/docs/git-restore)
- [git-reset](https://git-scm.com/docs/git-reset)
- [git-revert](https://git-scm.com/docs/git-revert)
- [git-commit](https://git-scm.com/docs/git-commit)
- [git-reflog](https://git-scm.com/docs/git-reflog)
- [git-clean](https://git-scm.com/docs/git-clean)
- [git-gc](https://git-scm.com/docs/git-gc)
