# Updating a kit to a newer template

The template gets fixes and features after you copied it. This page shows how to take them into your kit without losing content or progress. It uses Git on the command line, and assumes you have committed with it before.

Your work is in two places that an update never touches: the content in `content/`, and your progress in `data/`. Everything else belongs to the template.

## Before you update

1. Find the version of the template in your kit. It is the `version` in `package.json` in the root of the kit. The footer of the home page shows it too, as "version", next to the "content version", which is yours.
2. Read `CHANGELOG.md` on the page of the template on GitHub, from your version to the newest one. The copy in your kit ends at your version. A change marked **Breaking** needs an action from you, and the entry says which.
3. Back up your progress: `just db-backup`.
4. Commit your work, so that the update starts from a clean state: `git status` must show nothing to commit.

## Connect your kit to the template

Do this once per kit. It adds the template as a second remote, named `template`:

```bash
git remote add template <address of the study-rig repository>
git fetch template --tags
```

The address is on the page of the `study-rig` repository on GitHub, under the button **Code**. To see the versions that exist, list the tags:

```bash
git tag --list "v*"
```

A kit that was created with **Use this template** shares no history with the template. Git then cannot tell what changed since your copy. Record the version your kit started from, once:

```bash
git merge --allow-unrelated-histories -s ours v0.1.0 -m "Record the template version of this kit"
```

Replace `v0.1.0` with the version of your kit from the first step. If the list of tags has no such version, because your copy was made between two releases, take the last version before it. This merge changes no file. It only tells Git that your kit contains that version of the template.

A kit that was created with `git clone` of the template shares its history already. Skip that command.

## Update

Merge the version you want:

```bash
git fetch template --tags
git merge v0.2.0 -m "Update the template to 0.2.0"
```

Git applies what changed in the template between your version and the new one. Your files in `content/` stay as they are, because the template ships nothing in that folder.

Then install the dependencies of the new version, regenerate the generated files, and check:

```bash
just install
just content-build
just check
just up
```

The application updates the progress database by itself when it starts.

## When Git reports a conflict

A conflict appears only in a file that both you and the template changed. With changes in `content/` only, there is none.

- **`README.md` in the root:** if you replaced it with a page about your kit, keep yours: `git checkout --ours README.md`, then `git add README.md`.
- **A file of an earlier version that the first update touches:** with a baseline that was a little older than your copy, the first update can report conflicts in files you never changed. Take the version of the template for each: `git checkout --theirs <file>`, then `git add <file>`.
- **Another file of the template that you changed:** open it, keep the new version of the template, and apply your change again. `git status` lists the files.

Finish the merge with `git commit`.

To stop an update that went wrong, run `git merge --abort`. Your kit is then as it was before.

## When the check fails after an update

A new version can add a rule to the checks. The message names the file and the rule. [Content formats](content-formats.md) explains the messages about content, and [The certification file](certification-file.md#messages-of-the-certification-file) the ones about that file. Fix the content, or read the entry of the change in `CHANGELOG.md` for the way to keep the old behavior.

When a recipe cannot find a package after an update, run `just install` again.

## Versions

The template follows [Semantic Versioning](https://semver.org/). While the version starts with `0.`, any release may change a format or a command. The changelog marks each such change as **Breaking**.

Your content has its own version, `content_version` in the certification file. It is yours to raise, and an update of the template does not change it.
