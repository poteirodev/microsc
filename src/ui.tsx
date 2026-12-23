import React, { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown, X, Search, BusFront } from "lucide-react";
import { color, type Line, type Data } from "./model";
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={title}
    >
      <section>
        <div className="modalHead">
          <h2>{title}</h2>
          <button aria-label="Cerrar" className="iconBtn" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modalBody">{children}</div>
      </section>
    </dialog>
  );
}
export function Badge({ line, icon = false }: { line: Line; icon?: boolean }) {
  return (
    <span
      className={"badge " + (line.num.length > 3 ? "long" : "")}
      style={{ background: color(line) }}
    >
      {icon ? <BusFront size={26} /> : line.num.padStart(2, "0")}
    </span>
  );
}
export function SearchField({
  value,
  change,
  placeholder = "Buscar línea, zona o parada",
}: {
  value: string;
  change: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search">
      <Search size={21} />
      <input
        type="text"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      {value && (
        <button aria-label="Limpiar búsqueda" onClick={() => change("")}>
          <X size={19} />
        </button>
      )}
    </div>
  );
}
export function Select({
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="select">
      <select {...props}>{children}</select>
      <ChevronDown size={17} />
    </span>
  );
}
export function Chooser({
  data,
  line,
  change,
}: {
  data: Data;
  line: Line;
  change: (id: number) => void;
}) {
  return (
    <label>
      Línea de transporte
      <Select value={line.id} onChange={(e) => change(+e.target.value)}>
        {data.lines.map((l) => (
          <option value={l.id} key={l.id}>
            Línea {l.num} · {l.name}
          </option>
        ))}
      </Select>
    </label>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
