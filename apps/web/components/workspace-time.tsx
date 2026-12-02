// An explicit UTC display is consistent across server and browser rendering.
export function WorkspaceTime({ value }: { value: string }) {
  return <time dateTime={value} title={value}>{new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value))} UTC</time>;
}
