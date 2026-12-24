import { Link } from "@tanstack/react-router"
import { createAuthClient } from "better-auth/react"
import { ArrowRight, LogOut, MonitorPlay } from "lucide-react"
import { useState } from "react"

const auth = createAuthClient()

export function Brand() {
  return (
    <span className="flex items-center gap-1.5 font-brand text-xl leading-none font-extrabold tracking-[-0.06em] sm:gap-2.5 sm:text-[1.55rem]">
      <img className="size-6.5 sm:size-8" src="/lume.svg" alt="" width="32" height="32" />
      Lume
    </span>
  )
}

export function Loading({ query }: { query: { isError: boolean; refetch: () => void } }) {
  return (
    <main className="grid min-h-svh content-center justify-items-center gap-3">
      <Brand />
      {query.isError && (
        <button type="button" onClick={() => query.refetch()}>
          会場に再接続
        </button>
      )}
    </main>
  )
}

export function Login({ configured, callbackURL }: { configured: boolean; callbackURL: string }) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(() =>
    new URLSearchParams(window.location.search).has("error"),
  )
  async function signIn() {
    setPending(true)
    setFailed(false)
    try {
      const result = await auth.signIn.social({
        provider: "unique",
        callbackURL,
        errorCallbackURL: "/login?error=login",
      })
      if (result.error) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col bg-[#fcfbf7]">
      <header className="px-[4vw] py-8">
        <Brand />
      </header>
      <main className="m-auto w-full px-5 pt-3 pb-10 text-center">
        <img
          className="mx-auto mb-6 w-9/10 max-w-[364px]"
          src="/stage.svg"
          width="360"
          height="210"
          alt=""
        />
        <p className="mb-1.5 font-bold tracking-[0.07em] text-[#786640]">UniProject</p>
        <h1 className="text-[clamp(1.75rem,4vw,2.25rem)] tracking-[-0.04em]">LT大会へようこそ</h1>
        <p className="mt-3.5 mb-8 text-base">
          登壇も視聴も、<span className="inline-block">UniQUEアカウントで参加できます。</span>
        </p>
        <button
          type="button"
          className="btn-primary mx-auto min-h-[54px] w-full max-w-[312px] gap-4.5 rounded-xl text-base"
          disabled={!configured || pending}
          onClick={signIn}
        >
          {pending ? "接続中…" : "UniQUEでログイン"}
          <ArrowRight size={19} />
        </button>
        {!configured && (
          <p className="mt-4 text-sm" role="status">
            ログインには .env でUniQUEの設定が必要です。
          </p>
        )}
        {failed && (
          <p className="mx-auto mt-4 max-w-[420px]" role="alert">
            ログインに失敗しました。UniQUEの設定をご確認ください。
          </p>
        )}
        <Link
          to="/view"
          className="mt-6 inline-flex items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline"
        >
          <MonitorPlay size={18} />
          ログインせずに視聴する
        </Link>
      </main>
      <footer className="p-6 text-center text-xs tracking-[0.07em] text-[#817f77]">
        LIGHT up every TALK.
      </footer>
    </div>
  )
}

export function Logout() {
  const [failed, setFailed] = useState(false)
  async function signOut() {
    const result = await auth.signOut().catch(() => null)
    if (!result || result.error) return setFailed(true)
    window.location.replace("/login")
  }
  return (
    <button
      type="button"
      className="btn-quiet"
      aria-label="ログアウト"
      title="ログアウト"
      onClick={signOut}
    >
      <LogOut size={18} />
      {failed && "再試行"}
    </button>
  )
}
