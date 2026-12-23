import {
  createHash,
  randomBytes,
  randomInt,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const ttl = 12 * 3600;
const digest = (s) => createHash("sha256").update(s).digest();
const cookieName = "microsc_session";
export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function ensure(
  value,
  message = "Revisá los datos ingresados.",
  status = 400,
) {
  if (!value) throw new Problem(status, message);
}

function emailOf(raw) {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  ensure(
    email.length <= 150 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),
    "Escribí un correo válido.",
  );
  return email;
}
function nameOf(raw) {
  const name = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
  ensure(
    name.length >= 2 && name.length <= 80,
    "Usá entre 2 y 80 caracteres para el nombre.",
  );
  return name;
}
function secret(raw) {
  ensure(
    typeof raw === "string" &&
      raw.length >= 12 &&
      raw.length <= 128 &&
      raw.trim().length >= 10,
    "Usá una contraseña de 12 a 128 caracteres.",
  );
  return raw;
}
// scrypt de Node. Una sal aleatoria por contraseña, 32 MiB por operación.
async function compute(value, salt) {
  return derive(value, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
}
async function encode(raw) {
  const salt = randomBytes(16);
  const key = await compute(secret(raw), salt);
  return ["s1", salt.toString("hex"), key.toString("hex")].join("$");
}
async function verify(raw, stored) {
  const [v, salt, hash] = (stored ?? "").split("$");
  const actual = await compute(
    raw,
    Buffer.from(salt || "00".repeat(16), "hex"),
  );
  const expected = Buffer.from(hash || "00".repeat(64), "hex");
  return (
    timingSafeEqual(
      actual,
      expected.length === 64 ? expected : Buffer.alloc(64),
    ) &&
    v === "s1" &&
    expected.length === 64
  );
}
function newAccount(name, email, hash, admin = false) {
  const id = admin ? 9000000001 : randomInt(10000000000, 1000000000000);
  const ops = [
    [
      "INSERT INTO USUARIO(id_usuario,nombre,correo,clave_hash) VALUES(?,?,?,?)",
      id,
      name,
      email,
      hash,
    ],
    ["INSERT INTO PASAJERO(id_usuario) VALUES(?)", id],
    [
      "INSERT INTO CUENTA(id_usuario,rol) VALUES(?,?)",
      id,
      admin ? "admin" : "usuario",
    ],
  ];
  if (admin) ops.push(["INSERT INTO ADMINISTRADOR(id_usuario) VALUES(?)", id]);
  return { id, ops };
}
export async function bootstrap(db, env = process.env) {
  // El arranque solo puede crear la primera cuenta. Nunca eleva una cuenta existente.
  const [found] = await db.query([["SELECT 1 FROM CUENTA LIMIT 1"]]);
  if (found.length) return false;
  const email = emailOf(env.MICROSC_ADMIN_EMAIL);
  const hash = await encode(env.MICROSC_ADMIN_PASSWORD);
  const { id, ops } = newAccount(
    nameOf(env.MICROSC_ADMIN_NAME || "Administración"),
    email,
    hash,
    true,
  );
  // El identificador fijo de la primera alta evita altas dobles al desplegar en paralelo.
  try {
    await db.query(ops);
  } catch (e) {
    if (e.code !== "ER_DUP_ENTRY") throw e;
    const [created] = await db.query([
      ["SELECT 1 FROM CUENTA WHERE id_usuario=?", id],
    ]);
    if (!created.length)
      throw new Error(
        "Ya existe una ficha con ese correo. Usá otro correo para el primer administrador.",
      );
  }
  return true;
}

function fingerprint(req) {
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)microsc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? digest(token) : null;
}
function cookie(token) {
  const secure =
    process.env.RENDER === "true" ||
    process.env.MICROSC_SECURE_COOKIE === "true";
  return (
    cookieName +
    "=" +
    token +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    (token ? ttl : 0) +
    (secure ? "; Secure" : "")
  );
}

export async function identity(run, request, lock = false) {
  const token = fingerprint(request);
  ensure(token, "Ingresá para continuar.", 401);
  const [[person]] = await run([
    [
      `SELECT c.id_usuario id,c.rol role,c.id_conductor driverId,u.nombre name,u.correo email
 FROM SESION s JOIN CUENTA c USING(id_usuario) JOIN USUARIO u USING(id_usuario)
 WHERE s.huella=? AND s.vence>? AND c.activo=1` + (lock ? " FOR UPDATE" : ""),
      token,
      Date.now(),
    ],
  ]);
  ensure(person, "Tu sesión terminó. Volvé a ingresar.", 401);
  return person;
}

// Ventana de intentos por proceso. Los valores no contienen contraseñas.
const attempts = new Map();
let jobs = 0;
function throttle(req, email) {
  const client =
    process.env.RENDER === "true"
      ? req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "red"
      : "local";
  const now = Date.now();
  for (const [key, item] of attempts)
    if (item.until <= now) attempts.delete(key);
  for (const [key, limit] of [
    ["red/" + client, 60],
    ["cuenta/" + email, 12],
  ]) {
    const item = attempts.get(key) || { count: 0, until: now + 600000 };
    ensure(
      ++item.count <= limit && attempts.size < 6000,
      "Demasiados intentos. Esperá unos minutos.",
      429,
    );
    attempts.set(key, item);
  }
  ensure(
    jobs < 3,
    "Hay varios ingresos en curso. Reintentá en unos segundos.",
    429,
  );
}

export async function authenticate(db, request, p) {
  const previous = fingerprint(request);
  if (p.action === "logout") {
    if (previous)
      await db.query([["DELETE FROM SESION WHERE huella=?", previous]]);
    return cookie("");
  }
  ensure(["login", "register", "password"].includes(p.action));
  const changing = p.action === "password";
  const me = changing ? await identity(db.query, request) : null;
  const email = me?.email || emailOf(p.email);
  ensure(
    typeof p.password === "string" && p.password.length <= 128 && p.password,
    "Ingresá tu contraseña.",
  );
  throttle(request, email);
  jobs++;
  try {
    const now = Date.now(),
      token = randomBytes(32).toString("hex");
    const steps = [["DELETE FROM SESION WHERE vence<=?", now]];
    if (previous) steps.push(["DELETE FROM SESION WHERE huella=?", previous]);
    let id, oldHash;
    if (p.action === "register") {
      ensure(
        !("role" in p || "rol" in p || "driverId" in p),
        "El rol lo asigna la administración.",
        403,
      );
      const [admins] = await db.query([
        ["SELECT 1 FROM CUENTA WHERE rol='admin' AND activo=1 LIMIT 1"],
      ]);
      ensure(
        admins.length,
        "Falta configurar el primer administrador en el servidor.",
        503,
      );
      const user = newAccount(nameOf(p.name), email, await encode(p.password));
      steps.push(...user.ops);
      id = user.id;
    } else {
      const [[row]] = await db.query([
        [
          "SELECT u.id_usuario id,u.clave_hash hash,c.activo active FROM USUARIO u JOIN CUENTA c USING(id_usuario) WHERE u.correo=?",
          email,
        ],
      ]);
      const good = await verify(p.password, row?.hash);
      ensure(
        good && row?.active && (!changing || row.id === me.id),
        "Correo o contraseña incorrectos, o cuenta suspendida.",
        401,
      );
      id = row.id;
      oldHash = row.hash;
      if (changing) {
        ensure(p.newPassword !== p.password, "Elegí una contraseña diferente.");
        steps.push(
          [
            "UPDATE USUARIO SET clave_hash=? WHERE id_usuario=?",
            await encode(p.newPassword),
            id,
          ],
          ["DELETE FROM SESION WHERE id_usuario=?", id],
        );
      }
    }
    steps.push([
      "INSERT INTO SESION(huella,id_usuario,vence) VALUES(?,?,?)",
      digest(token),
      id,
      now + ttl * 1000,
    ]);
    await db.transaction(async (run) => {
      if (oldHash) {
        if (changing)
          ensure(
            (await identity(run, request, true)).id === id,
            "Volvé a ingresar.",
            401,
          );
        const [[fresh]] = await run([
          [
            "SELECT clave_hash hash FROM USUARIO JOIN CUENTA USING(id_usuario) WHERE id_usuario=? AND activo=1 FOR UPDATE",
            id,
          ],
        ]);
        ensure(fresh?.hash === oldHash, "Volvé a ingresar.", 401);
      }
      await run(steps);
    });
    attempts.delete("cuenta/" + email);
    return cookie(token);
  } finally {
    jobs--;
  }
}
export async function accounts(run) {
  const [rows] = await run([
    [
      `SELECT c.id_usuario id,u.nombre name,u.correo email,c.rol role,c.activo active,c.revision revision,c.id_conductor driverId
 FROM CUENTA c JOIN USUARIO u USING(id_usuario) ORDER BY c.creada DESC,c.id_usuario`,
    ],
  ]);
  return rows;
}

export async function manage(run, actor, p) {
  ensure(
    actor.role === "admin",
    "Solo administración puede gestionar cuentas.",
    403,
  );
  ensure(
    Number.isSafeInteger(p.id) && p.id !== actor.id,
    "No podés cambiar tu propio rol ni suspender tu cuenta.",
  );
  ensure(
    ["usuario", "conductor", "admin"].includes(p.role) &&
      typeof p.active === "boolean",
  );
  const [[target]] = await run([
    [
      "SELECT rol role,revision,id_conductor driverId,activo active FROM CUENTA WHERE id_usuario=? FOR UPDATE",
      p.id,
    ],
  ]);
  ensure(
    target && target.revision === p.revision,
    "La cuenta cambió. Actualizá y volvé a intentar.",
    409,
  );
  const queries = [];
  let driver = null;
  if (p.role === "conductor") {
    if (p.driverId === "new") {
      ensure(
        typeof p.license === "string" &&
          /^[a-z0-9-]{3,30}$/i.test(p.license.trim()),
        "Ingresá una licencia de 3 a 30 letras, números o guiones.",
      );
      driver = p.id;
      queries.push([
        "INSERT INTO CONDUCTOR(id_usuario,licencia) VALUES(?,?)",
        driver,
        p.license.trim().toUpperCase(),
      ]);
    } else {
      ensure(Number.isSafeInteger(p.driverId), "Elegí una ficha de conductor.");
      const [[record]] = await run([
        [
          "SELECT id_usuario id FROM CONDUCTOR WHERE id_usuario=? FOR UPDATE",
          p.driverId,
        ],
      ]);
      ensure(record, "No se encontró la ficha de conductor.");
      const [owned] = await run([
        [
          "SELECT 1 FROM CUENTA WHERE id_usuario=? AND id_usuario<>?",
          record.id,
          p.id,
        ],
      ]);
      ensure(!owned.length, "Esta ficha pertenece a otra cuenta.", 409);
      const [links] = await run([
        [
          "SELECT 1 FROM CUENTA WHERE id_conductor=? AND id_usuario<>?",
          record.id,
          p.id,
        ],
      ]);
      ensure(!links.length, "Esa ficha ya está vinculada a otra cuenta.", 409);
      driver = record.id;
    }
  } else if (p.role === "admin") {
    const [existing] = await run([
      ["SELECT 1 FROM ADMINISTRADOR WHERE id_usuario=?", p.id],
    ]);
    if (!existing.length)
      queries.push(["INSERT INTO ADMINISTRADOR(id_usuario) VALUES(?)", p.id]);
  }
  if (target.role === "usuario" && p.role !== "usuario") {
    const [trips] = await run([
      ["SELECT 1 FROM VIAJE WHERE id_pasajero=? AND fin IS NULL LIMIT 1", p.id],
    ]);
    ensure(
      !trips.length,
      "El usuario debe finalizar su viaje antes de cambiar de rol.",
      409,
    );
  }
  if (
    target.role === "admin" &&
    target.active &&
    (!p.active || p.role !== "admin")
  ) {
    const [others] = await run([
      [
        "SELECT id_usuario FROM CUENTA WHERE rol='admin' AND activo=1 AND id_usuario<>? FOR UPDATE",
        p.id,
      ],
    ]);
    ensure(
      others.length,
      "Tiene que quedar al menos un administrador activo.",
      409,
    );
  }
  queries.push(
    [
      "UPDATE CUENTA SET rol=?,activo=?,id_conductor=?,revision=revision+1 WHERE id_usuario=?",
      p.role,
      +p.active,
      driver,
      p.id,
    ],
    ["DELETE FROM SESION WHERE id_usuario=?", p.id],
  );
  await run(queries);
}
