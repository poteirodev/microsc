import { useEffect, useRef, useState } from "react";
import { BusFront, MapPin, ArrowRight } from "lucide-react";
import { Modal } from "./ui";
import type { Bus, Data } from "./model";
import { useBoarding } from "./boarding";

let audio: AudioContext | undefined;
// Desbloqueo durante un gesto de la persona, incluida la compra.
export function enableChime() {
  try {
    if (!audio || audio.state === "closed") audio = new AudioContext();
    if (audio.state !== "running") void audio.resume().catch(() => {});
  } catch {
    /* La alerta visual funciona sin Web Audio. */
  }
}
function chime() {
  try {
    enableChime();
    if (!audio) return;
    for (const [i, hz] of [659, 988].entries()) {
      const tone = audio.createOscillator(),
        volume = audio.createGain();
      const t = audio.currentTime + 0.04 + i * 0.17;
      tone.frequency.value = hz;
      volume.gain.setValueAtTime(0.001, t);
      volume.gain.exponentialRampToValueAtTime(0.14, t + 0.018);
      volume.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      tone.connect(volume).connect(audio.destination);
      tone.start(t);
      tone.stop(t + 0.44);
    }
  } catch {}
}

export function Arrival({
  data,
  bus,
  busy,
  error,
  board,
  onTrip,
}: {
  data: Data;
  bus: Bus;
  busy: boolean;
  error: string;
  board: () => Promise<void>;
  onTrip: boolean;
}) {
  const { open, late, left } = useBoarding(data);
  const [hidden, hide] = useState(false);
  const sounded = useRef(false);
  const ticket = data.ticket!;
  useEffect(() => {
    if (!open) {
      sounded.current = false;
      hide(false);
      return;
    }
    const notify = () => {
      if (!sounded.current && document.visibilityState === "visible") {
        sounded.current = true;
        chime();
      }
    };
    notify();
    document.addEventListener("visibilitychange", notify);
    return () => document.removeEventListener("visibilitychange", notify);
  }, [open]);
  if (!open) return null;
  if (hidden)
    return onTrip ? null : (
      <button className="toast" onClick={() => hide(false)}>
        Micro {bus.code} · Confirmar subida
      </button>
    );
  const name = (id: number) => data.stops.find((s) => s.id === id)?.name;
  return (
    <Modal
      title={late ? "¿Ya subiste?" : "¡Tu micro llegó!"}
      close={() => hide(true)}
    >
      <div className="arrival stack">
        <div className="arrivalCard">
          <BusFront size={32} />
          <div>
            <strong>Micro {bus.code}</strong>
            <small>
              Línea {data.lines.find((l) => l.id === bus.line)?.num} ·{" "}
              {ticket.direction === "ida" ? "Ida" : "Vuelta"}
            </small>
          </div>
        </div>
        <div role="alert">
          <h3>
            <MapPin size={19} /> {name(ticket.origin)}
          </h3>
          <p>
            {late
              ? "El micro pudo haber salido. Confirmá solo si ya estás a bordo."
              : "Tu micro está en la parada. Confirmá al subir."}
          </p>
        </div>
        <small>Destino · {name(ticket.destination)}</small>
        <div className="arrivalTime">
          {bus.live.waiting ? "En espera de salida" : "Tiempo para confirmar"}{" "}
          <b>{bus.live.waiting ? "" : left + " s"}</b>
        </div>
        {error && (
          <div role="alert" className="warning">
            {error}
          </div>
        )}
        <button className="primary" disabled={busy} onClick={board}>
          {busy ? "Confirmando…" : late ? "Confirmar que subí" : "Subir al bus"}
          <ArrowRight size={19} />
        </button>
        <button className="lightBtn" disabled={busy} onClick={() => hide(true)}>
          Cerrar aviso
        </button>
      </div>
    </Modal>
  );
}

export function Destination({ data }: { data: Data }) {
  const t = data.trips[0];
  const id =
    !data.ticket && t?.autoEnded && t.ended && data.clock - t.ended < 3600000
      ? t.id
      : null;
  const [visible, show] = useState<number | null>(null);
  const announced = useRef<number | null>(null);
  const key = "microsc-destino-" + data.me.id;
  useEffect(() => {
    if (!id || announced.current === id) return;
    announced.current = id;
    try {
      if (localStorage.getItem(key) === String(id)) return;
      localStorage.setItem(key, String(id));
    } catch {}
    show(id);
    chime();
  }, [id, key]);
  if (!id || visible !== id) return null;
  return (
    <Modal title="¡Llegaste a tu destino!" close={() => show(null)}>
      <div className="arrival stack">
        <div className="arrivalCard">
          <MapPin size={32} />
          <div>
            <strong>
              {data.stops.find((s) => s.id === t.destination)?.name}
            </strong>
            <small>Micro {data.buses.find((b) => b.id === t.bus)?.code}</small>
          </div>
        </div>
        <p role="status">Tu viaje terminó y tu asiento ya quedó libre.</p>
        <button className="primary" onClick={() => show(null)}>
          Entendido
        </button>
      </div>
    </Modal>
  );
}
