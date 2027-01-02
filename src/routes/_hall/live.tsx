import { createFileRoute } from "@tanstack/react-router";
import { Radio } from "lucide-react";
import { Comments } from "../../components/Comments";
import { TalkList } from "../../components/TalkList";
import { useHall } from "../../hooks/useEvent";

export const Route = createFileRoute("/_hall/live")({ component: LivePage });

function LivePage() {
  const { state } = useHall();
  return (
    <>
      {state.live ? (
        <Comments eventId={state.eventId} />
      ) : (
        <section className="panel grid justify-items-center gap-4 px-5 py-10 text-center">
          <Radio size={36} className="text-muted" />
          <h2>配信開始をお待ちください</h2>
          <p>イベントが始まると、このページから配信に参加できます。</p>
        </section>
      )}
      <TalkList />
    </>
  );
}
