# Which command?

Items for the timed rounds: one requirement and three or four commands that are easy to mix up.

## QP-001

Undo a commit that is already pushed, without rewriting the history.

- A. `git revert`
- B. `git reset --hard`
- C. `git commit --amend`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** A revert adds a commit that undoes the change. A reset and an amend both replace commits that others already have.
- **Outline:** 3.2.1
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-revert](https://git-scm.com/docs/git-revert)

</details>

## QP-002

See what is staged for the next commit.

- A. `git diff`
- B. `git diff --staged`
- C. `git log -p`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** `--staged` compares the index with the last commit. Plain `git diff` shows only what is not staged.
- **Outline:** 1.2.3
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-diff](https://git-scm.com/docs/git-diff)

</details>

## QP-003

Set uncommitted work aside to switch branches, and bring it back later.

- A. `git clean`
- B. `git commit --amend`
- C. `git stash`
- D. `git restore`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** The stash saves the changes and clears the working tree. `git clean` and `git restore` discard work for good.
- **Outline:** 2.1.3
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-stash](https://git-scm.com/docs/git-stash)

</details>

## QP-004

Download the new commits of a remote without changing any local branch.

- A. `git pull`
- B. `git fetch`
- C. `git clone`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** A fetch updates the remote-tracking branches only. A pull also changes the current branch.
- **Outline:** 3.1.2
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-fetch](https://git-scm.com/docs/git-fetch)

</details>

## QP-005

Merge a branch and record a merge commit, also when a fast-forward is possible.

- A. `git merge --ff-only`
- B. `git merge --squash`
- C. `git merge --no-ff`
- D. `git rebase`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** `--no-ff` always records a merge commit. `--ff-only` never does, and a squash records an ordinary commit.
- **Outline:** 2.2.1
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>

## QP-006

Find the name of a commit that can no longer be reached from any branch.

- A. `git log --oneline`
- B. `git status`
- C. `git reflog`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** The reflog lists every commit that `HEAD` pointed at. `git log` follows the branches, so it does not reach the commit.
- **Outline:** 3.2.3
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-reflog](https://git-scm.com/docs/git-reflog)

</details>

## QP-007

Take a file out of the next commit and keep its edit in the working tree.

- A. `git restore --staged`
- B. `git restore`
- C. `git rm`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** `--staged` resets the index only. Plain `git restore` discards the edit, and `git rm` deletes the file.
- **Outline:** 1.1.2
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-restore](https://git-scm.com/docs/git-restore)

</details>

## QP-008

List the commits of the current branch, one line each.

- A. `git show`
- B. `git log --oneline`
- C. `git status -s`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** `--oneline` prints the short name and the summary line of each commit. `git show` prints one commit with its diff.
- **Outline:** 1.2.2
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-log](https://git-scm.com/docs/git-log)

</details>

## QP-009

Create a branch and check it out in one step.

- A. `git branch`
- B. `git switch -`
- C. `git switch -c`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** `-c` creates the branch and switches to it. `git branch` creates it and stays on the current branch.
- **Outline:** 2.1.1
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-switch](https://git-scm.com/docs/git-switch)

</details>

## QP-010

Put the commits of a local branch on top of the newest `main`, as one straight line.

- A. `git merge`
- B. `git rebase`
- C. `git revert`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Why:** A rebase applies the commits again on the new base. A merge joins the two histories and keeps both lines.
- **Outline:** 2.2.3
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-rebase](https://git-scm.com/docs/git-rebase)

</details>

## QP-011

Publish a new local branch and link it to its upstream.

- A. `git push -u`
- B. `git fetch --prune`
- C. `git pull --rebase`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Why:** `-u` pushes the branch and records its upstream. The other two only bring commits from the remote.
- **Outline:** 3.1.3
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-push](https://git-scm.com/docs/git-push)

</details>

## QP-012

Fix the message of the last commit, which is not pushed yet.

- A. `git revert`
- B. `git reset --hard`
- C. `git commit --amend`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Why:** Amending replaces the last commit with one that has the new message. A revert adds a second commit, and a hard reset discards the work.
- **Outline:** 3.2.2
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-commit](https://git-scm.com/docs/git-commit)

</details>
