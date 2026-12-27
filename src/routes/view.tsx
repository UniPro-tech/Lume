import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import type { ViewState } from "../api";
import { Loading } from "../components/Account";
import { useEventTitle, useView } from "../hooks/useVenue";

const ViewStream = lazy(() =>
  import("../components/ViewStream").then((m) => ({ default: m.ViewStream })),
);

export const Route = createFileRoute("/view")({ component: ViewPage });

function ViewPage() {
  const query = useView();
  if (!query.data) return <Loading query={query} />;
  return <Display key={query.data.eventId} state={query.data} />;
}

function Display({ state }: { state: ViewState }) {
  useEventTitle(state.eventName);
  return (
    <main className="fixed inset-0 isolate grid place-items-center overflow-hidden bg-black text-white">
      {state.live ? (
        <Suspense fallback={<p className="text-white/75">配信を読み込み中…</p>}>
          <ViewStream state={state} />
        </Suspense>
      ) : (
        <div className="grid justify-items-center gap-5 px-8 text-center">
          <img src="/lume.svg" alt="" className="size-16" />
          <h1 className="text-[clamp(1.5rem,4vw,4rem)] wrap-anywhere">
            {state.eventName}
          </h1>
          <p className="text-[clamp(0.95rem,1.6vw,2rem)] text-white/70">
            配信開始をお待ちください
          </p>
        </div>
      )}
    </main>
  );
}
