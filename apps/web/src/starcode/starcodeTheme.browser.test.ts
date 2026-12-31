import { expect, it } from "vite-plus/test";

import { applyThemeCss, readAppliedThemeCss } from "../themeCss";
import { STARCODE_THEME } from "./starcodeTheme";

function declarationCount(sheet: Pick<CSSStyleSheet, "cssRules">): number {
  let count = 0;
  for (const rule of sheet.cssRules) {
    if ("style" in rule && rule.style instanceof CSSStyleDeclaration) count += rule.style.length;
    if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) {
      count += declarationCount(rule as CSSRule & Pick<CSSStyleSheet, "cssRules">);
    }
  }
  return count;
}

it("loses no rule to the check that theme CSS fetches nothing", () => {
  const source = new CSSStyleSheet();
  source.replaceSync(STARCODE_THEME.css!);
  applyThemeCss(STARCODE_THEME.css);
  using _css = { [Symbol.dispose]: () => applyThemeCss(undefined) };
  const applied = new CSSStyleSheet();
  applied.replaceSync(readAppliedThemeCss());
  expect(applied.cssRules).toHaveLength(source.cssRules.length);
  expect(declarationCount(applied)).toBe(declarationCount(source));
});
