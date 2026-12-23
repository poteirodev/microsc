"use client";
import { useMicro } from "../../src/App";
import { Travel } from "../../src/Travel";

export default function Page() {
  const { data, line, save, busy, choice, refresh, driver } = useMicro();
  return (
    <Travel
      data={data}
      line={line}
      save={save}
      busy={busy}
      choice={choice}
      refresh={refresh}
      driver={driver}
    />
  );
}
