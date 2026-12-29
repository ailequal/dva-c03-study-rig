# Sample bank

41 practice questions for the Git Essentials sample exam. Every question was written for this kit and checked against the Git documentation on 2026-12-28.

The answer of each question sits in a collapsed block, so you can test yourself in a Markdown viewer. [Coverage](coverage.md) shows how the questions spread over the outline.

## Q-001

A developer edits `report.md` and runs `git add report.md`. Where is the new content of the file at this point?

- A. In the working tree only
- B. In the working tree and in the index
- C. In a new commit
- D. In the stash

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because `git add` copies the content from the working tree into the index, and the file stays in the working tree. A is wrong because that was the state before `git add`. C is wrong because only `git commit` creates a commit. D is wrong because only `git stash` writes to the stash.
- **Outline:** 1.1.1
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-add](https://git-scm.com/docs/git-add)

</details>

## Q-002

Which statement about an untracked file is correct?

- A. `git commit -a` includes it in the next commit
- B. Git deletes it when you switch to another branch
- C. `git status` lists it, and no commit includes it until you add it
- D. Git ignores it until it is listed in `.gitignore`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because Git reports an untracked file and leaves it out of every commit until `git add` puts it in the index. A is wrong because `-a` stages tracked files only. B is wrong because a switch leaves untracked files in place. D is wrong because `.gitignore` hides a file from the status, it does not make Git notice it.
- **Outline:** 1.1.1
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-status](https://git-scm.com/docs/git-status)

</details>

## Q-003

A developer runs the short status.

```console
$ git status -s
MM report.md
?? notes.md
```

What does the output say about `report.md`?

- A. It has staged changes, and more changes that are not staged
- B. It has a merge conflict
- C. It was modified in two commits
- D. It is modified and untracked

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because the first column is the index and the second is the working tree, and `M` in both means a staged change and a later unstaged one. B is wrong because a conflict shows codes such as `UU`. C is wrong because the status says nothing about past commits. D is wrong because `??` marks an untracked file, as for `notes.md`.
- **Outline:** 1.1.1
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-status](https://git-scm.com/docs/git-status)

</details>

## Q-004

A developer staged `secrets.txt` by mistake and has not committed yet. The file must leave the index and stay unchanged in the working tree. Which command meets these requirements?

- A. `git restore secrets.txt`
- B. `git clean -f secrets.txt`
- C. `git reset --hard`
- D. `git restore --staged secrets.txt`

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because `--staged` restores the index only, so the file is unstaged and its content stays. A is wrong because without `--staged` the command restores the working tree. B is wrong because `git clean` deletes untracked files from the working tree. C is wrong because a hard reset also resets the working tree.
- **Outline:** 1.1.2
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-restore](https://git-scm.com/docs/git-restore)

</details>

## Q-005

A file holds two unrelated fixes. The developer wants one commit for each fix. Which command stages only a part of the changes in the file?

- A. `git add -A`
- B. `git add -p`
- C. `git commit -a`
- D. `git add .`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because `-p` shows each part of the change and asks whether to stage it. A and D are wrong because they stage whole files. C is wrong because it stages every changed tracked file and commits at once.
- **Outline:** 1.1.2
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-add](https://git-scm.com/docs/git-add)

</details>

## Q-006

A developer runs `git add app.py`, edits `app.py` again, and runs `git commit -m "Update the parser"`. Which statements are correct? (Select TWO.)

- A. The commit holds `app.py` as it was when `git add` ran
- B. The commit holds the latest edit of `app.py`
- C. After the commit, `git status` shows `app.py` as modified
- D. Git refuses the commit because the file changed after `git add`
- E. The commit is empty

<details>
<summary>Answer</summary>

- **Answer:** A, C
- **Explanation:** A is correct because a commit records the index, which holds the version of the last `git add`. C is correct because the later edit is still in the working tree only. B is wrong because that edit was never staged. D is wrong because Git accepts a file that differs between the index and the working tree. E is wrong because the first change was staged.
- **Outline:** 1.1.2
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [git-commit](https://git-scm.com/docs/git-commit)

</details>

## Q-007

The file `.env` was committed months ago. A developer adds `.env` to `.gitignore`, but `git status` still reports every change to the file. The file must stay on disk, and Git must stop tracking it. What should the developer do?

- A. Run `git rm --cached .env`, then commit
- B. Run `git restore .env`
- C. Run `git check-ignore -v .env`
- D. Move the `.env` line to the top of `.gitignore`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because ignore rules apply to untracked files only, and `git rm --cached` removes the file from the index while keeping it on disk. B is wrong because it discards the edits and the file stays tracked. C is wrong because it only prints the matching rule. D is wrong because the order of the rules does not matter for a tracked file.
- **Outline:** 1.1.3
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [gitignore](https://git-scm.com/docs/gitignore)

</details>

## Q-008

A team wants Git to ignore everything in `logs/` except `logs/keep.log`.

```ini
logs/
!logs/keep.log
```

With these rules, `logs/keep.log` is still ignored. Which change fixes it?

- A. Put the line `!logs/keep.log` first
- B. Replace `!logs/keep.log` with `!keep.log`
- C. Replace `logs/` with `logs/*`
- D. Add a slash at the start of both lines

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because a file cannot be re-included when its parent folder is ignored, and `logs/*` ignores the content of the folder, not the folder. A is wrong because a later rule wins, so the negation must come after. B and D are wrong because the folder itself would still be ignored.
- **Outline:** 1.1.3
- **Topic:** [The three areas](../theory/basics/three-areas.md)
- **Reference:** [gitignore](https://git-scm.com/docs/gitignore)

</details>

## Q-009

A working tree has three changes: the tracked file `index.html` is edited, the tracked file `old.css` is deleted, and `new.js` is a new, untracked file. The developer runs `git commit -a -m "Clean up"`. What does the commit record?

- A. The edit of `index.html` only
- B. All three changes
- C. Nothing, because nothing was staged with `git add`
- D. The edit of `index.html` and the deletion of `old.css`

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because `-a` stages the modified and the deleted tracked files before the commit. A is wrong because deletions of tracked files are staged too. B is wrong because an untracked file is never staged by `-a`. C is wrong because `-a` does the staging.
- **Outline:** 1.2.1
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-commit](https://git-scm.com/docs/git-commit)

</details>

## Q-010

Which layout of a commit message follows the convention that Git commands rely on?

- A. The details first, then a summary on the last line
- B. A short summary line, a blank line, then the details
- C. One long line with everything
- D. A summary line that starts with the name of the branch

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because Git treats the text up to the first blank line as the title of the commit, and commands such as `git log --oneline` show only that line. A and C are wrong because they give no short title. D is wrong because no command expects a branch name there.
- **Outline:** 1.2.1
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-commit](https://git-scm.com/docs/git-commit)

</details>

## Q-011

What does a commit record?

- A. The lines that changed since the parent commit
- B. The files that changed since the parent commit
- C. A snapshot of every tracked file as it is in the index, with a link to its parent
- D. The working tree, with untracked files

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because a commit points at a full snapshot of the index and names its parent. A and B are wrong because Git computes differences on demand and does not store them as the commit. D is wrong because untracked files are not in the index.
- **Outline:** 1.2.1
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [gitglossary](https://git-scm.com/docs/gitglossary)

</details>

## Q-012

Which command shows the last five commits, one line each?

- A. `git log --oneline -5`
- B. `git show -5`
- C. `git status -5`
- D. `git diff --oneline -5`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because `--oneline` prints the short name and the summary line, and `-5` limits the list to five commits. B is wrong because `git show` prints each commit with its diff. C and D are wrong because neither command lists commits.
- **Outline:** 1.2.2
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-log](https://git-scm.com/docs/git-log)

</details>

## Q-013

A developer wants to list the commits that are on `feature` and not yet on `main`. Which command does that?

- A. `git log feature..main`
- B. `git log main feature`
- C. `git diff main feature`
- D. `git log main..feature`

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because `main..feature` means the commits that can be reached from `feature` and not from `main`. A is wrong because it lists the opposite set. B is wrong because it lists the commits of both branches. C is wrong because it shows a difference between two snapshots, not a list of commits.
- **Outline:** 1.2.2
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [gitrevisions](https://git-scm.com/docs/gitrevisions)

</details>

## Q-014

A reviewer wants to see the message of commit `a1b2c3d` and the change it made. Which command shows both?

- A. `git diff a1b2c3d`
- B. `git show a1b2c3d`
- C. `git log a1b2c3d`
- D. `git status a1b2c3d`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because `git show` prints the message of a commit and its diff against the parent. A is wrong because it compares the working tree with that commit. C is wrong because it lists the history that ends at that commit, without diffs. D is wrong because `git status` reports the working tree and takes no commit.
- **Outline:** 1.2.2
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-show](https://git-scm.com/docs/git-show)

</details>

## Q-015

A developer stages every change with `git add .` and then runs `git diff`, which prints nothing. Which command shows what the next commit will contain?

- A. `git diff --staged`
- B. `git diff HEAD~1`
- C. `git log -p`
- D. `git show`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because `--staged` compares the index with the last commit. Plain `git diff` compares the working tree with the index, and they are equal after `git add .`. B is wrong because it compares the working tree with the commit before the last one. C and D are wrong because they show commits that already exist.
- **Outline:** 1.2.3
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-diff](https://git-scm.com/docs/git-diff)

</details>

## Q-016

Which commands include changes that are not staged in their output? (Select TWO.)

- A. `git diff`
- B. `git diff --staged`
- C. `git diff HEAD`
- D. `git diff main feature`
- E. `git show HEAD`

<details>
<summary>Answer</summary>

- **Answer:** A, C
- **Explanation:** A is correct because it compares the working tree with the index. C is correct because it compares the working tree with the last commit, so it shows staged and unstaged changes. B is wrong because it stops at the index. D and E are wrong because they compare commits only.
- **Outline:** 1.2.3
- **Topic:** [Commits and history](../theory/basics/commits.md)
- **Reference:** [git-diff](https://git-scm.com/docs/git-diff)

</details>

## Q-017

Which command creates the branch `hotfix` at the current commit and checks it out?

- A. `git branch hotfix`
- B. `git switch hotfix`
- C. `git switch -c hotfix`
- D. `git branch -m hotfix`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because `-c` creates the branch and switches to it. A is wrong because it creates the branch and stays on the current one. B is wrong because it only switches, so it fails when no branch of that name exists here or on a remote. D is wrong because it renames the current branch.
- **Outline:** 2.1.1
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-switch](https://git-scm.com/docs/git-switch)

</details>

## Q-018

`git branch -d feature` fails with a message that the branch is not fully merged. The commits of the branch are not needed. Which command deletes the branch?

- A. `git branch -D feature`
- B. `git branch -m feature`
- C. `git switch -d feature`
- D. `git reset --hard feature`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because `-D` deletes a branch whether it is merged or not. B is wrong because it renames a branch. C is wrong because `git switch` deletes nothing. D is wrong because it moves the current branch to the commit of `feature`.
- **Outline:** 2.1.1
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-branch](https://git-scm.com/docs/git-branch)

</details>

## Q-019

What does Git create when a developer runs `git branch report`?

- A. A copy of the project files in a new folder
- B. A new commit
- C. A new remote
- D. A reference that points at the current commit

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because a branch is a name for one commit, and creating it writes that reference only. A is wrong because no file is copied. B is wrong because the branch starts at an existing commit. C is wrong because a remote is another repository.
- **Outline:** 2.1.1
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-branch](https://git-scm.com/docs/git-branch)

</details>

## Q-020

A developer runs `git switch --detach v1.0`, makes two commits, and then runs `git switch main`. What happens to the two commits?

- A. They are added to `main`
- B. No branch points at them, and they can still be found through the reflog
- C. The tag `v1.0` moves to the second commit
- D. Git deletes them at once

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because commits made on a detached `HEAD` belong to no branch, and the reflog still lists them for a while. A is wrong because `main` was not checked out when they were made. C is wrong because a tag does not move with new commits. D is wrong because unreachable commits are removed only later, by garbage collection.
- **Outline:** 2.1.2
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-switch](https://git-scm.com/docs/git-switch)

</details>

## Q-021

What does `HEAD` normally point at?

- A. The branch that is checked out
- B. The newest commit of the whole repository
- C. The default branch of the remote
- D. The first commit of the repository

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because `HEAD` names the current branch, and a new commit moves that branch. B is wrong because another branch may hold a newer commit. C is wrong because `HEAD` is local. D is wrong because it follows what is checked out, not the start of the history.
- **Outline:** 2.1.2
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [gitglossary](https://git-scm.com/docs/gitglossary)

</details>

## Q-022

A developer has uncommitted edits in tracked files and one new, untracked file. They must switch to another branch with a clean working tree and bring everything back later. Which command saves all of it?

- A. `git stash`
- B. `git stash -u`
- C. `git stash apply`
- D. `git clean -f`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because `-u` adds the untracked files to the stash entry. A is wrong because the stash skips untracked files by default. C is wrong because it applies an entry, it does not create one. D is wrong because it deletes the untracked file for good.
- **Outline:** 2.1.3
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-stash](https://git-scm.com/docs/git-stash)

</details>

## Q-023

A developer wants to apply the newest stash entry on two branches, one after the other. Which command applies the entry and keeps it on the stack?

- A. `git stash pop`
- B. `git stash drop`
- C. `git stash apply`
- D. `git stash list`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because `apply` leaves the entry on the stack. A is wrong because `pop` removes the entry after it applies. B is wrong because `drop` removes the entry without applying it. D is wrong because `list` only prints the stack.
- **Outline:** 2.1.3
- **Topic:** [Branches, HEAD, and the stash](../theory/branching/branches.md)
- **Reference:** [git-stash](https://git-scm.com/docs/git-stash)

</details>

## Q-024

The branch `feature` was created from `main` and has two new commits. `main` has no new commit since then. A developer on `main` runs `git merge feature`. What is the result?

- A. A merge commit with two parents
- B. A conflict that must be resolved
- C. New copies of the commits of `feature` on `main`
- D. A fast-forward: `main` moves to the commit of `feature`, and no commit is created

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because `main` is an ancestor of `feature`, so Git only moves the name forward. A is wrong because a merge commit is needed only when both branches have commits of their own. B is wrong because nothing on `main` can conflict. C is wrong because a merge never copies commits.
- **Outline:** 2.2.1
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>

## Q-025

A team wants the history to show every merged branch as a merge commit, also when a fast-forward is possible. Which command meets this requirement?

- A. `git merge --ff-only feature`
- B. `git merge --no-ff feature`
- C. `git merge --squash feature`
- D. `git rebase feature`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because `--no-ff` records a merge commit in every case. A is wrong because it allows a fast-forward only and never creates a merge commit. C is wrong because a squash records an ordinary commit with one parent. D is wrong because a rebase creates no merge commit.
- **Outline:** 2.2.1
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>

## Q-026

A developer on `main` runs `git merge --squash feature` and then `git commit`. Which statement is correct?

- A. The new commit has two parents
- B. Git deletes the branch `feature`
- C. The new commit has one parent, and the history does not record a merge
- D. The commits of `feature` are copied to `main` one by one

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because a squash stages the combined change and leaves the commit to the developer, as an ordinary commit on `main`. A is wrong because no merge is recorded. B is wrong because no merge command deletes a branch. D is wrong because the changes arrive as one commit.
- **Outline:** 2.2.1
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>

## Q-027

A developer on `main` runs `git merge feature`, and Git reports a conflict in `settings.ini`.

```text
<<<<<<< HEAD
timeout = 30
=======
timeout = 60
>>>>>>> feature
```

Which value did `main` have before the merge?

- A. 30
- B. 60
- C. Both values
- D. The markers do not say

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because the part between `<<<<<<< HEAD` and `=======` is the current branch, which is `main`. B is wrong because the part below `=======` comes from `feature`. C and D are wrong because each side of the markers belongs to one branch.
- **Outline:** 2.2.2
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>

## Q-028

A merge stopped on a conflict. The developer edited the file and removed the conflict markers. Which steps finish the merge?

- A. `git merge --abort`
- B. `git add` on the file, then `git commit`
- C. `git stash`, then `git merge feature` again
- D. `git rebase --continue`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because staging the file marks the conflict as resolved, and the commit records the merge. A is wrong because it throws the merge away. C is wrong because `git stash` refuses while a file is unmerged, and a stash would not record the merge. D is wrong because no rebase is in progress.
- **Outline:** 2.2.2
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>

## Q-029

A developer has three commits on the local branch `feature`, which was never pushed. `main` has new commits. The team wants a history without merge commits. Which command, run on `feature`, prepares the branch?

- A. `git merge main`
- B. `git revert main`
- C. `git rebase main`
- D. `git reset --hard main`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because a rebase applies the three commits again on top of `main`, which leaves a straight line. A is wrong because it creates a merge commit. B is wrong because it adds a commit that undoes the last commit of `main`. D is wrong because it discards the three commits.
- **Outline:** 2.2.3
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-rebase](https://git-scm.com/docs/git-rebase)

</details>

## Q-030

Why should a developer not rebase commits that are already pushed and used by others?

- A. A rebase cannot run on a branch that has an upstream
- B. A rebase removes the author from each commit
- C. A rebase deletes the branch on the remote
- D. A rebase replaces the commits with new ones, so the others keep a history that no longer matches

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because every rebased commit gets a new name, and everyone who has the old commits must repair their branches. A is wrong because Git allows the rebase. B is wrong because the author is kept. C is wrong because a rebase changes nothing on the remote until a push.
- **Outline:** 2.2.3
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-rebase](https://git-scm.com/docs/git-rebase)

</details>

## Q-031

A developer runs `git clone` on the URL of a repository that has the branches `main` and `feature`, with `main` as its default branch. What exists in the new clone? (Select TWO.)

- A. A remote named `origin`
- B. A local branch `feature`
- C. The remote-tracking branches `origin/main` and `origin/feature`
- D. The stash entries of the remote
- E. The reflog of the remote

<details>
<summary>Answer</summary>

- **Answer:** A, C
- **Explanation:** A is correct because a clone names the source `origin`. C is correct because a clone creates a remote-tracking branch for every branch of the remote. B is wrong because only the default branch gets a local branch. D and E are wrong because the stash and the reflog are never transferred.
- **Outline:** 3.1.1
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-clone](https://git-scm.com/docs/git-clone)

</details>

## Q-032

A developer wants to know whether colleagues pushed new commits, without changing the local branch or the working tree. Which command meets these requirements?

- A. `git pull`
- B. `git fetch`
- C. `git merge origin/main`
- D. `git push`

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because a fetch downloads the commits and updates the remote-tracking branches only. A is wrong because a pull also changes the current branch. C is wrong because it changes the current branch and downloads nothing. D is wrong because it uploads.
- **Outline:** 3.1.2
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-fetch](https://git-scm.com/docs/git-fetch)

</details>

## Q-033

`git push` is rejected because the remote branch has commits that the local branch lacks. The commits of the colleagues must be kept. What should the developer do next?

- A. Run `git push --force`
- B. Run `git reset --hard HEAD~1`, then push
- C. Run `git pull --rebase`, then push again
- D. Delete the remote branch and push

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because the pull brings in the missing commits and puts the local ones on top, so the push is then a plain addition. A plain `git pull` would stop here, because both sides have commits of their own. A and D are wrong because they remove the commits of the colleagues from the remote branch. B is wrong because it discards a local commit and still leaves the branch behind.
- **Outline:** 3.1.2
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-push](https://git-scm.com/docs/git-push)

</details>

## Q-034

What is `origin/main` in a clone?

- A. A local reference that records where `main` of the remote was at the last fetch
- B. A live view of the branch on the server
- C. A local branch that receives your commits
- D. The URL of the remote

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because a remote-tracking branch is stored in the clone and moves only on a fetch, a pull, or a push. B is wrong because Git contacts the server only when a command asks it to. C is wrong because commits go to local branches such as `main`. D is wrong because the URL belongs to the remote `origin`.
- **Outline:** 3.1.3
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-fetch](https://git-scm.com/docs/git-fetch)

</details>

## Q-035

A developer creates the local branch `feature` and runs `git push`. Git answers that the branch has no upstream branch. Which command publishes the branch and links it, so that a plain `git push` works afterwards?

- A. `git push --force`
- B. `git fetch origin feature`
- C. `git branch -m feature`
- D. `git push -u origin feature`

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because `-u` pushes the branch and records `origin/feature` as its upstream. A is wrong because forcing does not choose a destination. B is wrong because the remote has no such branch yet. C is wrong because it renames the branch.
- **Outline:** 3.1.3
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-push](https://git-scm.com/docs/git-push)

</details>

## Q-036

A commit that was pushed to the shared branch `main` two days ago causes a bug. The team wants to undo its change without rewriting the history. Which command meets these requirements?

- A. `git reset --hard` to the commit before it, then `git push --force`
- B. `git revert` with the name of the commit
- C. `git commit --amend`
- D. `git restore` with the name of the commit

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because a revert adds a new commit that undoes the change, and the existing commits stay. A is wrong because it removes commits that others already have. C is wrong because it replaces the last commit only. D is wrong because `git restore` works on files, not on commits of a branch.
- **Outline:** 3.2.1
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-revert](https://git-scm.com/docs/git-revert)

</details>

## Q-037

A developer made one large commit and has not pushed it. They want to undo the commit and keep all of its changes staged, to commit them again in two parts. Which command meets these requirements?

- A. `git reset --hard HEAD~1`
- B. `git revert HEAD`
- C. `git reset --soft HEAD~1`
- D. `git restore --staged .`

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because a soft reset moves the branch back and leaves the index and the working tree as they are. A is wrong because it discards the changes. B is wrong because it adds a commit and keeps the large one. D is wrong because it unstages files and does not undo a commit.
- **Outline:** 3.2.1
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-reset](https://git-scm.com/docs/git-reset)

</details>

## Q-038

A developer notices a typo in the message of the last commit, which is not pushed. Which statement about `git commit --amend` is correct?

- A. It edits the commit and keeps its name
- B. It adds a second commit that holds the new message
- C. It works only when the index is empty
- D. It replaces the commit with a new one, which has a new name

<details>
<summary>Answer</summary>

- **Answer:** D
- **Explanation:** D is correct because the name of a commit is the hash of its content and its message, so a changed message gives a new commit. A is wrong because a commit cannot change and keep its name. B is wrong because the old commit leaves the branch. C is wrong because staged changes are added to the amended commit.
- **Outline:** 3.2.2
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-commit](https://git-scm.com/docs/git-commit)

</details>

## Q-039

A developer runs `git reset --hard HEAD~2` on the wrong branch. Two commits are no longer on the branch. Which command helps to find their names?

- A. `git reflog`
- B. `git log`
- C. `git status`
- D. `git fetch`

<details>
<summary>Answer</summary>

- **Answer:** A
- **Explanation:** A is correct because the reflog lists the commits that `HEAD` pointed at, including the ones before the reset. B is wrong because `git log` follows the branch, which no longer reaches them. C is wrong because it reports the working tree. D is wrong because the commits may never have been pushed.
- **Outline:** 3.2.3
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-reflog](https://git-scm.com/docs/git-reflog)

</details>

## Q-040

Which statement about the reflog is correct?

- A. Every clone of a repository shares one reflog
- B. It records edits that were never committed
- C. It is kept in one clone and is not sent by `git push`
- D. Its entries are kept forever

<details>
<summary>Answer</summary>

- **Answer:** C
- **Explanation:** C is correct because the reflog records the moves of the references in one clone only. A is wrong because each clone has its own. B is wrong because it lists commits, not working tree edits. D is wrong because entries expire: after 90 days by default, and after 30 days for commits that no branch reaches.
- **Outline:** 3.2.3
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-reflog](https://git-scm.com/docs/git-reflog)

</details>

## Q-041

Which statement describes Git?

- A. A hosting service for source code
- B. A distributed version control system, in which every clone holds the history
- C. A build tool
- D. A code editor

<details>
<summary>Answer</summary>

- **Answer:** B
- **Explanation:** B is correct because Git tracks versions and every clone is a full repository. A is wrong because hosting services store Git repositories but are separate products. C and D are wrong because Git neither builds nor edits code.
- **Outline:** none
- **Topic:** none
- **Reference:** [git](https://git-scm.com/docs/git)
- **Note:** A background question: it belongs to no skill of the outline.

</details>
