"use client";
import { useMicro } from "../../src/App";
import { InfoView } from "../../src/Explorer";

export default function Page() {
  const { data, line, select, go } = useMicro();
  return (
    <InfoView
      data={data}
      line={line}
      select={select}
      fares={false}
      back={() => go(0)}
    />
  );
}
