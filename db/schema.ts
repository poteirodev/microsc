import {
  sqliteTable as table,
  integer,
  text,
  real,
  primaryKey,
  unique,
  check,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

const id = (key: string) => integer(key).primaryKey();
const requerido = (key: string) => text(key).notNull();
const fecha = () => requerido("actualizado").default(sql`CURRENT_TIMESTAMP`);

export const usuario = table("USUARIO", {
  id: id("id_usuario"),
  nombre: requerido("nombre"),
  correo: requerido("correo").unique(),
  clave: text("clave_hash"), // La demo privada usa la identidad del anfitrión.
});
const rol = () => id("id_usuario").references(() => usuario.id);
export const pasajero = table("PASAJERO", { id: rol() });
export const estudiante = table("ESTUDIANTE", {
  id: id("id_usuario").references(() => pasajero.id),
  acreditacion: requerido("acreditacion"),
});
export const administrador = table("ADMINISTRADOR", { id: rol() });
export const conductor = table("CONDUCTOR", {
  id: rol(),
  licencia: requerido("licencia").unique(),
});
export const linea = table("LINEA", {
  id: id("id_linea"),
  numero: requerido("numero").unique(),
  nombre: requerido("nombre"),
  actualizado: fecha(),
});
const vinculada = () =>
  integer("id_linea")
    .notNull()
    .references(() => linea.id);
export const micro = table(
  "MICRO",
  {
    id: id("id_micro"),
    linea: vinculada(),
    conductor: integer("id_conductor")
      .unique()
      .references(() => conductor.id),
    placa: requerido("placa").unique(),
    codigo: requerido("codigo").unique(),
    estado: requerido("estado_servicio"),
    actualizado: fecha(),
  },
  (t) => [
    check(
      "estado_valido",
      sql`${t.estado} in ('En servicio','Fuera de servicio')`,
    ),
  ],
);
export const horario = table(
  "HORARIO",
  {
    id: id("id_horario"),
    linea: vinculada(),
    inicio: requerido("hora_inicio"),
    fin: requerido("hora_fin"),
    dias: requerido("dias_servicio"),
    actualizado: fecha(),
  },
  (t) => [
    unique().on(t.linea, t.dias),
    check("franja", sql`${t.inicio} < ${t.fin}`),
  ],
);
export const tarifa = table(
  "TARIFA",
  {
    id: id("id_tarifa"),
    linea: vinculada(),
    tipo: requerido("tipo"),
    monto: real("monto").notNull(),
    fuente: requerido("fuente"),
    vigencia: requerido("vigencia"),
  },
  (t) => [
    unique().on(t.linea, t.tipo),
    check(
      "tipo_valido",
      sql`${t.tipo} in ('General','Estudiantil','Nocturna')`,
    ),
    check("tarifa_positiva", sql`${t.monto} >= 0`),
  ],
);
export const recorrido = table(
  "RECORRIDO",
  {
    id: id("id_recorrido"),
    linea: vinculada(),
    origen: requerido("origen"),
    destino: requerido("destino"),
    sentido: requerido("sentido"),
    actualizado: fecha(),
  },
  (t) => [
    unique().on(t.linea, t.sentido),
    check("sentido_valido", sql`${t.sentido} in ('Ida','Vuelta')`),
  ],
);
export const parada = table(
  "PARADA",
  {
    id: id("id_parada"),
    nombre: requerido("nombre"),
    ubicacion: requerido("ubicacion"),
    x: integer("x").notNull(),
    y: integer("y").notNull(),
  },
  (t) => [unique().on(t.nombre, t.ubicacion)],
);
export const detalle = table(
  "DETALLE_RECORRIDO",
  {
    recorrido: integer("id_recorrido")
      .notNull()
      .references(() => recorrido.id),
    orden: integer("orden").notNull(),
    parada: integer("id_parada")
      .notNull()
      .references(() => parada.id),
  },
  (t) => [
    primaryKey({ columns: [t.recorrido, t.orden] }),
    check("orden_positivo", sql`${t.orden}>0`),
  ],
);
export const reporte = table(
  "REPORTE",
  {
    id: id("id_reporte"),
    pasajero: integer("id_pasajero")
      .notNull()
      .references(() => pasajero.id),
    admin: integer("id_admin").references(() => administrador.id),
    linea: integer("id_linea").references(() => linea.id),
    fecha: requerido("fecha"),
    descripcion: requerido("descripcion"),
    revision: requerido("estado_revision").default("Pendiente"),
  },
  (t) => [
    check(
      "revision_valida",
      sql`${t.revision} in ('Pendiente','En revisión','Revisado')`,
    ),
    check(
      "asignacion",
      sql`(${t.revision}='Pendiente') = (${t.admin} IS NULL)`,
    ),
  ],
);
export const denuncia = table(
  "DENUNCIA_COBRO",
  {
    id: id("id_reporte").references(() => reporte.id),
    cobrado: real("monto_cobrado").notNull(),
    oficial: real("monto_oficial").notNull(),
  },
  (t) => [
    check("montos_validos", sql`${t.cobrado} >= 0 and ${t.oficial} >= 0`),
  ],
);
export const incidente = table("INCIDENTE", {
  id: id("id_reporte").references(() => reporte.id),
  tipo: requerido("tipo_incidente"),
  ubicacion: requerido("ubicacion"),
});

// Un viaje puede tener varios tramos. El importe inicial se conserva.
const punto = (key: string) =>
  integer(key)
    .notNull()
    .references(() => parada.id);
const unidad = (key: string) =>
  integer(key)
    .notNull()
    .references(() => micro.id);
export const viaje = table(
  "VIAJE",
  {
    id: id("id_viaje"),
    pasajero: integer("id_pasajero")
      .notNull()
      .references(() => pasajero.id),
    dispositivo: requerido("dispositivo"),
    abierto: text("sesion_activa").unique(),
    inicio: integer("inicio").notNull(),
    fin: integer("fin"),
    original: unidad("micro_inicial"),
    origen: punto("origen"),
    destino: punto("destino"),
    micro: unidad("micro_actual"),
    subida: punto("subida"),
    bajada: punto("bajada"),
    sentido: requerido("sentido"),
    tipo: requerido("tipo"),
    importe: real("importe").notNull(),
    version: integer("version").notNull().default(1),
  },
  (t) => [
    check("importe_valido", sql`${t.importe} >= 0`),
    check(
      "sesion_valida",
      sql`(${t.fin} is null and ${t.abierto} is not null and ${t.abierto} = ${t.dispositivo}) or (${t.fin} is not null and ${t.abierto} is null)`,
    ),
    check("sentido_viaje", sql`${t.sentido} in ('ida','vuelta')`),
  ],
);
export const transbordo = table(
  "TRANSBORDO",
  {
    id: id("id_transbordo"),
    viaje: integer("id_viaje")
      .notNull()
      .references(() => viaje.id),
    pendiente: integer("viaje_pendiente")
      .unique()
      .references(() => viaje.id),
    motivo: requerido("motivo"),
    parada: punto("id_parada"),
    origen: unidad("micro_origen"),
    autor: integer("autorizado_por")
      .notNull()
      .references(() => conductor.id),
    reporte: integer("id_reporte").references(() => incidente.id),
    codigo: requerido("codigo").unique(),
    emitido: integer("emitido").notNull(),
    vence: integer("vence").notNull(),
    destino: integer("micro_receptor").references(() => micro.id),
    receptor: integer("validado_por").references(() => conductor.id),
    validado: integer("validado"),
    cancelado: integer("cancelado"),
  },
  (t) => [
    check("motivo_valido", sql`${t.motivo} in ('Accidente','Fin de ruta')`),
    check("orden_fechas", sql`${t.vence} > ${t.emitido}`),
    check(
      "pendiente_coherente",
      sql`(${t.pendiente} is not null and ${t.pendiente}=${t.viaje} and ${t.validado} is null and ${t.cancelado} is null) or (${t.pendiente} is null and ((${t.validado} is null) != (${t.cancelado} is null)))`,
    ),
    check(
      "receptor_coherente",
      sql`(${t.validado} is null and ${t.destino} is null and ${t.receptor} is null) or (${t.validado} is not null and ${t.destino} is not null and ${t.destino} != ${t.origen} and ${t.receptor} is not null)`,
    ),
  ],
);

export const trazado = table("TRAZADO", {
  linea: id("id_linea").references(() => linea.id, { onDelete: "cascade" }),
  geometria: requerido("geometria"),
});
