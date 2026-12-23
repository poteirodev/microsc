"use client";
import { useMicro } from "../src/App";
import { Explorer } from "../src/Explorer";

export default function Page() {
  const { data, line, select, go, seq, save } = useMicro();
  return (
    <Explorer
      key={seq}
      data={data}
      line={line}
      select={select}
      open={go}
      save={save}
    />
  );
}
