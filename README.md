<div align="center">
  <img src="starcode/brand/icon.svg" width="88" alt="">
  <h1>Starcode</h1>
  <p>A calmer, denser look for the <a href="https://t3.codes">T3 Code</a> desktop app.</p>
  <p><b>Unofficial.</b> Not made, endorsed or supported by T3 Tools Inc.</p>
</div>

![Starcode with a project list on the left, a conversation in the middle and the environment on the right](starcode/docs/screenshot.webp)

Starcode is a [custom frontend](https://github.com/pingdotgg/t3code/blob/main/docs/user/custom-frontends.md) for T3 Code. You keep the official app, your threads, agents and settings. Only the interface changes, and you can switch back from the menu at any time.

It is [J3 Code](https://github.com/jeremy-prt/j3-code) by Jeremy, turned from a separate Mac app into something that runs inside the T3 Code app on macOS, Windows and Linux.

## Install

You need the [T3 Code desktop app](https://t3.codes).

**macOS and Linux**

```sh
curl -fsSL https://raw.githubusercontent.com/masonxxyz/starcode/main/install.sh | sh
```

**Windows** (PowerShell)

```powershell
irm https://raw.githubusercontent.com/masonxxyz/starcode/main/install.ps1 | iex
```

Then, once, in T3 Code:

1. Open **View > Use Custom Frontend...** On Windows and Linux, tap **Alt** to see the menu.
2. Paste the folder that the installer printed.
3. Choose **Trust and Use**.

A custom frontend can do everything T3 Code can do on your computer, so only use ones you trust. [What you trust with Starcode](.github/SECURITY.md).

## Update

Starcode tells you in the app when there is an update. Click **Update** and the window reloads with the new version. From a terminal, it is `starcode update`.

The updater picks the newest build that fits the T3 Code version you have, checks it, and keeps the build before it. The first install picks the channel: `nightly` if you have T3 Code Nightly, else `stable`. If you have both apps, they share one Starcode. It follows stable until you switch the channel.

|                                     |                                        |
| ----------------------------------- | -------------------------------------- |
| `starcode update`                   | Install the newest build that fits     |
| `starcode update --channel nightly` | Switch channel (`stable` or `nightly`) |
| `starcode rollback`                 | Go back to the build before            |
| `starcode status`                   | Show what is installed and where       |
| `starcode uninstall`                | Remove Starcode                        |

If your terminal does not know `starcode`, use `~/.starcode/bin/starcode`. On Windows, use PowerShell:

```powershell
& "$env:LOCALAPPDATA\Starcode\starcode.cmd" update                    # or rollback, status, uninstall
& "$env:LOCALAPPDATA\Starcode\starcode.cmd" update -Channel nightly
```

On Linux, the installer finds T3 Code on its own if it came from the `.deb` package. With an AppImage, the AUR or Nix it cannot see which version you have, and gives you the newest stable build. If you use T3 Code Nightly that way, run `starcode update --channel nightly` once.

New T3 Code releases are merged, tested and published here automatically. If one needs work by hand, you keep the last good build until it is ready.

## Switch back

**View > Restore Bundled Frontend** brings back the original interface. The app owns that menu, so it works even if the page is broken. Then run `starcode uninstall` if you want the files gone too.

## Develop

```sh
git clone https://github.com/masonxxyz/starcode && cd starcode
vp install        # Vite+: https://viteplus.dev
vp run dev:web    # paste its URL into View > Use Custom Frontend...
```

[AGENTS.md](AGENTS.md) explains the rules, the branches and how releases work. Please report problems with Starcode [here](https://github.com/masonxxyz/starcode/issues), not to T3 Code.

## Credits

- **[T3 Code](https://github.com/pingdotgg/t3code)** by [Theo Browne](https://github.com/t3dotgg), [Julius Marminge](https://github.com/juliusmarminge) and its contributors. Nearly all of this code is theirs.
- **[J3 Code](https://github.com/jeremy-prt/j3-code)** by [Jeremy](https://github.com/jeremy-prt). The design and most of the interface changes come from there, and those commits are in this repository under their author's name.

[MIT](LICENSE), like both of them. "T3 Code" is a trademark of T3 Tools Inc.; see [NOTICE.md](NOTICE.md).
