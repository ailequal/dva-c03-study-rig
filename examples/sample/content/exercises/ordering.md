# Ordering puzzles

Each puzzle lists steps in the correct order. The application shuffles them, and the learner puts them back.

## ORD-001

A merge stops on a conflict. Put the steps that resolve it in order.

1. `git merge feature` stops and reports a conflict
2. `git status` shows which files to edit
3. Edit each file and delete the conflict markers
4. `git add` each resolved file
5. `git commit` records the merge

<details>
<summary>Answer</summary>

- **Explanation:** Git stops first, and the status says which files need work. A file counts as resolved only after `git add`, and the commit ends the merge.
- **Outline:** 2.2.2
- **Topic:** [Merge and rebase](../theory/branching/merge-and-rebase.md)
- **Reference:** [git-merge](https://git-scm.com/docs/git-merge)

</details>

## ORD-002

A developer starts from a clean working tree, creates a branch first, and publishes a change on it. Put the steps in order.

1. `git switch -c feature` creates the branch and checks it out
2. Edit the files
3. `git add` puts the changes in the index
4. `git commit` records them
5. `git push -u origin feature` publishes the branch and sets its upstream

<details>
<summary>Answer</summary>

- **Explanation:** The branch comes first, so the commit lands on it. A change is staged before it is committed, and only commits can be pushed.
- **Outline:** 3.1.2
- **Topic:** [Remotes](../theory/collaboration/remotes.md)
- **Reference:** [git-push](https://git-scm.com/docs/git-push)

</details>

## ORD-003

A hard reset removed a commit that is still needed. Put the steps of the recovery in order.

1. `git reset --hard HEAD~1` takes the commit off the branch
2. `git reflog` lists the positions that `HEAD` had
3. Read the name of the lost commit in the entry before the reset
4. `git branch rescue` with that name puts a branch on the commit

<details>
<summary>Answer</summary>

- **Explanation:** The reflog still lists the commit after the reset. Its entry gives the name, and a branch on that name makes the commit reachable again.
- **Outline:** 3.2.3
- **Topic:** [Undoing changes](../theory/collaboration/undoing-changes.md)
- **Reference:** [git-reflog](https://git-scm.com/docs/git-reflog)

</details>
