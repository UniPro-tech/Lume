import type { Dialog } from "@base-ui/react/dialog";
import { useRef, useState } from "react";
import { type UserAction, useActions } from "./useEvent";

export function useEditDialog(eventId: string) {
  const actionsRef = useRef<Dialog.Root.Actions>(null);
  const { run, busy, error, reset } = useActions(eventId);
  const [message, setMessage] = useState("");

  function onOpenChange(
    open: boolean,
    details: Dialog.Root.ChangeEventDetails,
  ) {
    if (open) {
      reset();
      setMessage("");
    } else if (busy && details.reason !== "imperative-action") {
      details.cancel();
    }
  }

  async function save(operation: UserAction) {
    if (busy) return;
    setMessage("");
    if (await run(operation)) actionsRef.current?.close();
  }

  return {
    rootProps: { actionsRef, onOpenChange, disablePointerDismissal: true },
    busy,
    message: message || error,
    setMessage,
    save,
  };
}
