import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { test as base, expect, type Page } from "@playwright/test";
import { temporaryDatabase } from "./database";
import { startProvider } from "./oidc";

export const test = base.extend<{
  database: Awaited<ReturnType<typeof temporaryDatabase>>;
}>({
  database: async ({ baseURL }, use) => {
    if (!baseURL) throw new Error("baseURL missing");
    const database = await temporaryDatabase();
    const provider = await startProvider(baseURL);
    const app = spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "--host",
        new URL(baseURL).hostname,
        "--port",
        new URL(baseURL).port,
        "--strictPort",
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          BETTER_AUTH_URL: baseURL,
          BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
          UNIQUE_ISSUER: provider.issuer,
          UNIQUE_CLIENT_ID: "lume-test",
          UNIQUE_CLIENT_SECRET: "test-only",
          DATABASE_URL: database.url,
        },
      },
    );
    try {
      await expect
        .poll(
          async () =>
            fetch(baseURL).then(
              (r) => r.ok,
              () => false,
            ),
          { timeout: 25000 },
        )
        .toBe(true);
      await use(database);
    } finally {
      if (app.exitCode === null && app.signalCode === null) {
        const exited = once(app, "exit");
        app.kill();
        await exited;
      }
      provider.close();
      await database.close();
    }
  },
});

export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
export const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
export async function login(page: Page, user: string, path = "/") {
  page.on("pageerror", (error) => console.error(user, error.message));
  await page.goto(path);
  if (path === "/calendar") await link(page, "ログイン").click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await button(page, "UniQUEでログイン").click();
  await link(page, user).click();
  await expect(page).toHaveURL(path === "/" ? "/events" : path);
  await expect(
    page.getByRole("banner").getByText(user, { exact: true }),
  ).toBeVisible();
}

export async function register(page: Page, title: string) {
  const from = page.url();
  await button(page, "登壇登録").click();
  const dialog = page.getByRole("dialog", { name: "登壇登録" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(from);
  await expect(dialog.getByLabel("発表タイトル")).toHaveValue("");
  await dialog.getByLabel("発表タイトル").fill(title);
  await button(page, "登録する").click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(from);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

export async function confirmAction(
  page: Page,
  trigger: string,
  choice: string,
) {
  await button(page, trigger).click();
  const dialog = page.getByRole("alertdialog");
  await expect(
    dialog.getByRole("button", { name: "キャンセル" }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: choice, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
