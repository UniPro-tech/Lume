import { createFileRoute } from "@tanstack/react-router"
import { TalkList } from "../../components/TalkList"
import { useHall } from "../../hooks/useVenue"

export const Route = createFileRoute("/_hall/venue")({ component: VenuePage })

function VenuePage() {
  const { state, actions } = useHall()
  return (
    <>
      {!state.live && (
        <p className="sm:-mt-2.5">登壇登録を受付中です。大会が始まると「配信」から参加できます。</p>
      )}
      <TalkList state={state} actions={actions} />
    </>
  )
}
