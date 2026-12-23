"use client";
import { useMicro } from "../../src/App";
import { DriverView } from "../../src/Operations";

export default function Page() {
  const { data, save, busy, warning, clear } = useMicro();
  return (
    <DriverView
      data={data}
      save={save}
      busy={busy}
      warning={warning}
      clear={clear}
    />
  );
}
