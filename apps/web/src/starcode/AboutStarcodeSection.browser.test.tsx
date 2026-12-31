import { expect, it } from "vite-plus/test";

import "~/index.css";
import { APP_VERSION } from "~/branding";
import { render } from "../../test/render";
import { AboutStarcodeSection } from "./AboutStarcodeSection";

it("says what Starcode is built on and credits its authors", async () => {
  await using screen = await render(<AboutStarcodeSection />);

  await expect
    .element(
      screen.getByText(
        "Starcode is an unofficial frontend for T3 Code. It is not affiliated with or endorsed by T3 Tools, Inc.",
      ),
    )
    .toBeVisible();
  await expect.element(screen.getByText("Starcode version", { exact: true })).toBeVisible();
  await expect
    .element(screen.getByText(`Built on T3 Code ${APP_VERSION}.`, { exact: false }))
    .toBeVisible();
  await expect
    .element(
      screen.getByText("T3 Code by Theo Browne, Julius Marminge and the T3 Code contributors"),
    )
    .toBeVisible();
  await expect.element(screen.getByText("J3 Code by Jeremy (jeremy-prt)")).toBeVisible();

  const links = Array.from(screen.container.querySelectorAll("a"), (link) => link.href);
  expect(links).toEqual([
    "https://github.com/masonxxyz/starcode/issues",
    "https://github.com/masonxxyz/starcode",
    "https://github.com/pingdotgg/t3code",
    "https://github.com/jeremy-prt/j3-code",
  ]);
});
