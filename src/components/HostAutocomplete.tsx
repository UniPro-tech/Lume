import { Autocomplete } from "@base-ui/react/autocomplete";
import { Field } from "@base-ui/react/field";
import { ChevronDown, X } from "lucide-react";
import { useState } from "react";
import type { HostCandidate } from "../api";
import { useHostCandidates } from "../hooks/useCalendar";

export function HostAutocomplete({
  current,
  onChange,
}: {
  current?: string;
  onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const hosts = useHostCandidates(open);
  const { contains } = Autocomplete.useFilter({ ignorePunctuation: false });

  return (
    <Field.Root name="hostUser">
      <Field.Label>主催者</Field.Label>
      <Autocomplete.Root
        items={hosts.data ?? []}
        openOnInputClick
        onOpenChange={setOpen}
        onValueChange={onChange}
        itemToStringValue={(host) => `@${host.username}`}
        filter={(host, query) =>
          contains(host.name, query) || contains(`@${host.username}`, query)
        }
      >
        <Autocomplete.InputGroup className="relative">
          <Autocomplete.Input
            className="pr-18"
            placeholder={
              current ? `${current}（自分）` : "名前または @ユーザー名で検索"
            }
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <div className="absolute inset-y-0 right-1 flex items-center">
            <Autocomplete.Clear
              className="btn-quiet"
              aria-label="主催者の指定を解除"
            >
              <X size={16} />
            </Autocomplete.Clear>
            <Autocomplete.Trigger
              className="btn-quiet"
              aria-labelledby={undefined}
              aria-label="主催者の候補を表示"
            >
              <ChevronDown size={16} />
            </Autocomplete.Trigger>
          </div>
        </Autocomplete.InputGroup>
        <Autocomplete.Portal>
          <Autocomplete.Positioner sideOffset={6} className="z-60">
            <Autocomplete.Popup className="w-(--anchor-width) overflow-hidden rounded-xl border border-line bg-white text-sm shadow-lg">
              <Autocomplete.Empty className="text-muted not-empty:px-3 not-empty:py-2">
                {hosts.isPending
                  ? "読み込み中…"
                  : hosts.isError
                    ? "候補を取得できません。ユーザー名を直接入力してください。"
                    : "該当するユーザーがいません。"}
              </Autocomplete.Empty>
              <Autocomplete.List className="max-h-[min(15rem,var(--available-height))] overflow-y-auto overscroll-contain p-1 empty:p-0">
                {(host: HostCandidate) => (
                  <Autocomplete.Item
                    key={host.username}
                    value={host}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-2 outline-none select-none data-highlighted:bg-host-soft"
                  >
                    <span className="truncate font-medium">{host.name}</span>
                    <span className="text-muted wrap-anywhere">
                      @{host.username}
                    </span>
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
      <Field.Description className="mt-1 text-xs">
        {current
          ? "空欄なら主催者は変わりません。"
          : "空欄なら自分が主催者になります。"}
        ほかの人を指定すると、予定の編集・取り消しやイベントの進行など、すべての司会権限がその人に移ります。
      </Field.Description>
    </Field.Root>
  );
}
