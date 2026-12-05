/// <reference lib="dom" />
import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "Adding a project selects its coordinator workspace",
  WEB,
  async ({ t3, screen, browser, app }) => {
    const workspace = await t3.project("Projects demo", { "worker-lab/README.md": "" });
    await browser.setViewport({ width: 1320, height: 880 });
    await t3.open("/");

    const sidebar = screen.getByRole("navigation", "Coordinator chats");
    const main = screen.getByRole("main");
    const palette = screen.getByRole("dialog", "Command palette");

    await main.getByRole("button", "Add project").click();
    await expect(palette.getByText("Local folder", { exact: true })).toBeVisible();
    await app.screenshot("add-project-sources");
    await palette.getByRole("combobox").fill(`${workspace}/worker-lab`);
    await browser.keyboard.press("Enter");

    await expect(main.getByRole("heading", "worker-lab", { exact: true })).toBeVisible();
    await expect(main.getByRole("textbox", "What should the project do first?")).toBeVisible();

    await sidebar.getByRole("button", "Add project").click();
    await palette.getByText("New project", { exact: true }).click();
    await palette.getByRole("combobox").fill("workspace-by-name");
    await palette.getByRole("button", /^Create \(/).click();

    await expect(main.getByRole("heading", "workspace-by-name", { exact: true })).toBeVisible();
    await expect(main.getByRole("textbox", "What should the project do first?")).toBeVisible();
    await expect(palette).toBeHidden();
    await app.screenshot("new-project-selected");
  },
);
