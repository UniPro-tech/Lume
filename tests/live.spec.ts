import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { expect, type Page, test } from "@playwright/test";
import { RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { participantIdentity } from "../src/server/livekit";
import { temporaryDatabase } from "./database";
import { startProvider } from "./oidc";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
async function login(page: Page, user: string, path = "/") {
  page.on("pageerror", (error) => console.error(user, error.message));
  await page.goto(path);
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await button(page, "UniQUEでログイン").click();
  await link(page, user).click();
  await expect(page).toHaveURL(path === "/" ? "/venue" : path);
  await expect(
    page.getByRole("banner").getByText(user, { exact: true }),
  ).toBeVisible();
}

async function register(page: Page, title: string) {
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

async function renameEvent(host: Page, name: string) {
  await button(host, "大会名を編集").click();
  const dialog = host.getByRole("dialog", { name: "大会名を編集" });
  await expect(dialog.getByRole("textbox", { name: "大会名" })).toBeFocused();
  await dialog.getByRole("textbox", { name: "大会名" }).fill(name);
  await button(host, "保存する").click();
  await expect(dialog).toHaveCount(0);
  await expect(host.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(host).toHaveTitle(`Lume | ${name}`);
}

async function confirmAction(page: Page, trigger: string, choice: string) {
  await button(page, trigger).click();
  const dialog = page.getByRole("alertdialog");
  await expect(
    dialog.getByRole("button", { name: "キャンセル" }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: choice, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test("UniQUEログインから配信、交代、リセット、次回開催まで", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("baseURL missing");
  const database = await temporaryDatabase();
  const rooms = new RoomServiceClient(process.env.LIVEKIT_API_URL ?? "");
  const eventId = (await database.pool.query("select event_id from venue"))
    .rows[0].event_id;
  const provider = await startProvider(baseURL);
  const app = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      "5199",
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
  const [host, speaker, guest, view] = await Promise.all([
    browser.newPage(),
    browser.newPage(),
    browser.newPage(),
    browser.newPage(),
  ]);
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
    await login(host, "host");
    // Better Auth のアカウント管理 API は、ログイン後も一般公開しない。
    expect((await host.request.get("/api/auth/list-accounts")).status()).toBe(
      404,
    );
    expect(
      (await host.request.post("/api/auth/update-user", { data: {} })).status(),
    ).toBe(404);
    await host.goto("/login?next=https%3A%2F%2Fexample.invalid");
    await expect(host).toHaveURL("/venue");
    const hostId = (
      await database.pool.query('select id from "user" where name = $1', [
        "host",
      ])
    ).rows[0].id;
    const hostIdentity = participantIdentity(eventId, hostId);
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/host.ts", "grant", hostId],
      {
        env: { ...process.env, DATABASE_URL: database.url },
      },
    );
    await host.reload();
    await login(speaker, "speaker", "/venue");
    await expect(link(speaker, "登壇登録")).toHaveCount(0);
    await login(guest, "guest", "/live");
    await expect(guest.getByText("配信開始をお待ちください")).toBeVisible();
    await expect(button(guest, "大会を開始")).toHaveCount(0);
    await expect(button(guest, "大会名を編集")).toHaveCount(0);
    await renameEvent(host, "冬のLT大会");
    await guest.reload();
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText(
      "冬のLT大会",
    );
    await register(guest, "開催前の飛び入り");
    await button(guest, "登録を削除").click();
    const deletion = guest.getByRole("alertdialog", { name: "登壇登録を削除" });
    await expect(deletion).toHaveAccessibleDescription(
      "「開催前の飛び入り」の登壇登録を削除しますか？",
    );
    await guest.keyboard.press("Escape");
    await expect(button(guest, "登録を削除")).toBeFocused();
    await confirmAction(guest, "登録を削除", "削除する");
    await expect(guest.getByText("開催前の飛び入り")).toHaveCount(0);

    // 編集中に司会が登録を削除しても、新規登録に切り替えない。
    await register(guest, "取り下げ予定の発表");
    await button(guest, "編集").click();
    await expect(guest.getByLabel("発表タイトル")).toHaveValue(
      "取り下げ予定の発表",
    );
    await expect(
      host.getByRole("heading", { name: "取り下げ予定の発表" }),
    ).toBeVisible();
    await confirmAction(host, "登録を削除", "削除する");
    await expect(guest.getByRole("alert")).toHaveText(
      "この登壇登録は編集できません。",
    );
    await button(guest, "閉じる").click();

    await button(speaker, "登壇登録").click();
    await expect(speaker.getByLabel("発表タイトル")).toBeFocused();
    await speaker.screenshot({ path: test.info().outputPath("register.png") });
    await speaker.getByLabel("発表タイトル").fill("　 ");
    await button(speaker, "登録する").click();
    await expect(speaker.getByRole("alert")).toContainText(
      "タイトルを入力してください",
    );
    await speaker.keyboard.press("Escape");
    await expect(button(speaker, "登壇登録")).toBeFocused();
    await register(speaker, "仮タイトル");
    await button(speaker, "編集").click();
    await expect(
      speaker.getByRole("dialog", { name: "登壇登録を編集" }),
    ).toBeVisible();
    await expect(speaker).toHaveURL("/venue");
    await expect(speaker.getByLabel("発表タイトル")).toHaveValue("仮タイトル");
    await speaker.getByLabel("発表タイトル").fill("ブラウザで遊ぼう");
    await speaker.getByLabel("発表概要").fill("デモを交えて紹介します");
    await speaker.getByLabel("関連リンク").fill("https://example.org/slides");
    await button(speaker, "保存する").click();
    await expect(speaker).toHaveURL("/venue");
    await expect(
      speaker.getByRole("heading", { name: "ブラウザで遊ぼう" }),
    ).toBeVisible();
    await expect(guest.getByText("デモを交えて紹介します")).toBeVisible();
    await expect(link(guest, "関連リンク")).toHaveAttribute(
      "href",
      "https://example.org/slides",
    );
    await expect(button(guest, "編集")).toHaveCount(0);
    await host.screenshot({
      path: test.info().outputPath("venue.png"),
      fullPage: true,
    });
    await expect(button(speaker, "配信に参加")).toHaveCount(0);
    // 待機中に入力を始めても、開会時にフォームや下書きが消えない。
    await button(guest, "登壇登録").click();
    await guest.getByLabel("発表タイトル").fill("下書き");
    await button(host, "大会を開始").click();
    await link(speaker, "配信").click();
    await expect(guest.getByText("開催中", { exact: true })).toBeVisible();
    await expect(guest.getByLabel("発表タイトル")).toHaveValue("下書き");
    await guest.mouse.click(10, 10);
    await expect(guest.getByLabel("発表タイトル")).toHaveValue("下書き");
    await button(guest, "キャンセル").click();
    await expect(guest.getByRole("listitem")).toHaveCount(1);
    for (const page of [host, guest, speaker]) {
      await expect(page).toHaveURL("/live");
      await button(page, "配信に参加").click();
      await expect(button(page, "退室")).toBeVisible();
    }
    await expect(button(guest, "マイクをオン")).toHaveCount(0);
    await button(host, "指名する").click();
    const microphone = speaker.getByRole("combobox", {
      name: "使用するマイク",
    });
    await expect(microphone).toHaveText("既定のマイク");
    await microphone.press("Enter");
    await expect(
      speaker.getByRole("option", { name: "既定のマイク" }),
    ).toBeVisible();
    await speaker.keyboard.press("Escape");
    await expect(microphone).toBeFocused();
    await button(speaker, "マイクを確認").click();
    await expect(microphone).toBeDisabled();
    await expect(speaker.getByRole("meter")).toBeVisible();
    await button(speaker, "確認を停止").click();
    await expect(speaker.getByRole("meter")).toHaveCount(0);
    await microphone.press("Enter");
    const secondOption = speaker.getByRole("option").nth(1);
    await expect(secondOption).toBeVisible();
    const deviceName = await secondOption.innerText();
    await speaker.keyboard.press("ArrowDown");
    await speaker.keyboard.press("Enter");
    await expect(microphone).toHaveText(deviceName);
    await button(speaker, "画面を確認").click();
    await expect(speaker.locator("video")).toBeVisible();
    await button(host, "指名解除").click();
    await expect(speaker.locator("video")).toHaveCount(0);
    await expect(button(speaker, "発表を開始")).toHaveCount(0);
    await button(host, "指名する").click();
    await button(speaker, "画面を確認").click();
    await expect(speaker.locator("video")).toBeVisible();
    await button(speaker, "マイクを確認").click();
    await expect(speaker.getByRole("meter")).toBeVisible();
    await expect(guest.locator("video,audio")).toHaveCount(0);
    const audience = host.getByRole("status", { name: "参加人数" });
    await expect(audience).toHaveText("3人");
    const participants = await rooms.listParticipants(eventId);
    expect(participants).toHaveLength(3);
    for (const participant of participants) {
      expect(participant.tracks).toHaveLength(0);
      expect(participant.permission?.canPublishData).toBe(true);
      expect(participant.name).toBe("");
      expect(participant.identity).not.toBe(hostId);
      expect(participant.permission?.canPublish).toBe(
        participant.identity === hostIdentity,
      );
    }
    await button(speaker, "発表を開始").click();
    await expect
      .poll(() =>
        guest
          .locator("video")
          .evaluate((video: HTMLVideoElement) => video.videoWidth),
      )
      .toBeGreaterThan(0);
    await expect
      .poll(() =>
        guest
          .locator("audio")
          .evaluate((audio: HTMLAudioElement) => audio.currentTime),
      )
      .toBeGreaterThan(0);
    await button(speaker, "登壇登録").click();
    await expect(speaker).toHaveURL("/live");
    await expect(
      speaker.getByRole("dialog", { name: "登壇登録" }),
    ).toBeVisible();
    await expect(guest.locator("video")).toBeVisible();
    await expect(guest.locator("audio")).toHaveCount(1);
    await button(speaker, "キャンセル").click();
    await expect(button(speaker, "共有を停止")).toBeVisible();
    await link(speaker, "会場").click();
    await expect(speaker).toHaveURL("/venue");
    await expect(
      speaker.getByText("画面共有中", { exact: true }),
    ).toBeVisible();
    await expect(
      speaker.getByText("マイク配信中", { exact: true }),
    ).toBeVisible();
    await expect(guest.locator("video")).toBeVisible();
    const reactionPicker = button(guest, "ほかのリアクション");
    const reactionPalette = guest.getByRole("dialog", {
      name: "リアクションを選択",
    });
    await reactionPicker.press("Enter");
    await expect(reactionPalette).toBeVisible();
    await guest.keyboard.press("Escape");
    await expect(reactionPalette).toHaveCount(0);
    await expect(reactionPicker).toBeFocused();
    await reactionPicker.click();
    await reactionPalette.getByRole("button", { name: "拍手" }).click();
    await expect(reactionPalette).toHaveCount(0);
    await expect(
      host.getByTestId("reaction-burst").and(host.getByAltText("👏")),
    ).toBeVisible();
    await speaker.goBack();
    await expect(speaker).toHaveURL("/live");
    await expect(button(speaker, "共有を停止")).toBeVisible();
    await expect(speaker.getByTestId("reaction-burst")).toHaveCount(0);
    await link(guest, "会場").click();
    await expect(guest).toHaveURL("/venue");
    await expect(guest.locator("audio")).toHaveCount(1);
    await link(guest, "配信に戻る").click();
    await expect(guest).toHaveURL("/live");
    await renameEvent(host, "第2回 冬のLT大会");
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText(
      "第2回 冬のLT大会",
    );
    await expect(guest).toHaveTitle("Lume | 第2回 冬のLT大会");
    await expect(guest.locator("video")).toBeVisible();
    await expect(audience).toHaveText("3人");
    await host.getByLabel("コメント", { exact: true }).fill("ようこそ！");
    await button(host, "送信").click();
    await expect(guest.getByRole("article")).toContainText("司会");
    await expect(guest.getByRole("article")).toContainText("ようこそ！");

    // ログインセッションを持たない別のブラウザから直接視聴する。
    await expect(link(host, "配信画面だけを開く")).toHaveAttribute(
      "href",
      "/view",
    );
    // 新着を受信するまでグラフィックの読み込みを遅らせる。
    await view.route(
      "**/bundles/lume/view/overlay.js",
      async (route) => {
        await view.waitForResponse(
          async (response) =>
            response.url().includes("/_serverFn/") &&
            (await response.text()).includes("loading-LT"),
          { timeout: 12_000 },
        );
        await route.continue();
      },
      { times: 1 },
    );
    await view.goto("/view", { waitUntil: "domcontentloaded" });
    await expect(view).toHaveURL("/view");
    await expect(view.getByRole("heading", { level: 1 })).toHaveText(
      "第2回 冬のLT大会",
    );
    await expect(view.getByRole("navigation")).toHaveCount(0);
    await expect(button(view, "登壇登録")).toHaveCount(0);
    await expect(view.getByRole("textbox")).toHaveCount(0);
    await expect(button(view, "大会を終了")).toHaveCount(0);
    const anonymousPost = await view.evaluate(
      async ({ modulePath, eventId }) => {
        const api: typeof import("../src/api") = await import(modulePath);
        return api.runCommand({
          data: { eventId, operation: { type: "comment", body: "未ログイン" } },
        });
      },
      { modulePath: "/src/api.ts", eventId },
    );
    expect(anonymousPost.error).toBe("ログインし直してください");
    await expect
      .poll(() =>
        view.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth),
      )
      .toBeGreaterThan(0);
    await expect
      .poll(() =>
        view.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime),
      )
      .toBeGreaterThan(0);
    await expect(button(view, "音声を再生する")).toHaveCount(0);
    await expect(audience).toHaveText("4人");
    const viewer = (await rooms.listParticipants(eventId)).find((p) =>
      p.identity.startsWith("view:"),
    );
    expect(viewer?.permission).toMatchObject({
      canPublish: false,
      canPublishData: false,
      canSubscribe: true,
    });
    const overlay = view.frameLocator('iframe[title="弾幕"]');
    await expect(view.locator("iframe")).toBeAttached();
    // 初回の履歴は流さず、グラフィックの準備中に受信した新着は1回だけ流す。
    await guest.getByLabel("コメント", { exact: true }).fill("loading-LT");
    await button(guest, "送信").click();
    await expect(view.locator("iframe")).toBeVisible();
    await expect(overlay.getByText("loading-LT")).toHaveCount(1);
    await expect(overlay.locator('script[src*="socket"]')).toHaveCount(0);
    await expect(overlay.getByText("ようこそ！")).toHaveCount(0);
    await renameEvent(host, "冬のLT大会 スペシャル");
    await expect(view.getByRole("heading", { level: 1 })).toHaveText(
      "冬のLT大会 スペシャル",
    );
    await host.getByLabel("コメント", { exact: true }).fill("楽しい！");
    await button(host, "送信").click();
    await guest
      .getByLabel("コメント", { exact: true })
      .fill("すごい！ <b>LT</b>");
    await button(guest, "送信").click();
    const line = overlay.getByText("楽しい！");
    for (const comment of [line, overlay.getByText("すごい！ <b>LT</b>")]) {
      await expect(comment).toBeVisible();
      await expect(comment).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(comment).toHaveCSS(
        "-webkit-text-stroke-color",
        "rgb(0, 0, 0)",
      );
    }
    expect(
      await line.evaluate(() =>
        Array.from(document.fonts).some(
          (font) =>
            font.family.includes("Noto Sans JP Variable") &&
            font.status === "loaded",
        ),
      ),
    ).toBe(true);
    await expect
      .poll(() => line.evaluate((el) => el.getBoundingClientRect().x))
      .toBeLessThan(900);
    await view.screenshot({ path: test.info().outputPath("view.png") });
    await guest.setViewportSize({ width: 390, height: 844 });
    await expect
      .poll(() => guest.evaluate(() => document.documentElement.scrollWidth))
      .toBe(390);
    await guest.evaluate(() => document.fonts.ready.then(() => true));
    const mobileReactionPicker = button(guest, "ほかのリアクション");
    await mobileReactionPicker.click();
    const mobileReactionPalette = guest.getByRole("dialog", {
      name: "リアクションを選択",
    });
    await expect(mobileReactionPalette).toBeVisible();
    await expect
      .poll(() =>
        mobileReactionPalette.locator("img").evaluateAll(
          (icons) =>
            icons.filter(
              (icon) => (icon as HTMLImageElement).naturalWidth > 0,
            ).length,
        ),
      )
      .toBe(5);
    await guest.keyboard.press("Escape");
    await expect(mobileReactionPalette).toHaveCount(0);
    await guest.screenshot({
      path: test.info().outputPath("mobile.png"),
      fullPage: true,
    });
    await button(guest, "登壇登録").click();
    const mobileDialog = guest.getByRole("dialog", { name: "登壇登録" });
    await expect(mobileDialog).toBeInViewport({ ratio: 1 });
    await expect(
      mobileDialog.getByRole("button", { name: "登録する" }),
    ).toBeInViewport();
    await mobileDialog.getByRole("button", { name: "キャンセル" }).click();
    await host.screenshot({
      path: test.info().outputPath("stage.png"),
      fullPage: true,
    });
    for (let count = 0; count < 3; count += 1) {
      await mobileReactionPicker.click();
      await mobileReactionPalette
        .getByRole("button", { name: "拍手" })
        .click();
    }
    await expect(view.getByTestId("reaction-burst").first()).toBeVisible();
    const bursts = speaker.getByTestId("reaction-burst");
    await expect(bursts.first()).toHaveAttribute("alt", "👏");
    await expect(bursts).toHaveCount(0);
    // 司会の別タブも独立した受信専用接続になり、元の司会用接続を維持する。
    const opened = host.context().waitForEvent("page");
    await link(host, "配信画面だけを開く").click();
    const secondView = await opened;
    try {
      await expect(secondView).toHaveURL("/view");
      await expect(secondView.locator("video")).toBeVisible();
      await expect(audience).toHaveText("5人");
      const views = (await rooms.listParticipants(eventId)).filter((p) =>
        p.identity.startsWith("view:"),
      );
      expect(views).toHaveLength(2);
      for (const participant of views) {
        expect(participant.permission?.canPublish).toBe(false);
        expect(participant.permission?.canPublishData).toBe(false);
      }
    } finally {
      await secondView.close();
    }
    await expect(audience).toHaveText("4人");
    await button(speaker, "共有を停止").click();
    await expect(guest.locator("video")).toHaveCount(0);
    await expect(button(speaker, "発表を終了")).toBeVisible();
    await button(speaker, "発表を終了").click();
    await expect(guest.locator("audio")).toHaveCount(0);
    await register(host, "飛び入り発表の仮題");
    await button(host, "編集").click();
    await host.getByLabel("発表タイトル").fill("飛び入り発表");
    await button(host, "保存する").click();
    await expect(host).toHaveURL("/live");
    await expect(
      host.getByRole("heading", { name: "飛び入り発表", exact: true }),
    ).toBeVisible();
    await expect(audience).toHaveText("4人");
    await button(host, "指名する").click();
    await expect(button(guest, "ほかのリアクション")).toBeVisible();
    await button(host, "司会マイクをオン").click();
    await expect(guest.locator("audio")).toHaveCount(1);
    await button(host, "発表を開始").click();
    await button(host, "画面共有").click();
    await expect(guest.locator("video")).toBeVisible();
    await expect(button(guest, "ほかのリアクション")).toBeVisible();
    await button(host, "発表を終了").click();
    await expect(guest.locator("video")).toHaveCount(0);
    await expect(guest.locator("audio")).toHaveCount(1);
    await expect(button(host, "司会マイクをオフ")).toBeVisible();
    const moderator = await rooms.getParticipant(eventId, hostIdentity);
    expect(moderator.permission?.canPublishSources).toEqual([
      TrackSource.MICROPHONE,
    ]);
    await button(host, "司会マイクをオフ").click();
    await expect(guest.locator("audio")).toHaveCount(0);

    // 切断時は発表を保持し、再入室後に発表者権限を復元する。
    await register(speaker, "もう一つの発表");
    await button(host, "指名する").click();
    await button(speaker, "発表を開始").click();
    await button(speaker, "退室").click();
    await expect(button(host, "強制終了")).toBeVisible();
    await button(speaker, "配信に参加").click();
    await button(speaker, "マイクをオン").click();
    await expect(guest.locator("audio")).toHaveCount(1);
    await button(speaker, "退室").click();
    await expect
      .poll(async () => (await rooms.listParticipants(eventId)).length)
      .toBe(3);
    await confirmAction(host, "強制終了", "強制終了する");
    await expect(host.getByText("発表済み")).toHaveCount(3);
    await guest.reload();
    await expect(guest.getByRole("article").first()).toContainText(
      "ようこそ！",
    );
    await confirmAction(host, "大会を終了", "キャンセル");
    await expect(button(host, "大会を終了")).toBeFocused();
    await expect(host.getByText("開催中", { exact: true })).toBeVisible();
    await confirmAction(host, "大会を終了", "終了する");
    await expect(host).toHaveURL("/venue");
    await expect(host.getByText("開催前")).toBeVisible();
    await expect(view.getByText("配信開始をお待ちください")).toBeVisible();
    await expect(view.locator("video,audio,iframe")).toHaveCount(0);
    await expect(view.getByRole("heading", { level: 1 })).toHaveText(
      "UniProject LT大会",
    );
    await expect(speaker.getByText("開催前")).toBeVisible();
    await expect(speaker.getByRole("heading", { level: 1 })).toHaveText(
      "UniProject LT大会",
    );
    await expect(host.getByRole("listitem")).toHaveCount(0);
    expect(await rooms.listRooms([eventId])).toHaveLength(0);
    await button(host, "大会を開始").click();
    await expect(view.getByText("次の発表を待っています")).toBeVisible();
    await view.goto("/live");
    await expect(view).toHaveURL(/\/login\?next=/);
    await expect(button(view, "UniQUEでログイン")).toBeVisible();
    await expect(host.getByText("コメントはまだありません")).toBeVisible();
    await confirmAction(host, "大会を終了", "終了する");
    await expect(host.getByText("開催前")).toBeVisible();
    await button(host, "ログアウト").click();
    await expect(host).toHaveURL("/login");
    await expect(button(host, "UniQUEでログイン")).toBeVisible();
    await link(host, "ログインせずに視聴する").click();
    await expect(host).toHaveURL("/view");
    await expect(host.getByText("配信開始をお待ちください")).toBeVisible();
  } finally {
    await Promise.all([host, speaker, guest, view].map((page) => page.close()));
    if (app.exitCode === null && app.signalCode === null) {
      const exited = once(app, "exit");
      app.kill();
      await exited;
    }
    provider.close();
    await database.close();
  }
});
