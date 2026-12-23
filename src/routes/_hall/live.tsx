import { createFileRoute, Link } from "@tanstack/react-router"
import { Radio } from "lucide-react"
import { Comments } from "../../components/Comments"
import { TalkList } from "../../components/TalkList"
import { useHall } from "../../hooks/useVenue"

export const Route = createFileRoute("/_hall/live")({ component: LivePage })

function LivePage() {
  const { state, actions } = useHall()
  if (!state.live) {
    return (
      <section className="panel grid justify-items-center gap-4 px-5 py-16 text-center">
        <Radio size={36} className="text-muted" />
        <h2>配信開始をお待ちください</h2>
        <p>大会が始まると、このページから配信に参加できます。</p>
        <Link className="font-semibold underline underline-offset-4" to="/venue">
          会場で登壇リストを見る
        </Link>
      </section>
    )
  }
  return (
    <>
      <Comments eventId={state.eventId} />
      <div className="lg:col-span-2">
        <TalkList state={state} actions={actions} />
      </div>
    </>
  )
}
