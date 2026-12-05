/// <reference lib="dom" />
import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "The coordinator opens with its own Threads overview in the right sidebar",
  WEB,
  async ({ t3, screen, browser, app }) => {
    const project = await t3.project("Projects demo");
    await browser.setViewport({ width: 1320, height: 880 });
    await t3.open("/");
    await screen
      .getByRole("navigation", "Project list")
      .getByRole("link", /^Projects demo/)
      .click();
    await expect(screen.getByText("Replay (dev) · showcase")).toBeVisible();
    await t3.thread({
      project,
      title: "Independent audit",
      messages: ["Audit done"],
      model: "multi-turn",
    });
    await screen
      .getByRole("textbox", "What should the project do first?")
      .fill("Audit the project.");
    await screen.getByRole("button", "Start coordination").click();
    const sidebar = screen.getByRole("navigation", "Coordinator chats");
    await expect(sidebar.getByText("Project coordinator", { exact: true })).toBeVisible();
    await expect(sidebar.getByText("Independent audit", { exact: true })).toHaveCount(0);
    await expect(browser.locator('[data-active-tab="true"]')).toContainText("Threads");
    for (const group of ["Needs you", "Working", "Inactive", "Resolved"]) {
      const section = screen.getByRole("region", group);
      await expect(section).toBeVisible();
      await expect(section.getByRole("link")).toHaveCount(0);
    }
    const panelIsOnRight = await browser.evaluate(() => {
      const chat = document.querySelector("[data-chat-column]");
      const panel = document.querySelector('[aria-label="Working"]');
      if (!chat || !panel) return false;
      return panel.getBoundingClientRect().left >= chat.getBoundingClientRect().right - 1;
    });
    expect(panelIsOnRight).toBe(true);
    await app.screenshot("projects-threads");

    const coordinatorPath = await browser.evaluate(() => location.pathname);
    const toggle = screen.getByRole("button", "Toggle right panel", { exact: true });
    await toggle.click();
    await expect(screen.getByRole("region", "Working")).toBeHidden();
    await t3.open(coordinatorPath);
    await expect(sidebar.getByText("Project coordinator", { exact: true })).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(screen.getByRole("region", "Working")).toBeVisible();
    await screen.getByRole("button", "Close Threads", { exact: true }).click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(screen.getByRole("region", "Working")).toBeVisible();
  },
);
