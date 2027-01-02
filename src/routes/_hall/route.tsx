import { Button } from "@base-ui/react/button";
import { skipToken, useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  Navigate,
  Outlet,
  useLocation,
  useRouter,
  useSearch,
} from "@tanstack/react-router";
import {
  CalendarDays,
  ListOrdered,
  MonitorPlay,
  Play,
  Radio,
  Square,
  X,
} from "lucide-react";
import { lazy, Suspense } from "react";
import { type Event, getEvent } from "@/api";
import { Brand, Loading, Logout } from "@/components/Account";
import { ConfirmAction } from "@/components/Dialogs";
import { EventName } from "@/components/EventName";
import { HallContext, useActions, useEvent } from "@/hooks/useEvent";

const Stage = lazy(() =>
  import("@/components/Stage").then((m) => ({ default: m.Stage })),
);

export const Route = createFileRoute("/_hall")({ component: HallLayout });

function HallLayout() {
  const query = useEvent();
  const router = useRouter();
  if (query.isPending) return <Loading query={query} />;
  const data = query.data?.state;
  if (query.isError && !data) return <Loading query={query} />;
  if (!data) {
    const { pathname: path, search } = router.state.location;
    if (path === "/calendar") {
      return (
        <>
          <header className="border-b border-line bg-white">
            <div className="mx-auto flex min-h-[70px] w-[92%] max-w-[1180px] items-center justify-between">
              <Brand size="sm" />
              <Link
                to="/login"
                search={{ next: "/calendar" }}
                className="nav-link"
              >
                ログイン
              </Link>
            </div>
          </header>
          <main className="mx-auto grid w-[92%] max-w-[1180px] grid-cols-1 gap-4 pt-5 pb-18 sm:gap-5.5 sm:pt-8.5">
            <Outlet />
          </main>
        </>
      );
    }
    const next = path === "/live" ? path : undefined;
    const event = path === "/events" ? search.event : undefined;
    return <Navigate to="/login" search={{ next, event }} replace />;
  }
  return <Hall key={data.me.id} current={data} offline={query.isError} />;
}

function Hall({ current, offline }: { current: Event; offline: boolean }) {
  const navigate = Route.useNavigate();
  const path = useLocation({ select: (location) => location.pathname });
  const onLivePage = path === "/live";
  const onCalendarPage = path === "/calendar";
  const event = useSearch({ from: "/_hall/events", shouldThrow: false })?.event;
  const onEventsListPage = path === "/events" && !event;
  const selected = event !== current.eventId ? event : undefined;
  const other = useQuery({
    queryKey: ["event", selected],
    queryFn: selected
      ? ({ signal }) => getEvent({ data: { eventId: selected }, signal })
      : skipToken,
    refetchInterval: 5000,
    gcTime: 0,
  });
  const state = other.data ?? current;
  const { me, live, eventId } = state;
  const streamActions = useActions(current.eventId);
  const eventActions = useActions(eventId);
  const actions = selected ? eventActions : streamActions;
  const unavailable = selected && !other.data;
  const showEvent =
    !onCalendarPage && !onEventsListPage && !unavailable && !!state.schedule;
  const canStart = !current.live && state.schedule?.canStart;
  return (
    <HallContext value={{ state, actions }}>
      <header className="border-b border-line bg-white">
        <div className="mx-auto min-h-[70px] w-[92%] max-w-[1180px] grid grid-cols-3 items-center">
          <div className="flex justify-self-start gap-1.5 sm:gap-4">
            <Brand size="sm" />
            {((!onEventsListPage && !onCalendarPage && !unavailable) ||
              onLivePage ||
              current.live) && (
              <span
                data-live={live}
                className="tag flex items-center gap-1.5 rounded-full data-[live=true]:bg-live-soft data-[live=true]:text-live"
              >
                <span className="size-1.75 rounded-full bg-current" />
                {live ? "開催中" : "開催前"}
              </span>
            )}
          </div>
          <nav
            aria-label="メイン"
            className="order-last flex w-full items-center justify-center justify-self-start gap-1 pb-2 lg:order-0 lg:w-auto lg:pb-0"
          >
            <Link to="/calendar" className="nav-link">
              <CalendarDays size={17} />
              カレンダー
            </Link>
            <Link to="/events" className="nav-link">
              <ListOrdered size={17} />
              イベント
            </Link>
            <Link to="/live" className="nav-link">
              <Radio size={17} />
              会場
            </Link>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2.5 justify-self-end">
            {showEvent && me.isHost && (
              <span className="tag bg-host-soft text-host">司会</span>
            )}
            <span className="max-w-[19vw] truncate text-sm font-semibold sm:max-w-[25vw]">
              {me.name}
            </span>
            <Logout />
          </div>
        </div>
      </header>
      <main className="mx-auto grid w-[92%] max-w-[1180px] grid-cols-1 gap-4 pt-5 pb-18 sm:gap-5.5 sm:pt-8.5">
        {showEvent && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <EventName key={eventId} />
            {onLivePage && (
              <Link
                to="/view"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:bg-subtle"
              >
                <MonitorPlay size={17} />
                配信画面だけを開く
              </Link>
            )}
            {me.isHost &&
              (live ? (
                <ConfirmAction
                  className="btn-danger"
                  disabled={actions.busy}
                  heading="イベントを終了"
                  description={`「${state.eventName}」を終了しますか？ 配信が停止し、このイベントの登壇リストとコメントが削除されます。`}
                  confirmLabel="終了する"
                  onConfirm={async () => {
                    if (await actions.run({ type: "close" }))
                      await navigate({ to: "/events", replace: true });
                  }}
                >
                  <Square size={15} />
                  イベントを終了
                </ConfirmAction>
              ) : (
                <Button
                  className="border-transparent bg-ink text-white hover:bg-[#454542]"
                  disabled={actions.busy || !canStart}
                  onClick={async () => {
                    if (await actions.run({ type: "open" }))
                      await navigate({ to: "/live" });
                  }}
                >
                  <Play size={15} />
                  イベントを開始
                </Button>
              ))}
          </div>
        )}
        {showEvent && me.isHost && !live && !canStart && (
          <p>
            {current.live
              ? "別のイベントが開催中です。終了までお待ちください。"
              : "開始日時になると、イベントを開始できます。"}
          </p>
        )}
        {(offline || other.isError) && (
          <p role="alert">接続が不安定です。会場の情報を再取得しています。</p>
        )}
        {!onCalendarPage && actions.error && (
          <div className="flex items-center justify-between gap-2" role="alert">
            {actions.error}
            <Button
              className="btn-quiet"
              aria-label="閉じる"
              onClick={actions.reset}
            >
              <X size={16} />
            </Button>
          </div>
        )}
        <div
          className={
            current.live && onLivePage
              ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"
              : "contents"
          }
        >
          {/* 画面を移動しても同じ Room とマイク・画面共有を維持する。 */}
          {current.live && (
            <Suspense
              fallback={
                onLivePage && (
                  <div className="grid aspect-video place-items-center rounded-2xl bg-[#20201e] text-white">
                    配信を読み込み中…
                  </div>
                )
              }
            >
              <Stage
                key={current.eventId}
                state={current}
                actions={streamActions}
                compact={!onLivePage}
              />
            </Suspense>
          )}
          {unavailable ? (
            other.data === null ? (
              <div className="panel grid justify-items-center gap-3 p-8">
                <p>このイベントは終了したか、取り消されました。</p>
                <Link to="/calendar" className="font-semibold underline">
                  カレンダーに戻る
                </Link>
              </div>
            ) : (
              <Loading query={other} />
            )
          ) : !onCalendarPage && !onEventsListPage && !state.schedule ? (
            <section className="panel grid justify-items-center gap-4 px-5 py-12 text-center">
              <CalendarDays size={36} className="text-muted" />
              <h1 className="text-xl">開催予定のイベントはありません</h1>
              <Link
                to="/calendar"
                className="rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#454542]"
              >
                カレンダーでイベントを設定
              </Link>
            </section>
          ) : (
            <Outlet key={onCalendarPage ? "calendar" : eventId} />
          )}
        </div>
      </main>
    </HallContext>
  );
}
