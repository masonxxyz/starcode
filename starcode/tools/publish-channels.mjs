// Adds a release to the two files installed copies read, on the `channels` branch.
//   node publish-channels.mjs <folder of that branch> <line printed by package.sh>
// builds.txt is for the installers, channels.json for the update notice inside the app.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const KEEP = 80; // builds per channel: enough for someone whose T3 Code app is weeks old
const [folder, added] = process.argv.slice(2);
const [channel, version, t3Version, tar, zip] = added.trim().split("\t");
if (
  !/^(stable|nightly)$/.test(channel) ||
  !/^[0-9a-f]{64}$/.test(tar) ||
  !/^[0-9a-f]{64}$/.test(zip)
) {
  throw new Error(`not a build line: ${added}`);
}

const listFile = NodePath.join(folder, "builds.txt");
const old = NodeFS.existsSync(listFile) ? NodeFS.readFileSync(listFile, "utf8").split("\n") : [];
const lines = [
  added.trim(),
  ...old.filter((line) => line && !line.startsWith("#") && line.split("\t")[1] !== version),
];
const kept = ["stable", "nightly"].flatMap((name) =>
  lines.filter((line) => line.startsWith(`${name}\t`)).slice(0, KEEP),
);
NodeFS.writeFileSync(
  listFile,
  `# Starcode builds, newest first: channel, version, T3 Code version, SHA-256 of the .tar.gz, SHA-256 of the .zip\n${kept.join("\n")}\n`,
);

const feedFile = NodePath.join(folder, "channels.json");
const feed = NodeFS.existsSync(feedFile)
  ? JSON.parse(NodeFS.readFileSync(feedFile, "utf8"))
  : { schema: 1, channels: {} };
feed.channels[channel] = {
  version,
  t3Version,
  publishedAt: new Date().toISOString(),
  notesUrl: `https://github.com/masonxxyz/starcode/releases/tag/v${version}`,
};
NodeFS.writeFileSync(feedFile, `${JSON.stringify(feed, null, 2)}\n`);
