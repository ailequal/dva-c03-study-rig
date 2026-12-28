---
title: Branches, HEAD, and the stash
category: branching
subjects: [git branch, git switch, git stash]
outline: ["2.1.1", "2.1.2", "2.1.3"]
priority: high
last_verified: 2026-12-28
---

# Branches, HEAD, and the stash

A branch is a name that points at one commit and moves forward with each new commit. Creating a branch copies nothing: it writes one small reference.

## Core concepts

- **Branch.** A movable name for a commit. The commits that can be reached from it, parent by parent, are "on" the branch.
- **`HEAD`.** The name of what is checked out now. It normally points at a branch, and a new commit moves that branch.
- **Detached `HEAD`.** `HEAD` points straight at a commit, not at a branch. New commits belong to no branch.
- **Stash.** A stack of saved, uncommitted changes. It clears the working tree without a commit.

## Details

### Everyday branch commands

```bash
git branch                    # list the local branches, the current one marked with *
git branch report             # create a branch at the current commit, stay where you are
git switch report             # check out a branch
git switch -c report          # create a branch and check it out
git switch -                  # go back to the branch you were on before
git branch -m summary         # rename the current branch
git branch -d report          # delete a branch that is fully merged
git branch -D report          # delete a branch, merged or not
git branch --show-current     # print the name of the current branch
```

`git checkout <branch>` and `git checkout -b <branch>` do the same as `git switch` and `git switch -c`. `git switch` only changes branches, so it cannot overwrite a file by accident.

Git refuses to switch when the switch would overwrite an uncommitted change. Commit the change or stash it first.

### A detached HEAD

`HEAD` becomes detached when you check out a commit, a tag, or a remote-tracking branch. `git switch` asks for `--detach` to do that, and `git checkout` does it without asking.

```bash
git switch --detach a1b2c3d   # look at an old commit
git switch -c experiment      # keep the commits made here on a new branch
git switch main               # or leave, and the commits made here have no name
```

Commits made on a detached `HEAD` are not lost at once, but nothing points at them after you leave. Create a branch before you switch away.

### The stash

```bash
git stash                     # save staged and unstaged changes of tracked files
git stash -u                  # also save untracked files
git stash list                # show the stack, newest first
git stash pop                 # apply the newest entry and remove it from the stack
git stash apply               # apply the newest entry and keep it on the stack
git stash drop                # remove the newest entry without applying it
```

After `git stash`, the working tree matches the last commit. `git stash pop` keeps the entry when applying it causes a conflict, so nothing is lost.

## Facts and numbers

| Item                                | Value       | Notes                                                 |
| ----------------------------------- | ----------- | ----------------------------------------------------- |
| Name of the newest stash entry      | `stash@{0}` | Older entries are `stash@{1}`, `stash@{2}`, and so on |
| Option to delete a merged branch    | `-d`        | Refuses when the branch is not fully merged           |
| Option to delete any branch         | `-D`        | Short for `--delete --force`                          |
| Option to rename a branch           | `-m`        | `-M` also replaces an existing branch of that name    |
| Option to stash untracked files too | `-u`        | Long form `--include-untracked`                       |
| Option to stash ignored files too   | `-a`        | Long form `--all`                                     |
| Shortcut for the previous branch    | `-`         | As in `git switch -`                                  |

## Exam traps and tips

- **`git branch report` did not change the current branch.** The command only creates the branch. Use `git switch -c report` to create it and check it out.
- **Git refuses `git branch -d`.** The branch has commits that are not merged into its upstream, or into the current branch when it has no upstream. Merge it first, or delete it with `-D` if the commits are not needed.
- **Commits made on a detached `HEAD` seem to vanish.** No branch points at them. Run `git switch -c <name>` before you leave, or find them in the reflog afterwards.
- **`git stash` left a new file behind.** The stash skips untracked files by default. Use `git stash -u`.
- **Apply a stash and keep it for another branch.** `git stash apply`. `git stash pop` removes the entry after it applies.
- **A branch is a copy of the files.** A branch is one reference to a commit. Creating one is instant, whatever the size of the project.
- **Checking out a tag or `origin/main`.** Both give a detached `HEAD`, because neither is a local branch. `git switch` needs `--detach` for them.

## Compared with

| Need                             | `git stash pop`              | `git stash apply`         |
| -------------------------------- | ---------------------------- | ------------------------- |
| Applies the saved changes        | Yes                          | Yes                       |
| Removes the entry from the stack | Yes, when it applies cleanly | No                        |
| Typical use                      | Go back to the same work     | Apply the same work twice |

## References

- [git-branch](https://git-scm.com/docs/git-branch)
- [git-switch](https://git-scm.com/docs/git-switch)
- [git-checkout](https://git-scm.com/docs/git-checkout)
- [git-stash](https://git-scm.com/docs/git-stash)
- [gitglossary](https://git-scm.com/docs/gitglossary)
