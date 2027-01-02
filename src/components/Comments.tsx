import { Button } from "@base-ui/react/button";
import { Input } from "@base-ui/react/input";
import { MessageCircle, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useActions, useComments } from "../hooks/useEvent";
import { COMMENT_LIMIT, commentBody } from "../model";

export function Comments({ eventId }: { eventId: string }) {
  const { data, isError } = useComments(eventId);
  const { run, busy, error } = useActions(eventId);
  const [text, setText] = useState("");
  const body = commentBody.safeParse(text);
  const message =
    !body.success && text.trim() ? body.error.issues[0].message : error;
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    if (data && log.current && follow.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [data]);
  return (
    <section className="panel flex h-95 flex-col lg:h-auto">
      <div className="panel-heading">
        <h2 className="flex items-center gap-1.5 text-base sm:gap-2.5 sm:text-lg">
          <MessageCircle size={21} />
          コメント
        </h2>
      </div>
      <div
        role="log"
        className="min-h-0 flex-[1_0_0] space-y-5 overflow-y-auto p-5 wrap-anywhere"
        ref={log}
        onScroll={({ currentTarget: el }) => {
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 45;
        }}
      >
        {isError && <p role="alert">コメントを再取得しています</p>}
        {data?.length === 0 && (
          <p className="px-4 py-19 text-center text-[#898980]">
            コメントはまだありません
          </p>
        )}
        {data?.map((comment) => (
          <article key={comment.id}>
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <strong>{comment.author}</strong>
              {comment.isHost && (
                <span className="tag bg-host-soft text-host">司会</span>
              )}
              <time className="ml-auto text-xs text-muted">
                {new Date(comment.createdAt).toLocaleTimeString("ja-JP", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </div>
            <p className="mt-1 text-sm whitespace-pre-wrap text-ink">
              {comment.body}
            </p>
          </article>
        ))}
      </div>
      {message && <p role="alert">{message}</p>}
      <p className="px-3.5 pb-2 text-xs text-muted">
        コメント本文はログイン不要の視聴画面にも流れます。
      </p>
      <form
        className="flex items-center gap-2 border-t border-line p-3.5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!body.success || busy) return;
          follow.current = true;
          if (await run({ type: "comment", body: body.data })) setText("");
        }}
      >
        <Input
          aria-label="コメント"
          placeholder="コメントを入力"
          maxLength={COMMENT_LIMIT}
          disabled={busy}
          value={text}
          onValueChange={setText}
        />
        <Button
          type="submit"
          className="btn-primary size-10.5 shrink-0"
          aria-label="送信"
          disabled={busy || !body.success}
        >
          <Send size={18} />
        </Button>
      </form>
    </section>
  );
}
