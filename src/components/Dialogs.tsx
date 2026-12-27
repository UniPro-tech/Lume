import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import type { ReactNode } from "react";

export function DialogContent({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="dialog-backdrop" />
      <Dialog.Popup className={wide ? "dialog-popup max-w-xl" : "dialog-popup"}>
        <Dialog.Title className="mb-5">{title}</Dialog.Title>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

export function DialogActions({
  submitLabel,
  disabled = false,
}: {
  submitLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Dialog.Close>キャンセル</Dialog.Close>
      <Button type="submit" className="btn-primary" disabled={disabled}>
        {submitLabel}
      </Button>
    </div>
  );
}

type ConfirmActionProps = AlertDialog.Trigger.Props & {
  heading: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
};

export function ConfirmAction({
  heading,
  description,
  confirmLabel,
  onConfirm,
  ...trigger
}: ConfirmActionProps) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger {...trigger} />
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="dialog-backdrop" />
        <AlertDialog.Popup className="dialog-popup grid gap-4">
          <AlertDialog.Title>{heading}</AlertDialog.Title>
          <AlertDialog.Description className="wrap-anywhere">
            {description}
          </AlertDialog.Description>
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialog.Close>キャンセル</AlertDialog.Close>
            <AlertDialog.Close className="btn-danger" onClick={onConfirm}>
              {confirmLabel}
            </AlertDialog.Close>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
