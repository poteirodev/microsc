"use client";
import { useMicro } from "../../src/App";
import { Reports } from "../../src/Reports";

export default function Page() {
  const { data, line, save, busy } = useMicro();
  return <Reports data={data} line={line} save={save} busy={busy} />;
}
