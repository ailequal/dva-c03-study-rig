---
title: Remotes
category: collaboration
subjects: [git clone, git remote, git fetch, git pull, git push]
outline: ["3.1.1", "3.1.2", "3.1.3"]
priority: high
last_verified: 2026-12-28
---

# Remotes

A remote is another copy of the repository, known by a short name and a URL. You exchange commits with it through three commands: fetch, pull, and push.

## Core concepts

- **Remote.** A name for the URL of another repository. A clone starts with one remote, called `origin`.
- **Remote-tracking branch.** A local reference such as `origin/main`. It records where the branch of the remote was at the last fetch. You do not commit to it.
- **Upstream branch.** The remote-tracking branch that a local branch is linked to. `git pull` and `git push` use it when you give no arguments, and `git status` compares the two.
- **Ahead and behind.** A local branch is ahead by the commits the upstream lacks, and behind by the commits it lacks itself.

## Details

### Cloning and managing remotes

```bash
git clone https://example.com/team/report.git   # copy a repository into a new folder
git clone --depth 1 <url>                       # copy the newest commit only
git remote -v                                   # list the remotes with their URLs
git remote add upstream <url>                   # add a second remote
git remote rename upstream source               # rename a remote
git remote set-url origin <url>                 # change the URL of a remote
git remote remove source                        # remove a remote
```

`git clone` creates the remote `origin`, a remote-tracking branch for every branch of the remote, and one local branch for the default branch, already linked to its upstream.

### Fetch, pull, push

```bash
git fetch                     # download new commits, update origin/* only
git fetch --prune             # also delete remote-tracking branches that are gone
git pull                      # fetch, then fast-forward the current branch
git pull --no-rebase          # fetch, then merge the upstream into the current branch
git pull --rebase             # fetch, then rebase the current branch onto the upstream
git push                      # upload the commits of the current branch
git push -u origin feature    # push a new branch and link it to its upstream
git push origin --delete feature   # delete a branch on the remote
```

`git fetch` never changes your local branches or your working tree. It is safe at any time.

A plain `git pull` only moves the branch forward. When your branch and the upstream both have commits of their own, it stops and asks how to combine them: with `--no-rebase` for a merge, or with `--rebase`. The setting `pull.rebase` makes one of them the default.

A push is rejected when the remote branch has commits that you do not have. Fetch and integrate them first, then push again.

`git push --force` overwrites the remote branch. `git push --force-with-lease` does the same only when the remote branch is still where your remote-tracking branch says it is. It then refuses to delete commits that someone else pushed in the meantime, as long as you have not fetched them since.

### Upstream branches

```bash
git branch -vv                             # each branch with its upstream, ahead and behind
git branch --set-upstream-to=origin/main   # link the current branch to an upstream
git switch feature                         # creates feature from origin/feature when only the remote has it
```

## Facts and numbers

| Item                                               | Value     | Notes                                              |
| -------------------------------------------------- | --------- | -------------------------------------------------- |
| Name of the remote that a clone creates            | `origin`  | Change it with `git clone -o <name>`               |
| Branches that a clone with `--depth` fetches       | 1         | `--depth` implies `--single-branch`                |
| Steps of `git pull`                                | 2         | A fetch, then a fast-forward, a merge, or a rebase |
| Option that links a branch while pushing           | `-u`      | Long form `--set-upstream`                         |
| Option that removes stale remote-tracking branches | `--prune` | On `git fetch`                                     |
| Shorthand for the upstream of the current branch   | `@{u}`    | Also `@{upstream}`                                 |

## Exam traps and tips

- **See what others pushed without changing your branch.** `git fetch`, then look at `origin/main`. A pull would also change your branch.
- **`git push` is rejected with "fetch first".** The remote has commits you lack. Run `git pull --rebase` or `git pull --no-rebase`, and push again.
- **`origin/main` is the branch on the server.** It is a local reference, updated only when you fetch, pull, or push.
- **A branch was deleted on the remote but `origin/feature` is still listed.** `git fetch --prune` removes the stale reference.
- **Force a push after a rebase without wiping a colleague's commits.** `git push --force-with-lease`, before you fetch again.
- **`git push` on a new branch fails with "no upstream branch".** Push once with `git push -u origin <branch>`.
- **`git pull` is one command.** It is a fetch followed by a second step: a fast-forward, a merge with `--no-rebase`, or a rebase with `--rebase`.
- **A plain `git pull` stops with "divergent branches".** Both sides have new commits. Say how to combine them: `git pull --rebase` or `git pull --no-rebase`.

## Compared with

| Need                                 | `git fetch` | `git pull`                                     |
| ------------------------------------ | ----------- | ---------------------------------------------- |
| Downloads new commits                | Yes         | Yes                                            |
| Updates the remote-tracking branches | Yes         | Yes                                            |
| Changes the current branch           | No          | Yes, with a fast-forward, a merge, or a rebase |
| Can stop on a conflict               | No          | Yes, with a merge or a rebase                  |

## References

- [git-clone](https://git-scm.com/docs/git-clone)
- [git-remote](https://git-scm.com/docs/git-remote)
- [git-fetch](https://git-scm.com/docs/git-fetch)
- [git-pull](https://git-scm.com/docs/git-pull)
- [git-push](https://git-scm.com/docs/git-push)
- [git-branch](https://git-scm.com/docs/git-branch)
