# Theory

One file per topic, grouped by category. Each file follows the same sections, so the toolkit can build the cheatsheets and the flashcards from it.

The table below is generated. Edit the theory files, then run `just content-build`.

<!-- index:start -->

### Basics

| Topic                                    | Subjects                                            | Priority | Skills              |
| ---------------------------------------- | --------------------------------------------------- | -------- | ------------------- |
| [Commits and history](basics/commits.md) | git commit, git log, git show, git diff             | high     | 1.2.1, 1.2.2, 1.2.3 |
| [The three areas](basics/three-areas.md) | git status, git add, git restore, git rm, gitignore | high     | 1.1.1, 1.1.2, 1.1.3 |

### Branching and merging

| Topic                                                  | Subjects                          | Priority | Skills              |
| ------------------------------------------------------ | --------------------------------- | -------- | ------------------- |
| [Branches, HEAD, and the stash](branching/branches.md) | git branch, git switch, git stash | high     | 2.1.1, 2.1.2, 2.1.3 |
| [Merge and rebase](branching/merge-and-rebase.md)      | git merge, git rebase             | high     | 2.2.1, 2.2.2, 2.2.3 |

### Collaboration and recovery

| Topic                                               | Subjects                                                           | Priority | Skills              |
| --------------------------------------------------- | ------------------------------------------------------------------ | -------- | ------------------- |
| [Remotes](collaboration/remotes.md)                 | git clone, git remote, git fetch, git pull, git push               | high     | 3.1.1, 3.1.2, 3.1.3 |
| [Undoing changes](collaboration/undoing-changes.md) | git restore, git reset, git revert, git commit --amend, git reflog | medium   | 3.2.1, 3.2.2, 3.2.3 |

<!-- index:end -->
