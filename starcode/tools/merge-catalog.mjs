// Three-way merge of a translation catalog, one message at a time.
//   node merge-catalog.mjs <base> <ours> <theirs>     prints the merged JSON
// A message only one side changed takes that side. If both did, ours wins.
import * as NodeFS from "node:fs";

const [base, ours, theirs] = process.argv
  .slice(2)
  .map((file) => JSON.parse(NodeFS.readFileSync(file, "utf8") || "{}"));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const merged = {};
for (const key of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
  const value = same(ours[key], base[key]) ? theirs[key] : ours[key];
  if (value !== undefined) merged[key] = value;
}
process.stdout.write(`${JSON.stringify(merged, null, 2)}\n`);
