# Matching pairs

Each set is a table of correct pairs. The application keeps the left column in order and shuffles the right one.

## MAT-001

Match each command to what it compares.

| Command                 | Compares                              |
| ----------------------- | ------------------------------------- |
| `git diff`              | The working tree with the index       |
| `git diff --staged`     | The index with the last commit        |
| `git diff HEAD`         | The working tree with the last commit |
| `git diff main feature` | The newest commits of two branches    |

<details>
<summary>Answer</summary>

- **Explanation:** Without arguments, `git diff` stops at the index, so it shows unstaged changes only. `--staged` shows the opposite half. The pair most often mixed up is plain `git diff` and `git diff HEAD`.
- **Outline:** 1.2.3
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-diff](https://git-scm.com/docs/git-diff)

</details>

## MAT-002

Match each command to what it undoes.

| Command                         | Effect                                                 |
| ------------------------------- | ------------------------------------------------------ |
| `git restore notes.md`          | Discards the unstaged edit of one file                 |
| `git restore --staged notes.md` | Unstages one file and keeps the edit                   |
| `git revert a1b2c3d`            | Adds a commit that undoes an earlier commit            |
| `git commit --amend`            | Replaces the last commit with a new one                |
| `git reset --hard HEAD~1`       | Moves the branch back and discards uncommitted changes |

<details>
<summary>Answer</summary>

- **Explanation:** Restore works on files, revert and amend on commits, and reset on the branch. Of the three commands that work on commits, revert is the only one that keeps the existing commits.
- **Outline:** 3.2.1
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-reset](https://git-scm.com/docs/git-reset)

</details>

## MAT-003

Match each command to what it does with a remote.

| Command     | Effect                                                              |
| ----------- | ------------------------------------------------------------------- |
| `git clone` | Copies a repository and names its source `origin`                   |
| `git fetch` | Downloads new commits and updates the remote-tracking branches only |
| `git pull`  | Fetches, then brings the current branch up to date                  |
| `git push`  | Uploads local commits and moves the branch of the remote            |

<details>
<summary>Answer</summary>

- **Explanation:** A fetch never touches a local branch. A pull is a fetch with one more step, a merge or a rebase when the branches have diverged. That step can stop on a conflict, and a fetch cannot.
- **Outline:** 3.1.2
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-pull](https://git-scm.com/docs/git-pull)

</details>
