import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";

type MicrophoneSelectProps = {
  devices: MediaDeviceInfo[];
  value: string;
  onValueChange: (id: string) => void;
  disabled: boolean;
};

export function MicrophoneSelect({
  devices,
  value,
  onValueChange,
  disabled,
}: MicrophoneSelectProps) {
  const items = [
    { value: "", label: "既定のマイク" },
    ...devices.map((device, i) => ({
      value: device.deviceId,
      label: device.label || `マイク ${i + 1}`,
    })),
  ];

  return (
    <Select.Root
      items={items}
      value={value}
      onValueChange={(id) => onValueChange(id ?? "")}
      disabled={disabled}
    >
      <Select.Trigger
        className="max-w-[min(200px,100%)] justify-between font-normal"
        aria-label="使用するマイク"
      >
        <Select.Value className="truncate" />
        <Select.Icon className="shrink-0 text-muted">
          <ChevronDown size={16} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          align="start"
          sideOffset={6}
          alignItemWithTrigger={false}
          className="z-30"
        >
          <Select.Popup className="min-w-(--anchor-width) max-w-[min(22rem,var(--available-width))] overflow-hidden rounded-xl border border-line bg-white text-sm shadow-lg">
            <Select.List className="max-h-[min(18rem,var(--available-height))] overflow-y-auto overscroll-contain p-1">
              {items.map((item) => (
                <Select.Item
                  key={item.value}
                  value={item.value}
                  className="grid cursor-pointer grid-cols-[1rem_1fr] items-center gap-2 rounded-lg px-2 py-2 outline-none select-none data-highlighted:bg-host-soft"
                >
                  <Select.ItemIndicator className="text-host">
                    <Check size={16} />
                  </Select.ItemIndicator>
                  <Select.ItemText className="col-start-2 wrap-anywhere">
                    {item.label}
                  </Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
