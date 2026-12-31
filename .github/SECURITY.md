# Security

Please report problems privately: **Security > Report a vulnerability** on this repository. If the problem is also in the official T3 Code app, report it to [T3 Code](https://github.com/pingdotgg/t3code/security) instead.

## What you trust

A custom frontend has the same access to your T3 Code session as the original one. That is why T3 Code asks you to trust the folder. With Starcode you trust this repository, its GitHub Actions, and the people whose code it builds on.

- Every build comes from a public workflow run. You can check any download: `gh attestation verify starcode-<version>.tar.gz --repo masonxxyz/starcode`.
- The installer checks each download against the SHA-256 in the `channels` branch. That catches damaged or swapped files. It does not protect you if this GitHub account is taken over.
- The app reads one file from GitHub to look for updates and sends nothing about you. Updates are installed only when you ask for them.
- The installer writes to its own folder, plus one link in `~/.local/bin`. It does not use `sudo` and does not change T3 Code.
