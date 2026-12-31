import { PullRequestGlyph } from "./pullRequest/pullRequestIcons";

/** Stands for the T3 Code GitHub App. Starcode does not ship T3's logo, so a neutral glyph does. */
export function T3AppIcon(props: { readonly className?: string }) {
  return <PullRequestGlyph.pullRequest aria-hidden className={props.className} />;
}
