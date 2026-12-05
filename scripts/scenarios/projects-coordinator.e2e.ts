import { expect } from "e2e";
import { CommandId, ThreadId } from "@t3tools/contracts";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";

import { rpcClient, runPromise, test, WEB } from "./t3.ts";

test(
  "Projects restores the same coordinator after reload and can start again after deletion",
  WEB,
  async ({ t3, screen, browser, app }) => {
    await t3.project("Projects demo", { "README.md": "# Projects demo\n" });
    await t3.project("Second project");
    await browser.addInitScript(() => localStorage.setItem("t3code:theme", "dark"));
    await browser.setViewport({ width: 1320, height: 880 });
    await t3.open("/");
    const projects = screen.getByRole("navigation", "Project list");
    const demo = projects.getByRole("link", /^Projects demo/);
    await expect(projects.getByRole("link", /^Second project/)).toBeVisible();
    await demo.click();
    await expect(screen.getByRole("heading", "Projects demo")).toBeVisible();
    await expect(screen.getByText("Replay (dev) · showcase")).toBeVisible();
    const brief = screen.getByRole("textbox", "What should the project do first?");
    await brief.fill("Audit the project and report back.");
    await screen.getByRole("button", "Start coordination").click();
    await expect(screen.getByRole("link", "Project overview")).toBeVisible();
    const settingsLink = screen.getByRole("link", "Project settings");
    const coordinatorPath = await browser.evaluate(() => location.pathname);
    await settingsLink.click();
    const goal = screen.getByRole("textbox", "Project goal");
    await goal.fill("Make every change easy to review.");
    await goal.press("Enter");
    await expect(goal).toHaveValue("Make every change easy to review.");
    const instructions = screen.getByRole("textbox", "Project instructions");
    await instructions.fill("Run the focused tests before reporting back.");
    await screen.getByRole("button", "Save changes", { exact: true }).click();
    const memory = screen.getByRole("textbox", "Project memory");
    await memory.fill("Replay is available for local checks.");
    await screen.getByRole("button", "Save changes", { exact: true }).click();
    const completionAlerts = screen.getByRole("switch", "Notify when threads finish");
    await expect(completionAlerts).toHaveAttribute("aria-checked", "true");
    await completionAlerts.click();
    await expect(completionAlerts).toHaveAttribute("aria-checked", "false");
    await screen.getByRole("button", "Pause", { exact: true }).click();
    await expect(screen.getByRole("button", "Resume", { exact: true })).toBeVisible();
    await app.screenshot("projects-settings-advanced");
    const settingsPath = await browser.evaluate(() => location.pathname + location.search);
    await t3.open(coordinatorPath);
    await expect(screen.getByText(/This project is paused/)).toBeVisible();
    await screen.getByRole("button", "Resume", { exact: true }).click();
    await expect(screen.getByText(/This project is paused/)).toHaveCount(0);
    await t3.open(settingsPath);
    await expect(goal).toHaveValue("Make every change easy to review.");
    await expect(instructions).toHaveValue("Run the focused tests before reporting back.");
    await expect(memory).toHaveValue("Replay is available for local checks.");
    await expect(completionAlerts).toHaveAttribute("aria-checked", "false");
    await t3.open(coordinatorPath);
    await screen.getByRole("button", "Thread actions for Project coordinator").tap();
    await expect(screen.getByRole("menuitem", "Archive thread")).toBeVisible();
    await expect(screen.getByRole("menuitem", "Settle thread", { exact: true })).toHaveCount(0);
    await expect(screen.getByRole("menuitem", "Auto-settle behavior")).toHaveCount(0);
    await app.screenshot("coordinator-thread-actions");
    await browser.keyboard.press("Escape");
    const coordinator = await browser.evaluate(() =>
      decodeURIComponent(location.pathname.split("/").at(-1) ?? ""),
    );
    await screen.getByRole("link", "Project overview").click();
    await t3.open("/");
    await expect(demo).toContainText("Open conversation");
    await app.screenshot("projects-workspace");
    await browser.setViewport({ width: 390, height: 844 });
    await expect(demo).toBeVisible();
    await app.screenshot("projects-compact");
    await browser.setViewport({ width: 1320, height: 880 });
    await demo.click();
    await expect(screen.getByRole("link", "Project overview")).toBeVisible();
    expect(
      await browser.evaluate(() => decodeURIComponent(location.pathname.split("/").at(-1) ?? "")),
    ).toBe(coordinator);
    const changeCoordinator = (type: "thread.archive" | "thread.delete") =>
      runPromise(
        Effect.scoped(
          Effect.gen(function* () {
            const client = yield* rpcClient(T3_HOME, app.baseUrl ?? "");
            return yield* client["orchestration.dispatchCommand"]({
              type,
              commandId: CommandId.make(`scenario:${type}:${coordinator}`),
              threadId: ThreadId.make(coordinator),
            });
          }),
        ),
      );

    await changeCoordinator("thread.archive");
    await t3.open("/");
    await demo.click();
    await screen.getByRole("button", "Restore conversation").click();
    await expect(screen.getByRole("link", "Project overview")).toBeVisible();
    expect(
      await browser.evaluate(() => decodeURIComponent(location.pathname.split("/").at(-1) ?? "")),
    ).toBe(coordinator);

    await changeCoordinator("thread.delete");
    await t3.open("/");
    await demo.click();
    await brief.fill("Start a fresh audit.");
    await screen.getByRole("button", "Start coordination").click();
    await expect(screen.getByRole("link", "Project overview")).toBeVisible();
    const replacement = await browser.evaluate(() =>
      decodeURIComponent(location.pathname.split("/").at(-1) ?? ""),
    );
    expect(replacement).not.toBe(coordinator);

    await settingsLink.click();
    await screen.getByRole("button", "Restart", { exact: true }).click();
    await expect(screen.getByRole("link", "Project overview")).toBeVisible();
    const restarted = await browser.evaluate(() =>
      decodeURIComponent(location.pathname.split("/").at(-1) ?? ""),
    );
    expect(restarted).not.toBe(replacement);
  },
);
