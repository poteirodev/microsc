"use client";
import React, { useState } from "react";
import {
  Eye,
  EyeOff,
  ArrowRight,
  MapPin,
  LoaderCircle,
  KeyRound,
} from "lucide-react";
import { Modal } from "./ui";

export async function auth(data: Record<string, string>) {
  const response = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-MicroSC": "1" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "No se pudo completar la operación.");
}
function Password({
  name = "password",
  label = "Contraseña",
  fresh = false,
}: {
  name?: string;
  label?: string;
  fresh?: boolean;
}) {
  const [show, visible] = useState(false);
  return (
    <label>
      {label}
      <span className="passField">
        <input
          name={name}
          type={show ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          required
          minLength={fresh ? 12 : 1}
          maxLength={128}
          placeholder={fresh ? "Mínimo 12 caracteres" : "Tu contraseña"}
        />
        <button
          type="button"
          aria-label={(show ? "Ocultar " : "Mostrar ") + label.toLowerCase()}
          aria-pressed={show}
          onClick={() => visible(!show)}
        >
          {show ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </span>
    </label>
  );
}
function UserForm({
  mode,
  done,
}: {
  mode: "login" | "register" | "password";
  done: () => void;
}) {
  const signup = mode === "register",
    reset = mode === "password";
  const [busy, setBusy] = useState(false),
    [error, message] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const get = (key: string) => String(form.get(key) ?? "");
    if (
      (reset || signup) &&
      get("repeat") !== get(reset ? "newPassword" : "password")
    ) {
      message("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    message("");
    try {
      await auth({
        action: mode,
        email: get("email"),
        name: get("name"),
        password: get("password"),
        newPassword: get("newPassword"),
      });
      done();
    } catch (err) {
      message(
        err instanceof Error
          ? err.message
          : "No se pudo conectar. Volvé a intentar.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="stack accountForm">
      {signup && (
        <label>
          Nombre y apellido
          <input
            name="name"
            autoComplete="name"
            minLength={2}
            maxLength={80}
            placeholder="Tu nombre completo"
            required
          />
        </label>
      )}
      {!reset && (
        <label>
          Correo electrónico
          <input
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            maxLength={150}
            placeholder="nombre@correo.com"
            required
          />
        </label>
      )}
      <Password
        fresh={signup}
        label={reset ? "Contraseña actual" : "Contraseña"}
      />
      {reset && <Password label="Nueva contraseña" name="newPassword" fresh />}
      {(signup || reset) && (
        <Password label="Confirmar contraseña" name="repeat" fresh />
      )}
      {reset && <small>Se cerrará tu sesión en los demás dispositivos.</small>}
      {error && (
        <div className="warning" role="alert">
          {error}
        </div>
      )}
      <button type="submit" disabled={busy} className="primary">
        {busy ? (
          <LoaderCircle className="spinner" size={18} />
        ) : reset ? (
          <KeyRound size={18} />
        ) : null}
        {reset
          ? "Guardar contraseña"
          : signup
            ? "Crear cuenta"
            : "Iniciar sesión"}
        {!busy && !reset && <ArrowRight size={18} />}
      </button>
    </form>
  );
}
export function PasswordPanel({
  close,
  done,
}: {
  close: () => void;
  done: () => void;
}) {
  return (
    <Modal title="Cambiar contraseña" close={close}>
      <UserForm mode="password" done={done} />
    </Modal>
  );
}
export default function Access({
  done,
  reason,
}: {
  done: () => void;
  reason: string;
}) {
  const [signup, register] = useState(false);
  return (
    <main className="access">
      <aside className="accessCity">
        <div className="brand">
          <img src="/favicon.svg" width="46" height="46" alt="" />
          <span>
            Micro <em>SC</em>
          </span>
        </div>
        <div className="cityLine">
          <MapPin size={17} />
          Santa Cruz de la Sierra
        </div>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </aside>
      <section className="accessContent">
        <div className="accessForm">
          <h1>{signup ? "Creá tu cuenta" : "Iniciá sesión"}</h1>
          <p>
            {signup
              ? "Te registrás como usuario. La administración asigna los permisos de conductor o administrador."
              : "Ingresá a Micro SC con tu correo y contraseña."}
          </p>
          {reason && !signup && (
            <div role="status" className="warning">
              {reason}
            </div>
          )}
          <UserForm
            key={String(signup)}
            mode={signup ? "register" : "login"}
            done={done}
          />
          <div className="accessSwitch">
            {signup ? "¿Ya tenés cuenta?" : "¿Primera vez en Micro SC?"}{" "}
            <button type="button" onClick={() => register(!signup)}>
              {signup ? "Iniciá sesión" : "Registrate"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
