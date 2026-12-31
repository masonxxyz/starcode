# Working on Starcode

Starcode is a custom frontend for the official T3 Code desktop app: `apps/web` of T3 Code, with the interface of J3 Code and our own parts. There is no server, desktop or mobile code here, and there must not be: people run Starcode inside the T3 Code app they already have.

## Rules

- **It must work with the unmodified T3 Code app.** Use only what its server and desktop bridge already offer. If something may be missing, hide the feature; do not fail.
- **Settings are shared.** T3 Code's own frontend reads the same settings and `localStorage`. Never change the meaning of a T3 key or write a value that its version would not accept. Our own keys start with `starcode:`.
- **Keep changes to T3 files small.** New code goes in `apps/web/src/starcode/`, and T3 files only call it. Every changed line is a possible conflict, several times a day.
- **List each change to T3 behaviour** in `starcode/CUSTOMIZATIONS.md` with a marker that `starcode/tools/check-customizations.mjs` can look for. That is how we notice when a merge drops something.
- **Not T3's brand.** The T3 name, logo and icons belong to T3 Tools Inc. Say "T3 Code" only as a fact. See `NOTICE.md`.
- Texts the user reads go through `gt-react`, like in T3 Code. Afterwards run `gt generate` in `apps/web`.

## Commands

|                     |                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| Install             | `vp install` (Node.js and pnpm versions are in `package.json`)                                                |
| Develop             | `vp run dev:web`, then give its URL to **View > Use Custom Frontend...**                                      |
| Check               | `node_modules/.bin/effect-tsgo vp check --no-fmt apps/web` and `node starcode/tools/check-customizations.mjs` |
| Test                | `cd apps/web && vp test run --project unit [file]`                                                            |
| Build               | `cd apps/web && T3CODE_WEB_SOURCEMAP=0 vp build`, then use `apps/web/dist` as the folder                      |
| Test the installers | `starcode/tools/test-install.sh`                                                                              |

## Branches

|                                         |                                                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `main`                                  | the stable channel: newest T3 Code release + Starcode. Work goes here first                                            |
| `nightly`                               | the nightly channel: newest T3 Code nightly + everything in `main`                                                     |
| `vendor/t3-stable`, `vendor/t3-nightly` | T3 Code as released, without the paths in `starcode/tools/vendor-drop.txt`. One commit per release. Never edit by hand |
| `vendor/j3`                             | J3 Code's commits, with their author                                                                                   |
| `channels`                              | what installed copies read: `builds.txt` (installers) and `channels.json` (app)                                        |

`candidate/stable` and `candidate/nightly` exist only while a release is being tested. If one stays behind, that release failed, and the issue it opened says why.

`channels` has no history in common with the rest. The Release workflow writes it. If it is ever lost, make an empty one and run Release for both channels:

```sh
git switch --orphan channels
echo '{"schema":1,"channels":{}}' > channels.json
printf '# channel\tversion\tt3Version\tsha256 tar.gz\tsha256 zip\n' > builds.txt
git add channels.json builds.txt && git commit -m 'chore: start the channels feed' && git push -u origin channels
```

T3 Code's real history is not here because it is large and holds its brand assets. The vendor commits give git a common ancestor, so an update is a normal merge.

## Releases

`sync.yml` looks for new T3 Code releases every two hours. It merges, checks, tests and publishes them without help. If a merge has conflicts or a check fails it opens an issue, and people keep the last good build.

- **Fix a conflict:** `git switch nightly && starcode/tools/sync.sh nightly`, resolve, commit, run it again, push `nightly` and `vendor/t3-nightly`, then run the Release workflow for `nightly`. Same for `stable` on `main`.
- **Release our own work:** push `main`, `git switch nightly && git merge main`, push, then run the Release workflow for each channel. Do this by hand too when a workflow file changed: GitHub does not let workflows push those.
- **Versions** are `<T3 Code version>-starcode.<n>`. The installer picks the newest one that is not newer than the T3 Code app on that computer.
- **New from J3 Code:** `starcode/tools/sync-j3.sh`, then pick what fits. Never automatic.

The installer, the app and the release job agree on a few names. Change them together: `builds.txt` and `channels.json`, the `starcode: error: ` prefix, the line `starcode: up-to-date`, `starcode.json` in the build, and the folders `~/.starcode/app` and `%LOCALAPPDATA%\Starcode\app`. `app` must stay a real folder at a fixed path, because T3 Code refuses a trusted folder that turns into a link.
