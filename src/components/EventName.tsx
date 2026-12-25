import { Dialog } from "@base-ui/react/dialog";
import { Field } from "@base-ui/react/field";
import { Pencil } from "lucide-react";
import { useEditDialog } from "../hooks/useEditDialog";
import { useEventTitle, useHall } from "../hooks/useVenue";
import { EVENT_NAME_LIMIT, eventName } from "../model";
import { DialogActions, DialogContent } from "./Dialogs";

export function EventName() {
  const { state, actions } = useHall();
  useEventTitle(state.eventName);

  return (
    <div className="flex min-w-0 flex-[1_1_13rem] items-center gap-1.5">
      <h1 className="text-[clamp(1.3rem,3vw,1.7rem)] wrap-anywhere">{state.eventName}</h1>
      {state.me.isHost && <RenameDialog disabled={actions.busy} />}
    </div>
  );
}

function RenameDialog({ disabled }: { disabled: boolean }) {
  const { state } = useHall();
  const { rootProps, busy, message, setMessage, save } = useEditDialog(state.eventId);

  return (
    <Dialog.Root {...rootProps}>
      <Dialog.Trigger
        className="btn-quiet shrink-0 text-muted"
        aria-label="大会名を編集"
        title="大会名を編集"
        disabled={disabled}
      >
        <Pencil size={17} />
      </Dialog.Trigger>
      <DialogContent title="大会名を編集">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const result = eventName.safeParse(new FormData(event.currentTarget).get("name"));
            if (!result.success) return setMessage(result.error.issues[0].message);
            return save({ type: "rename", name: result.data });
          }}
        >
          <fieldset className="grid min-w-0 gap-5" disabled={busy}>
            <Field.Root name="name">
              <Field.Label>大会名</Field.Label>
              <Field.Control required maxLength={EVENT_NAME_LIMIT} defaultValue={state.eventName} />
            </Field.Root>
            {message && <p role="alert">{message}</p>}
            <DialogActions submitLabel="保存する" />
          </fieldset>
        </form>
      </DialogContent>
    </Dialog.Root>
  );
}
