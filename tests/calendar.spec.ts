import { expect, type Page } from "@playwright/test";
import { dayKey, japanTime, monthStart } from "../src/calendar";
import { button, confirmAction, link, login, register, test } from "./e2e";

test("未ログインでイベントを閲覧でき、管理操作と司会者名は表示しない", async ({
  page,
  database,
}) => {
  await database.pool.query(
    `insert into "user" (id, name, email) values ('owner', '非公開の司会者', 'owner@example.org')`,
  );
  await database.pool.query(
    `insert into venue (host_id, event_name, starts_at, ends_at)
     values ('owner', '公開テストイベント', now() - interval '1 hour', now() + interval '1 hour')`,
  );
  await page.goto("/calendar");
  const heading = page.getByRole("heading", { name: "公開テストイベント" });
  await expect(heading).toBeVisible();
  await expect(page.getByText("非公開の司会者")).toHaveCount(0);
  await expect(button(page, "イベントを設定")).toHaveCount(0);
  await expect(link(page, "会場を開く")).toHaveCount(0);
  await button(page, "前の月").click();
  await expect(heading).toHaveCount(0);
  await button(page, "今日").click();
  await expect(heading).toBeVisible();
});

async function announce(host: Page, member: Page, viewer: Page) {
  await button(host, "司会マイクをオン").click();
  await expect(button(host, "司会マイクをオフ")).toBeEnabled();
  await expect(button(host, "画面共有")).toHaveCount(0);
  for (const page of [host, member, viewer]) {
    await expect(page.getByText("司会からのアナウンス")).toBeVisible();
    await expect(page.locator("video")).toHaveCount(0);
  }
  for (const page of [member, viewer]) {
    await expect
      .poll(() =>
        page
          .locator("audio")
          .evaluate((audio: HTMLAudioElement) => audio.currentTime),
      )
      .toBeGreaterThan(0);
  }
  await expect(viewer.getByText("guest")).toHaveCount(0);
}

test("ログインに失敗しても再試行でカレンダーや指定したイベントに戻る", async ({
  browser,
  database,
}) => {
  await database.pool.query(
    `insert into "user" (id, name, email) values ('owner', '司会', 'owner@example.org')`,
  );
  const { rows } = await database.pool.query(
    `insert into venue (host_id, starts_at, ends_at)
     values ('owner', now(), now() + interval '1 hour') returning event_id`,
  );
  for (const path of [
    "/calendar",
    `/events?event=${rows[0].event_id}`,
    "/live",
  ]) {
    const page = await browser.newPage();
    try {
      await page.goto(path);
      if (path === "/calendar") await link(page, "ログイン").click();
      await button(page, "UniQUEでログイン").click();
      await expect(link(page, "guest")).toBeVisible();
      const params = new URL(page.url()).searchParams;
      const callback = new URL(params.get("redirect_uri") ?? "");
      callback.searchParams.set("state", params.get("state") ?? "");
      callback.searchParams.set("error", "access_denied");
      await page.goto(callback.href);
      await expect(page.getByRole("alert")).toContainText(
        "ログインに失敗しました",
      );
      await button(page, "UniQUEでログイン").click();
      await link(page, "guest").click();
      await expect(page).toHaveURL(path);
    } finally {
      await page.close();
    }
  }
});

test("42日より先のイベントも一覧から詳細を開ける", async ({
  page,
  database,
}) => {
  await login(page, "host");
  const { rows } = await database.pool.query(
    `insert into venue (event_name, host_id, starts_at, ends_at)
     select '遠い予定', id, now() + interval '43 days', now() + interval '43 days 1 hour'
     from "user" returning event_id`,
  );
  await page.reload();
  await page.getByRole("link", { name: /遠い予定/ }).click();
  await expect(page).toHaveURL(`/events?event=${rows[0].event_id}`);
  await expect(page.getByRole("heading", { name: "遠い予定" })).toBeVisible();
});

test("イベントの切り替えでエラーを消し、未開催のイベントは登録を残して再設定できる", async ({
  page,
  database,
}) => {
  await login(page, "host");
  await database.pool.query(
    `insert into venue (event_name, host_id, starts_at, ends_at)
     select '延期するイベント', id, now() - interval '1 hour', now() + interval '1 hour' from "user"`,
  );
  await page.reload();
  await register(page, "残す登壇");
  await register(page, "削除する登壇");
  // 削除の確認中に別の端末で削除され、操作が失敗した状態を作る。
  await page
    .getByRole("listitem")
    .filter({ hasText: "削除する登壇" })
    .getByRole("button", { name: "登録を削除" })
    .click();
  await database.pool.query("delete from talk where title = '削除する登壇'");
  await button(page, "削除する").click();
  await expect(page.getByRole("alert")).toContainText(
    "イベントの状態が変わりました",
  );
  await database.pool.query(
    "update venue set ends_at = now() where host_id is not null",
  );
  await expect(page.getByText("開催予定のイベントはありません")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await link(page, "カレンダー").click();
  await expect(page.getByRole("article")).toContainText("未開催");
  await button(page, "編集").click();
  const start = japanTime(new Date(Date.now() + 86_400_000));
  await page.getByLabel("開始日時").fill(start);
  await button(page, "保存する").click();
  await link(page, "会場を開く").click();
  await expect(page.getByRole("listitem")).toContainText("残す登壇");
});

test("作成時に主催者を指定し、編集から別の人に引き継げる", async ({
  browser,
  page,
  database,
}) => {
  const guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  try {
    await login(page, "host", "/calendar");
    await login(guest, "guest");
    // ユーザー名の保存を始める前からの利用者を再現する。
    await button(guest, "ログアウト").click();
    await expect(guest).toHaveURL("/login");
    await database.pool.query(
      `update "user" set username = null where name = 'guest'`,
    );

    await button(page, "イベントを設定").click();
    await page
      .getByLabel("イベント名", { exact: true })
      .fill("引き継ぎイベント");
    const host = page.getByRole("combobox", { name: "主催者" });
    await host.fill("@visitor");
    await expect(page.getByText("該当するユーザーがいません。")).toBeVisible();
    await host.press("Escape");
    await button(page, "設定する").click();
    await expect(page.getByRole("alert")).toContainText(
      "主催者が見つかりません",
    );

    await login(guest, "guest", "/calendar");
    await button(page, "主催者の指定を解除").click();
    await expect(host).toHaveValue("");
    await host.fill("gue");
    await page.getByRole("option", { name: /guest.*@visitor/ }).click();
    await expect(host).toHaveValue("@visitor");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await button(page, "設定する").click();
    await expect(page.getByRole("article")).toContainText("guest");
    await expect(button(page, "編集")).toHaveCount(0);
    await expect(button(page, "取り消し")).toHaveCount(0);
    await guest.reload();
    await button(guest, "編集").click();
    const nextHost = guest.getByRole("combobox", { name: "主催者" });
    await expect(nextHost).toHaveValue("");
    await button(guest, "主催者の候補を表示").click();
    await expect(guest.getByRole("option")).toHaveCount(2);
    await expect(guest.getByRole("listbox")).toBeInViewport({ ratio: 1 });
    await nextHost.fill("@ho");
    await expect(guest.getByRole("option")).toHaveCount(1);
    await nextHost.press("ArrowDown");
    await nextHost.press("Enter");
    await expect(nextHost).toHaveValue("@host");
    await button(guest, "保存する").click();
    await expect(guest.getByRole("article")).toContainText("host");
    await expect(button(guest, "編集")).toHaveCount(0);
    await link(guest, "会場を開く").click();
    await expect(button(guest, "登壇登録")).toBeVisible();
    await expect(button(guest, "イベントを開始")).toHaveCount(0);
    await page.reload();
    await expect(button(page, "取り消し")).toBeVisible();
    await link(page, "会場を開く").click();
    await expect(button(page, "イベントを開始")).toBeVisible();
  } finally {
    await guest.close();
  }
});

test("主催者を指定しない場合は作成者がそのイベントだけを進行する", async ({
  browser,
  database,
}) => {
  const owner = await browser.newPage({ timezoneId: "America/New_York" });
  const guest = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const viewer = await browser.newPage();
  try {
    await login(owner, "speaker", "/calendar");
    const day = monthStart(dayKey(new Date()), 1);
    await button(owner, "次の月").click();
    await button(owner, "イベントを設定").click();
    const dialog = owner.getByRole("dialog");
    await expect(dialog.getByLabel("開始日時")).toHaveValue(`${day}T19:00`);
    await dialog.getByLabel("イベント名").fill("新春LTイベント");
    await button(owner, "設定する").click();
    const card = owner.getByRole("article");
    await expect(card).toContainText("新春LTイベント");
    await expect(card).toContainText("speaker");
    await button(owner, "編集").click();
    await dialog.getByLabel("イベント名").fill("新春LTイベント 特別編");
    await dialog.getByLabel("終了日時").fill(`${day}T20:30`);
    await button(owner, "保存する").click();
    await expect(card).toContainText("20:30");
    await owner.screenshot({
      path: test.info().outputPath("calendar.png"),
      fullPage: true,
    });

    await button(owner, "イベントを設定").click();
    await dialog.getByLabel("イベント名").fill("同じ時間のイベント");
    await expect(dialog.getByRole("alert")).toContainText(
      "新春LTイベント 特別編",
    );
    await expect(button(owner, "設定する")).toBeDisabled();
    await dialog.getByLabel("開始日時").fill(`${day}T20:30`);
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await expect(button(owner, "設定する")).toBeEnabled();
    await button(owner, "キャンセル").click();
    await link(owner, "会場を開く").click();
    await expect(button(owner, "イベントを開始")).toBeDisabled();
    await expect(owner.getByRole("banner")).toContainText("司会");
    const eventUrl = owner.url();
    await login(guest, "guest", eventUrl);
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText(
      "新春LTイベント 特別編",
    );
    await expect(button(guest, "イベントを開始")).toHaveCount(0);
    await register(guest, "次回の登壇");

    await link(guest, "カレンダー").click();
    await button(guest, "次の月").click();
    await expect(guest.getByRole("article")).toContainText("特別編");
    await expect(button(guest, "取り消し")).toHaveCount(0);
    await button(guest, "今日").click();
    await button(guest, "イベントを設定").click();
    await expect(guest.getByRole("dialog")).toBeInViewport({ ratio: 1 });
    await guest
      .getByLabel("イベント名", { exact: true })
      .fill("飛び入りイベント");
    await button(guest, "今から").click();
    await button(guest, "設定する").click();
    await expect(guest.getByRole("article")).toContainText("飛び入りイベント");
    await expect(guest.getByRole("article")).toContainText("自分");
    await expect
      .poll(() => guest.evaluate(() => document.documentElement.scrollWidth))
      .toBe(390);
    await guest.screenshot({
      path: test.info().outputPath("calendar-mobile.png"),
      fullPage: true,
    });
    await link(guest, "会場を開く").click();
    await expect(guest.getByRole("listitem")).toHaveCount(0);
    await button(guest, "イベントを開始").click();
    await expect(guest).toHaveURL("/live");
    await button(guest, "配信に参加").click();
    await expect(button(guest, "司会マイクをオン")).toBeEnabled();
    await owner.reload();
    await expect(owner.getByText("次回の登壇")).toBeVisible();
    await link(owner, "配信").click();
    await expect(owner.getByRole("heading", { level: 1 })).toHaveText(
      "飛び入りイベント",
    );
    await expect(button(owner, "イベントを終了")).toHaveCount(0);
    await button(owner, "配信に参加").click();
    await expect(button(owner, "退室")).toBeVisible();
    await expect(button(owner, "司会マイクをオン")).toHaveCount(0);
    await viewer.goto("/view");
    await expect(viewer.getByText("次の発表を待っています")).toBeVisible();
    // 登壇登録がゼロでも、そのイベントの司会だけが開会の挨拶を配信できる。
    await announce(guest, owner, viewer);
    await expect(guest.getByRole("listitem")).toHaveCount(0);
    await guest.screenshot({
      path: test.info().outputPath("host-mic.png"),
      fullPage: true,
    });
    await viewer.screenshot({ path: test.info().outputPath("host-view.png") });
    await link(guest, "カレンダー").click();
    await expect(guest.getByText("配信に参加中")).toBeVisible();
    await button(guest, "次の月").click();
    await guest
      .getByRole("article")
      .filter({ hasText: "特別編" })
      .getByRole("link", { name: "会場を開く" })
      .click();
    await expect(guest.getByText("次回の登壇")).toBeVisible();
    await expect(button(guest, "イベントを開始")).toHaveCount(0);
    await expect(guest.getByRole("complementary")).toContainText(
      "飛び入りイベント",
    );
    await button(guest, "司会マイクをオフ").click();
    await expect(viewer.locator("audio")).toHaveCount(0);
    await expect(viewer.getByText("次の発表を待っています")).toBeVisible();
    await link(guest, "配信に戻る").click();
    await expect(button(guest, "司会マイクをオン")).toBeEnabled();
    await register(owner, "本日の発表");
    await button(guest, "指名する").click();
    await button(owner, "発表を開始").click();
    await button(owner, "マイクをオン").click();
    await expect(viewer.locator("audio")).toHaveCount(1);
    await expect(viewer.getByText("司会からのアナウンス")).toHaveCount(0);
    await button(owner, "発表を終了").click();
    await expect(guest.getByText("発表済み")).toBeVisible();
    await expect(viewer.locator("audio")).toHaveCount(0);
    // 最後の発表後もマイクだけで閉会の挨拶ができ、閉会とともに音声が止まる。
    await announce(guest, owner, viewer);
    await confirmAction(guest, "イベントを終了", "終了する");
    await expect(viewer.locator("audio")).toHaveCount(0);
    await expect(guest.getByText("次回の登壇")).toBeVisible();
    await expect(guest.getByRole("banner")).not.toContainText("司会");
    await expect(owner.getByRole("banner")).toContainText("司会");
    await link(owner, "カレンダー").click();
    await button(owner, "次の月").click();
    const special = owner
      .getByRole("article")
      .filter({ hasText: "新春LTイベント 特別編" });
    await expect(special).toBeVisible();
    await confirmAction(owner, "取り消し", "取り消す");
    await expect(special).toHaveCount(0);
    await link(owner, "会場").click();
    await expect(
      owner.getByText("開催予定のイベントはありません"),
    ).toBeVisible();
    await expect(owner.getByRole("banner")).not.toContainText("司会");
    await expect(button(owner, "イベントを開始")).toHaveCount(0);
    await owner.screenshot({
      path: test.info().outputPath("empty-venue.png"),
      fullPage: true,
    });
    await link(owner, "配信").click();
    await expect(link(owner, "カレンダーでイベントを設定")).toBeVisible();
    await expect(button(owner, "司会マイクをオン")).toHaveCount(0);
    await expect(button(owner, "配信に参加")).toHaveCount(0);
    await guest.goto(eventUrl);
    await expect(
      guest.getByText("このイベントは終了したか、取り消されました。"),
    ).toBeVisible();
    expect(
      (await database.pool.query('select * from "user" where is_host'))
        .rowCount,
    ).toBe(0);
  } finally {
    await Promise.all([owner.close(), guest.close(), viewer.close()]);
  }
});
