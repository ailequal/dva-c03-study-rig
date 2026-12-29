---
title: Merge and rebase
category: branching
subjects: [git merge, git rebase]
outline: ["2.2.1", "2.2.2", "2.2.3"]
priority: high
last_verified: 2026-12-28
---

# Merge and rebase

Two commands bring the work of one branch into another. A merge joins two histories and keeps both. A rebase copies commits onto a new starting point and leaves one straight line.

## Core concepts

- **Fast-forward.** The current branch has no commit that the other branch lacks. Git moves the branch name forward and creates no commit.
- **Merge commit.** Both branches have commits of their own. Git combines them and records a commit with two parents.
- **Merge base.** The newest commit that both branches share. Git compares each branch with it to combine the changes.
- **Conflict.** Both branches changed the same lines, or one deleted a file that the other changed. Git stops and asks you to decide.
- **Rebase.** Git takes the commits of the current branch that the target lacks and applies them again on top of the target. The copies are new commits with new names.

## Details

### Merging

```bash
git switch main
git merge feature             # fast-forward when possible, a merge commit otherwise
git merge --no-ff feature     # always record a merge commit
git merge --ff-only feature   # stop unless a fast-forward is possible
git merge --squash feature    # stage the combined change, record no merge
git merge --abort             # give up a merge that stopped on a conflict
```

`git merge --squash` leaves the result in the index and the working tree. You commit it yourself, and the new commit has one parent, so the history does not show that the branch was merged.

### Resolving a conflict

Git marks each conflict in the file.

```text
<<<<<<< HEAD
The report is due on Friday.
=======
The report is due on Monday.
>>>>>>> feature
```

The part above `=======` is the current branch. The part below is the branch being merged. To resolve:

1. Run `git status` to list the unmerged paths.
2. Edit each file: keep what is right and delete the three marker lines.
3. Run `git add` on each resolved file.
4. Run `git commit`, or `git merge --continue`, to record the merge.

`git checkout --ours <file>` takes the whole file from the current branch, and `--theirs` takes it from the other branch.

### Rebasing

```bash
git switch feature
git rebase main               # apply the commits of feature again on top of main
git rebase --continue         # go on after a conflict is resolved and staged
git rebase --skip             # leave out the commit that conflicts
git rebase --abort            # return to the state before the rebase
git rebase -i HEAD~3          # reorder, combine, reword, or drop the last three commits
```

A rebase gives every copied commit a new name. Anyone who already has the old commits now has a different history. Rebase commits that only you have, and merge or revert commits that are already shared.

During a rebase, "ours" and "theirs" swap. "Ours" is the branch you rebase onto, and "theirs" is the commit of your own branch that is being applied.

## Facts and numbers

| Item                                        | Value        | Notes                                               |
| ------------------------------------------- | ------------ | --------------------------------------------------- |
| Parents of a merge commit                   | 2            | More when several branches are merged at once       |
| Commits created by a fast-forward           | 0            | Only the branch name moves                          |
| Length of a conflict marker                 | 7 characters | `<<<<<<<`, `=======`, `>>>>>>>`                     |
| Marker lines of one conflict                | 3            | 4 with the `diff3` style, which adds the base       |
| Option that forbids a fast-forward          | `--no-ff`    | A merge commit is always recorded                   |
| Option that allows only a fast-forward      | `--ff-only`  | The merge stops otherwise                           |
| First command of an interactive rebase list | `pick`       | Others: `reword`, `edit`, `squash`, `fixup`, `drop` |

## Exam traps and tips

- **Keep a record that a branch was merged, even when a fast-forward is possible.** `git merge --no-ff`.
- **The history must stay a straight line.** Rebase the branch onto the target, then merge with `--ff-only`.
- **Rebase a branch that is already pushed and shared.** Do not. The copies get new names, and everyone else keeps the old commits. Merge the branch, or revert the commits.
- **"Ours" during a rebase.** It is the branch you rebase onto, the opposite of a merge.
- **A merge stopped on a conflict and you want out.** `git merge --abort` goes back to the state before the merge. Commit or stash your own changes before a merge, because the abort may not bring them back.
- **After `git merge --squash`, the branch still looks unmerged.** A squash records no merge. `git branch -d` refuses a branch that was never pushed, so delete it with `-D`.
- **Resolving a conflict is not finished after editing the file.** Stage the file with `git add`, then commit.

## Compared with

| Need                                      | Merge                           | Rebase                |
| ----------------------------------------- | ------------------------------- | --------------------- |
| Keeps the existing commits unchanged      | Yes                             | No, it creates copies |
| Shape of the history                      | Branches and joins stay visible | One straight line     |
| Safe for commits that others already have | Yes                             | No                    |
| Conflicts are resolved                    | Once, in the merge commit       | Commit by commit      |

## References

- [git-merge](https://git-scm.com/docs/git-merge)
- [git-rebase](https://git-scm.com/docs/git-rebase)
- [git-checkout](https://git-scm.com/docs/git-checkout)
- [gitglossary](https://git-scm.com/docs/gitglossary)
