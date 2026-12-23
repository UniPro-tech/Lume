import {
  createFileRoute,
  Link,
  Navigate,
  Outlet,
  useLocation,
  useRouter,
} from "@tanstack/react-router"
import { ListOrdered, MonitorPlay, Play, Plus, Radio, Square, X } from "lucide-react"
import { lazy, Suspense } from "react"
import type { Venue } from "../../api"
import { Brand, Loading, Logout } from "../../components/Account"
import { EventName } from "../../components/EventName"
import { HallContext, useActions, useVenue } from "../../hooks/useVenue"

const Stage = lazy(() => import("../../components/Stage").then((m) => ({ default: m.Stage })))

export const Route = createFileRoute("/_hall")({ component: HallLayout })

function HallLayout() {
  const query = useVenue()
  const router = useRouter()
  if (!query.data) return <Loading query={query} />
  const { state } = query.data
  if (!state) {
    const { pathname, search } = router.state.location
    const next = pathname === "/live" || pathname === "/register" ? pathname : undefined
    return (
      <Navigate
        to="/login"
        search={{ next, edit: next === "/register" ? search.edit : undefined }}
        replace
      />
    )
  }
  return <Hall key={state.eventId + state.me.id} state={state} offline={query.isError} />
}

function Hall({ state, offline }: { state: Venue; offline: boolean }) {
  const { me, live, eventId } = state
  const actions = useActions(eventId)
  const navigate = Route.useNavigate()
  const onLivePage = useLocation({ select: (location) => location.pathname === "/live" })
  return (
    <HallContext value={{ state, actions }}>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex min-h-[70px] w-[92%] max-w-[1180px] flex-wrap items-center justify-between gap-1.5 pt-3 lg:gap-2.5 lg:pt-0">
          <div className="flex items-center gap-1.5 sm:gap-4">
            <Brand />
            <span
              data-live={live}
              className="tag flex items-center gap-1.5 rounded-full data-[live=true]:bg-live-soft data-[live=true]:text-live"
            >
              <span className="size-1.75 rounded-full bg-current" />
              {live ? "開催中" : "開催前"}
            </span>
          </div>
          <nav
            aria-label="メイン"
            className="order-last flex w-full items-center justify-center gap-1 pb-2 lg:order-none lg:w-auto lg:pb-0"
          >
            <Link to="/venue" className="nav-link">
              <ListOrdered size={17} />
              会場
            </Link>
            <Link to="/live" className="nav-link">
              <Radio size={17} />
              配信
            </Link>
            <Link
              to="/register"
              state={{ fromLive: onLivePage }}
              className="nav-link"
              activeOptions={{ includeSearch: false }}
            >
              <Plus size={17} />
              登壇登録
            </Link>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {me.isHost && <span className="tag bg-host-soft text-host">司会</span>}
            <span className="max-w-[19vw] truncate text-sm font-semibold sm:max-w-[25vw]">
              {me.name}
            </span>
            <Logout />
          </div>
        </div>
      </header>
      <main className="mx-auto grid w-[92%] max-w-[1180px] grid-cols-1 gap-4 pt-5 pb-18 sm:gap-5.5 sm:pt-8.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <EventName state={state} actions={actions} />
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
              <button
                type="button"
                className="btn-danger"
                disabled={actions.busy}
                onClick={async () => {
                  if (
                    window.confirm(
                      `「${state.eventName}」を終了しますか？ 配信が停止し、登壇リストとコメントがすべて削除され、大会名が初期値に戻ります。`,
                    )
                  ) {
                    if (await actions.run({ type: "close" }))
                      await navigate({ to: "/venue", replace: true })
                  }
                }}
              >
                <Square size={15} />
                大会を終了
              </button>
            ) : (
              <button
                type="button"
                className="border-transparent bg-ink text-white hover:bg-[#454542]"
                disabled={actions.busy}
                onClick={async () => {
                  if (await actions.run({ type: "open" })) await navigate({ to: "/live" })
                }}
              >
                <Play size={15} />
                大会を開始
              </button>
            ))}
        </div>
        {offline && <p role="alert">接続が不安定です。会場の情報を再取得しています。</p>}
        {actions.error && (
          <div className="flex items-center justify-between gap-2" role="alert">
            {actions.error}
            <button type="button" className="btn-quiet" aria-label="閉じる" onClick={actions.reset}>
              <X size={16} />
            </button>
          </div>
        )}
        <div
          className={
            live && onLivePage
              ? "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]"
              : "contents"
          }
        >
          {/* 画面を移動しても同じ Room とマイク・画面共有を維持する。 */}
          {live && (
            <Suspense
              fallback={
                onLivePage && (
                  <div className="grid aspect-video place-items-center rounded-2xl bg-[#20201e] text-white">
                    配信を読み込み中…
                  </div>
                )
              }
            >
              <Stage state={state} actions={actions} compact={!onLivePage} />
            </Suspense>
          )}
          <Outlet />
        </div>
      </main>
    </HallContext>
  )
}
