// Checks that every change listed in CUSTOMIZATIONS.md is still in the code, and that no T3 logo is.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const root = NodePath.join(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)), "../..");
const list = NodeFS.readFileSync(NodePath.join(root, "starcode/CUSTOMIZATIONS.md"), "utf8");
const entries = [];
const missing = [];
for (const line of list.split("\n")) {
  if (!line.startsWith("|") || /^\| (?:Change +\||-)/.test(line)) continue;
  const row = /^\| (.+?) +\| `(.+?)` +\| `(.+?)` +\|$/.exec(line);
  // A row that does not parse would otherwise go unchecked.
  if (row === null) {
    missing.push(`unreadable row: ${line}`);
    continue;
  }
  const [, change, file, marker] = row;
  entries.push(row);
  const path = NodePath.join(root, file);
  if (!NodeFS.existsSync(path) || !NodeFS.readFileSync(path, "utf8").includes(marker))
    missing.push(`${change} (${file}, marker ${marker})`);
}
// T3's wordmark is a trademark, and an update of T3 Code can bring it back in a new file.
const wordmark = NodeChildProcess.spawnSync(
  "git",
  ["grep", "-lF", "M33.4509 93V47.56", "--", ".", ":!starcode/tools"],
  { cwd: root, encoding: "utf8" },
);
for (const file of (wordmark.stdout ?? "").split("\n").filter(Boolean))
  missing.push(`T3's wordmark is in ${file}`);
if (entries.length === 0) throw new Error("CUSTOMIZATIONS.md lists no customization");

for (const problem of missing) console.error(`MISSING: ${problem}`);
console.log(`${entries.length} customizations listed, ${missing.length} problems`);
process.exit(missing.length ? 1 : 0);
