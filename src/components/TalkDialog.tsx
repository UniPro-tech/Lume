import { Dialog } from "@base-ui/react/dialog";
import { Field } from "@base-ui/react/field";
import type { Talk } from "../api";
import { useEditDialog } from "../hooks/useEditDialog";
import { useHall } from "../hooks/useVenue";
import {
  DESCRIPTION_LIMIT,
  isPending,
  LINK_LIMIT,
  TITLE_LIMIT,
  talkFields,
} from "../model";
import { DialogActions, DialogContent } from "./Dialogs";

export function TalkDialog({ handle }: { handle: Dialog.Handle<string> }) {
  const { state } = useHall();
  const { rootProps, busy, message, setMessage, save } = useEditDialog(
    state.eventId,
  );

  return (
    <Dialog.Root handle={handle} {...rootProps}>
      {({ payload: talkId }) => {
        const talk = state.talks.find((item) => item.id === talkId);
        return (
          <DialogContent title={talkId ? "登壇登録を編集" : "登壇登録"} wide>
            {talkId && (!talk?.mine || !isPending(talk.status)) ? (
              <div className="grid gap-5">
                <p role="alert">この登壇登録は編集できません。</p>
                <Dialog.Close className="justify-self-end">閉じる</Dialog.Close>
              </div>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const fields = talkFields.safeParse(Object.fromEntries(data));
                  if (!fields.success)
                    return setMessage(fields.error.issues[0].message);
                  return save(
                    talkId
                      ? { type: "edit", id: talkId, fields: fields.data }
                      : { type: "register", fields: fields.data },
                  );
                }}
              >
                <fieldset className="grid min-w-0 gap-5" disabled={busy}>
                  <TalkInputs talk={talk} />
                  {message && <p role="alert">{message}</p>}
                  <DialogActions
                    submitLabel={talkId ? "保存する" : "登録する"}
                  />
                </fieldset>
              </form>
            )}
          </DialogContent>
        );
      }}
    </Dialog.Root>
  );
}

function TalkInputs({ talk }: { talk?: Talk }) {
  return (
    <>
      <Field.Root name="title">
        <Field.Label>発表タイトル</Field.Label>
        <Field.Control
          required
          maxLength={TITLE_LIMIT}
          defaultValue={talk?.title}
        />
      </Field.Root>
      <Field.Root name="description">
        <Field.Label>
          発表概要 <small>任意</small>
        </Field.Label>
        <Field.Control
          render={<textarea rows={4} />}
          maxLength={DESCRIPTION_LIMIT}
          defaultValue={talk?.description}
        />
      </Field.Root>
      <Field.Root name="link">
        <Field.Label>
          関連リンク <small>任意</small>
        </Field.Label>
        <Field.Control
          type="url"
          maxLength={LINK_LIMIT}
          placeholder="https://"
          defaultValue={talk?.link}
        />
      </Field.Root>
    </>
  );
}
