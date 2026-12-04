import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  ref,
  get,
  set,
  update,
  remove,
  serverTimestamp,
  increment,
  setPriority,
  setWithPriority,
  onDisconnect,
  goOffline,
  onChildAdded,
  onChildChanged,
  onValue,
} from "firebase/database";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createEnv } from "./setup";

type Db = ReturnType<ReturnType<RulesTestEnvironment["authenticatedContext"]>["database"]>;
type Ruta = "reactions" | "status" | "claps";
type Resultado = "pasa" | "falla";

/** Un entorno de reglas con sus conexiones: las reglas reales y la variante de X1/X2 usan las mismas ayudas. */
interface Banco {
  /** Una conexión por uid (`null` = sin autenticar), reutilizada: abrir otra por escritura comería parte de la separación. */
  db(uid: string | null): Db;
  /** Siembra `members/<uid> = true` con las reglas desactivadas. Cada uid se usa en una sola prueba. */
  miembro(uid: string, sid?: string): Promise<string>;
  sembrar(path: string, value: unknown): Promise<void>;
  /** Lee con las reglas desactivadas, con prioridades (`exportVal`). */
  leer(path: string): Promise<unknown>;
  /**
   * Con las reglas desactivadas, lleva el `at` del nodo 10 s atrás: la separación ya no es el motivo de ningún
   * rechazo, sin dormir. Las únicas esperas reales quedan en las pruebas que miden la separación.
   */
  envejecer(path: string): Promise<void>;
}

function crearBanco(entorno: () => RulesTestEnvironment): Banco {
  const conexiones = new Map<string | null, Db>();
  const usados = new Set<string>();
  const sembrar = async (path: string, value: unknown) => {
    await entorno().withSecurityRulesDisabled(async (ctx) => {
      await set(ref(ctx.database(), path), value);
    });
  };
  return {
    db(uid) {
      let db = conexiones.get(uid);
      if (!db) {
        const e = entorno();
        db = (uid === null ? e.unauthenticatedContext() : e.authenticatedContext(uid)).database();
        conexiones.set(uid, db);
      }
      return db;
    },
    async miembro(uid, sid = "s1") {
      if (usados.has(uid)) throw new Error(`uid de prueba repetido: ${uid}`);
      usados.add(uid);
      await sembrar(`liveSessions/${sid}/members/${uid}`, true);
      return uid;
    },
    sembrar,
    async leer(path) {
      let valor: unknown = null;
      await entorno().withSecurityRulesDisabled(async (ctx) => {
        valor = (await get(ref(ctx.database(), path))).exportVal();
      });
      return valor;
    },
    async envejecer(path) {
      await sembrar(`${path}/at`, Date.now() - 10_000);
    },
  };
}

/**
 * Las reglas del Anexo C sin las cláusulas `getPriority() === null` y sin las `isNumber()` / `isString()`
 * de los tres `.write` por persona. Solo sirve para saber si esas cláusulas hacían falta (X1 y X2).
 */
function reglasVariante(): { rules: string; quitadas: number } {
  const json = JSON.parse(readFileSync("database.rules.json", "utf8")) as {
    rules: { liveSessions: { $sid: Record<Ruta, { $uid: { ".write": string } }> } };
  };
  let quitadas = 0;
  for (const ruta of ["reactions", "status", "claps"] as const) {
    const nodo = json.rules.liveSessions.$sid[ruta].$uid;
    nodo[".write"] = nodo[".write"].replace(
      / && newData(?:\.child\('\w+'\))?\.(?:getPriority\(\) === null|isNumber\(\)|isString\(\))/g,
      () => {
        quitadas += 1;
        return "";
      },
    );
  }
  return { rules: JSON.stringify(json), quitadas };
}

let env: RulesTestEnvironment;
let envVariante: RulesTestEnvironment;
const variante = reglasVariante();
const real = crearBanco(() => env);
const sinClausulas = crearBanco(() => envVariante);

beforeAll(async () => {
  env = await createEnv();
  // Las pruebas de límites parten de «sin nodo»: se vacía por si el emulador ya traía datos de otra corrida.
  // (Las de integración usan otro espacio, `demo-geek-slides-default-rtdb`.)
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    await set(ref(db, "liveSessions/s1/hostId"), "host");
    await set(ref(db, "liveSessions/s1/members/alice"), true);
    await set(ref(db, "liveSessions/s2/hostId"), "host2");
    // s3 y s4: salas vacías para «orden de eventos» (el número de hijos tiene que ser exacto)
    await set(ref(db, "liveSessions/s3/hostId"), "host");
    await set(ref(db, "liveSessions/s4/hostId"), "host");
  });
  // Segundo proyecto: el emulador avisa de «varios proyectos» por `singleProjectMode`; es esperado.
  envVariante = await initializeTestEnvironment({
    projectId: "demo-geek-slides-variante",
    database: { rules: variante.rules },
  });
  await envVariante.clearDatabase();
  await sinClausulas.sembrar("liveSessions/s1/hostId", "host");
});

afterAll(async () => {
  await env.cleanup();
  await envVariante.cleanup();
});

const dbOf = (uid: string) => real.db(uid);

describe("presencia", () => {
  test("host lee presence", async () => {
    await assertSucceeds(get(ref(dbOf("host"), "liveSessions/s1/presence")));
  });
  test("alice no lee presence", async () => {
    await assertFails(get(ref(dbOf("alice"), "liveSessions/s1/presence")));
  });
  test("alice escribe su presencia con timestamp de servidor", async () => {
    await assertSucceeds(
      set(ref(dbOf("alice"), "liveSessions/s1/presence/alice/c1"), { connectedAt: serverTimestamp() }),
    );
  });
  test("escrituras inválidas", async () => {
    const a = dbOf("alice");
    await assertFails(set(ref(a, "liveSessions/s1/presence/bob/c1"), { connectedAt: 1 }));
    await assertFails(set(ref(dbOf("eve"), "liveSessions/s1/presence/eve/c1"), { connectedAt: 1 }));
    await assertFails(set(ref(a, "liveSessions/s1/presence/alice/c1"), { connectedAt: "x" }));
    await assertFails(set(ref(a, "liveSessions/s1/presence/alice/c1"), { connectedAt: 1, extra: 1 }));
  });
  test("alice no escribe members ni hostId", async () => {
    const a = dbOf("alice");
    await assertFails(set(ref(a, "liveSessions/s1/members/alice"), true));
    await assertFails(set(ref(a, "liveSessions/s1/hostId"), "alice"));
  });
  test("nadie lee members del padre", async () => {
    await assertFails(get(ref(dbOf("host"), "liveSessions/s1/members")));
    await assertFails(get(ref(dbOf("alice"), "liveSessions/s1/members")));
  });
  test("cada uno puede leer su propio nodo de members", async () => {
    await assertSucceeds(get(ref(dbOf("alice"), "liveSessions/s1/members/alice")));
    await assertFails(get(ref(dbOf("alice"), "liveSessions/s1/members/bob")));
  });
});

// ---------------------------------------------------------------------------------------------
// Entrega 4: reactions/{uid}, status/{uid} y claps/{uid} (spec 10.9, 15.3 y Anexo C)
// ---------------------------------------------------------------------------------------------

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const own = (uid: string, route: "reactions" | "status" | "claps", sid = "s1") => ref(dbOf(uid), `liveSessions/${sid}/${route}/${uid}`);
const reaction = (e: unknown = 0) => ({ e, at: serverTimestamp() });
const status = (s: unknown = "perdido", h: unknown = 0, v: unknown = 0) => ({ s, h, v, at: serverTimestamp() });
const clap = (c: unknown = 1, n: unknown = 1) => ({ c, n, at: serverTimestamp() });

const { miembro, sembrar, leer, envejecer } = real;
const ruta = (route: Ruta, uid: string, sid = "s1") => `liveSessions/${sid}/${route}/${uid}`;
const padre = (uid: string | null, route: Ruta, sid = "s1") => ref(real.db(uid), `liveSessions/${sid}/${route}`);

/** Una escritura completa y válida de cada ruta. */
const valido: Record<Ruta, () => Record<string, unknown>> = {
  reactions: () => reaction(),
  status: () => status(),
  claps: () => clap(),
};
/** Una hoja de valor de cada ruta y otro valor válido para ella. */
const HOJA: Record<Ruta, { llave: string; otro: unknown }> = {
  reactions: { llave: "e", otro: 1 },
  status: { llave: "s", otro: "listo" },
  claps: { llave: "c", otro: 2 },
};

/** «pasa» o «falla» (permiso denegado). Cualquier otro error rechaza: no es una respuesta de las reglas. */
const resultado = (p: Promise<unknown>): Promise<Resultado> =>
  p.then(
    () => "pasa" as const,
    (err: unknown) => assertFails(Promise.reject(err)).then(() => "falla" as const),
  );

/** Lo que 15.3 pide igual para las tres rutas («Estado rápido: lo mismo»). */
function comunes(route: Ruta) {
  const u = (nombre: string) => `${route}-${nombre}`;
  const { llave, otro } = HOJA[route];

  test("sellos del cliente fallan", async () => {
    const uid = await miembro(u("sello"));
    // `Date.now() - 1` y no `Date.now()`: en la misma máquina el sello del cliente podría coincidir con `now`
    for (const at of [Date.now() - 1, 0, Date.now() + 60_000, "x"]) {
      await assertFails(set(own(uid, route), { ...valido[route](), at }));
    }
    const { at: _sinSello, ...sinAt } = valido[route]();
    await assertFails(set(own(uid, route), sinAt));
    expect(await leer(ruta(route, uid))).toBeNull();
    await assertSucceeds(set(own(uid, route), valido[route]()));
  });

  test("borrar el nodo propio falla y no reinicia el límite", async () => {
    const uid = await miembro(u("borrar"));
    await assertSucceeds(set(own(uid, route), valido[route]()));
    // sin lecturas en medio: todo lo que sigue ocurre dentro de la separación
    await assertFails(remove(own(uid, route)));
    await assertFails(set(own(uid, route), null));
    await assertFails(update(padre(uid, route), { [uid]: null }));
    await assertFails(set(own(uid, route), { ...valido[route](), [llave]: otro }));
    const { at: _sello, ...valores } = valido[route]();
    expect(await leer(ruta(route, uid))).toMatchObject(valores);
  });

  test("escribir solo una hoja o una actualización parcial falla", async () => {
    const uid = await miembro(u("parcial"));
    const hoja = ref(dbOf(uid), `${ruta(route, uid)}/${llave}`);
    await assertFails(set(hoja, otro)); // sin nodo: quedaría incompleto
    await assertSucceeds(set(own(uid, route), valido[route]()));
    await envejecer(ruta(route, uid)); // desde aquí la separación ya no es el motivo del rechazo
    const antes = await leer(ruta(route, uid));
    await assertFails(set(hoja, otro));
    await assertFails(update(own(uid, route), { [llave]: otro }));
    expect(await leer(ruta(route, uid))).toEqual(antes);
    // la misma actualización con el sello del servidor equivale a reescribir el nodo
    await assertSucceeds(update(own(uid, route), { [llave]: otro, at: serverTimestamp() }));
  });

  test("escribir solo at no crea un nodo incompleto", async () => {
    const uid = await miembro(u("solo-at"));
    await assertFails(set(ref(dbOf(uid), `${ruta(route, uid)}/at`), serverTimestamp()));
    await assertFails(update(own(uid, route), { at: serverTimestamp() }));
    expect(await leer(ruta(route, uid))).toBeNull();
    // con el nodo completo y pasada la separación, renovar solo `at` es reenviar el mismo valor: pasa y sigue completo
    await assertSucceeds(set(own(uid, route), valido[route]()));
    await envejecer(ruta(route, uid));
    const antes = (await leer(ruta(route, uid))) as Record<string, unknown>;
    await assertSucceeds(update(own(uid, route), { at: serverTimestamp() }));
    const despues = (await leer(ruta(route, uid))) as Record<string, unknown>;
    expect(Object.keys(despues).sort()).toEqual(Object.keys(antes).sort());
    expect({ ...despues, at: 0 }).toEqual({ ...antes, at: 0 });
    expect(despues.at as number).toBeGreaterThan(antes.at as number);
  });

  test("una multirruta desde la raíz pasa una vez y falla repetida", async () => {
    const uid = await miembro(u("multirruta"));
    const hojas = () =>
      Object.fromEntries(Object.entries(valido[route]()).map(([k, v]) => [`${ruta(route, uid)}/${k}`, v]));
    await assertSucceeds(update(ref(dbOf(uid)), hojas()));
    await assertFails(update(ref(dbOf(uid)), hojas()));
    await assertFails(update(ref(dbOf(uid)), { [ruta(route, uid)]: valido[route]() }));
  });

  test("una llave de más falla", async () => {
    const uid = await miembro(u("llave"));
    await assertFails(set(own(uid, route), { ...valido[route](), x: 1 }));
    await assertFails(set(own(uid, route), { ...valido[route](), alias: "x" }));
    expect(await leer(ruta(route, uid))).toBeNull();
    await assertSucceeds(set(own(uid, route), valido[route]()));
    await envejecer(ruta(route, uid));
    await assertFails(update(own(uid, route), { x: 1, at: serverTimestamp() }));
  });

  test("nodo ajeno, no miembro, anfitrión, sin sesión y miembro de otra sesión fallan", async () => {
    const a = await miembro(u("acceso-a"));
    const b = await miembro(u("acceso-b"));
    const otra = await miembro(u("acceso-otra"), "s2");
    const intruso = u("acceso-intruso"); // autenticado, sin `members`
    // nodo ajeno
    await assertFails(set(ref(dbOf(a), ruta(route, b)), valido[route]()));
    // no miembro
    await assertFails(set(own(intruso, route), valido[route]()));
    // el anfitrión no es miembro: ni su nodo ni el de la otra sala
    await assertFails(set(own("host", route), valido[route]()));
    await assertFails(set(own("host2", route), valido[route]()));
    // sin sesión iniciada, y en una sala que no existe
    await assertFails(set(ref(real.db(null), ruta(route, a)), valido[route]()));
    await assertFails(set(own(a, route, "no-existe"), valido[route]()));
    // miembro de otra sesión: aquí no, en la suya sí
    await assertFails(set(own(otra, route), valido[route]()));
    await assertSucceeds(set(own(otra, route, "s2"), valido[route]()));
    await assertFails(set(own(a, route, "s2"), valido[route]()));
    expect(await leer(ruta(route, b))).toBeNull();
    await assertSucceeds(set(own(a, route), valido[route]()));
  });

  test("un miembro no puede escribir ni borrar el padre", async () => {
    const uid = await miembro(u("padre"));
    await assertFails(set(padre(uid, route), { [uid]: valido[route]() }));
    await assertFails(remove(padre(uid, route)));
    await assertSucceeds(set(own(uid, route), valido[route]()));
    await assertFails(remove(padre(uid, route)));
    expect(await leer(ruta(route, uid))).not.toBeNull();
  });

  test("el anfitrión lee el padre; el miembro, otro anfitrión y quien no inició sesión no", async () => {
    const uid = await miembro(u("lectura"));
    await assertSucceeds(set(own(uid, route), valido[route]()));
    await assertSucceeds(get(padre("host", route)));
    await assertFails(get(padre(uid, route)));
    await assertFails(get(padre("host2", route)));
    await assertFails(get(padre(null, route)));
  });
}

/** El anfitrión limpia la ruta entera y nada más (spec 10.9, «Limpiar» y la limpieza al terminar). */
async function anfitrionBorra(route: Ruta) {
  const a = await miembro(`${route}-limpia-a`);
  const b = await miembro(`${route}-limpia-b`);
  await assertSucceeds(set(own(a, route), valido[route]()));
  await assertSucceeds(set(own(b, route), valido[route]()));
  const antes = await leer(ruta(route, a));
  // no escribe valores, ni en un hijo ni en el padre
  await assertFails(set(ref(dbOf("host"), ruta(route, a)), valido[route]()));
  await assertFails(set(padre("host", route), { [a]: valido[route]() }));
  // no borra un solo hijo mientras queden otros
  await assertFails(remove(ref(dbOf("host"), ruta(route, a))));
  // ni un miembro ni el anfitrión de otra sala borran el padre
  await assertFails(remove(padre(a, route)));
  await assertFails(remove(padre("host2", route)));
  expect(await leer(ruta(route, a))).toEqual(antes);
  // el anfitrión borra el padre entero
  await assertSucceeds(remove(padre("host", route)));
  expect(await leer(`liveSessions/s1/${route}`)).toBeNull();
  // tras el borrado el miembro escribe sin esperar: ya no hay `at` anterior
  await assertSucceeds(set(own(a, route), valido[route]()));
}

describe("reacciones", () => {
  test("reacción válida pasa; la segunda inmediata falla; a los 800 ms pasa", async () => {
    await miembro("r1");
    await assertSucceeds(set(own("r1", "reactions"), reaction(0)));
    await assertFails(set(own("r1", "reactions"), reaction(1)));
    await wait(800);
    await assertSucceeds(set(own("r1", "reactions"), reaction(1)));
  });

  test("e fuera de 0..4, no entero, cadena o ausente falla", async () => {
    const uid = await miembro("r-e");
    for (const e of [-1, 5, 1.5, "0", true, null]) {
      await assertFails(set(own(uid, "reactions"), reaction(e)));
    }
    await assertFails(set(own(uid, "reactions"), { at: serverTimestamp() }));
    expect(await leer(ruta("reactions", uid))).toBeNull();
    // los dos extremos pasan
    await assertSucceeds(set(own(uid, "reactions"), reaction(4)));
    await envejecer(ruta("reactions", uid));
    await assertSucceeds(set(own(uid, "reactions"), reaction(0)));
  });

  test("el nodo guardado es { e, at } con el sello del servidor", async () => {
    const uid = await miembro("r-forma");
    const antes = Date.now();
    await assertSucceeds(set(own(uid, "reactions"), reaction(3)));
    const nodo = (await leer(ruta("reactions", uid))) as { e: number; at: number };
    expect(Object.keys(nodo).sort()).toEqual(["at", "e"]);
    expect(nodo.e).toBe(3);
    expect(Math.abs(nodo.at - antes)).toBeLessThan(5_000);
  });

  comunes("reactions");

  test("el anfitrión borra reactions entero; no escribe valores ni borra un solo hijo; tras el borrado el miembro escribe sin esperar", async () => {
    await anfitrionBorra("reactions");
  });

  test("el miembro no lee su nodo de reactions", async () => {
    const uid = await miembro("r-lee");
    await assertSucceeds(set(own(uid, "reactions"), reaction()));
    await assertFails(get(own(uid, "reactions")));
  });
});

describe("estado rápido", () => {
  test("estado válido pasa; el segundo inmediato falla; a los 1100 ms pasa", async () => {
    const uid = await miembro("q1");
    await assertSucceeds(set(own(uid, "status"), status("perdido", 2, 0)));
    await assertFails(set(own(uid, "status"), status("ninguno", 2, 0)));
    await wait(1100);
    await assertSucceeds(set(own(uid, "status"), status("ninguno", 2, 0)));
    const nodo = (await leer(ruta("status", uid))) as Record<string, unknown>;
    expect(Object.keys(nodo).sort()).toEqual(["at", "h", "s", "v"]);
    expect(nodo).toMatchObject({ s: "ninguno", h: 2, v: 0 });
  });

  test("estado rápido: los cuatro valores de s y ninguno más; h y v en 0..199", async () => {
    // un uid por valor válido: sin nodo previo no hay separación que esperar
    for (const s of ["pregunta", "perdido", "listo", "ninguno"]) {
      const propio = await miembro(`q-valores-${s}`);
      await assertSucceeds(set(own(propio, "status"), status(s)));
    }
    // los inválidos, en un uid sin nodo: solo el valor puede ser el motivo del rechazo
    const uid = await miembro("q-valores");
    for (const s of ["otro", "", "Listo", "listo ", 1, true, null]) {
      await assertFails(set(own(uid, "status"), status(s)));
    }
    for (const n of [-1, 200, 1.5, "0", null]) {
      await assertFails(set(own(uid, "status"), status("listo", n, 0)));
      await assertFails(set(own(uid, "status"), status("listo", 0, n)));
    }
    // el extremo de h y v pasa (y demuestra que lo anterior no falló por otra cosa); 0 y 0 ya pasaron arriba
    await assertSucceeds(set(own(uid, "status"), status("listo", 199, 199)));
  });

  comunes("status");

  test("el anfitrión borra status entero; no escribe valores ni borra un solo hijo; tras el borrado el miembro escribe sin esperar", async () => {
    await anfitrionBorra("status");
  });

  test("el anfitrión sí borra el único hijo de status: equivale a borrar el padre entero", async () => {
    // Hecho observado, no pedido por 15.3: con un solo nodo, borrarlo deja `status` vacío y la regla del padre lo acepta.
    await sembrar("liveSessions/s5/hostId", "host");
    const uid = await miembro("q-unico", "s5");
    await assertSucceeds(set(own(uid, "status", "s5"), status()));
    await assertSucceeds(remove(ref(dbOf("host"), ruta("status", uid, "s5"))));
    expect(await leer("liveSessions/s5/status")).toBeNull();
  });

  test("el miembro lee solo su nodo de status; el anfitrión lee los tres padres; el miembro no lee reactions ni claps", async () => {
    const a = await miembro("q-lee-a");
    const b = await miembro("q-lee-b");
    for (const uid of [a, b]) {
      await assertSucceeds(set(own(uid, "status"), status("listo", 1, 0)));
      await assertSucceeds(set(own(uid, "reactions"), reaction()));
      await assertSucceeds(set(own(uid, "claps"), clap()));
    }
    const propio = await assertSucceeds(get(own(a, "status")));
    expect(propio.val()).toMatchObject({ s: "listo", h: 1, v: 0 });
    await assertFails(get(ref(dbOf(a), ruta("status", b))));
    await assertFails(get(padre(a, "status")));
    for (const route of ["reactions", "status", "claps"] as const) {
      const todos = await assertSucceeds(get(padre("host", route)));
      expect(todos.hasChild(a) && todos.hasChild(b)).toBe(true);
    }
    for (const route of ["reactions", "claps"] as const) {
      await assertFails(get(padre(a, route)));
      await assertFails(get(own(a, route)));
    }
  });
});

describe("aplausos", () => {
  test("aplausos: n de 0, 9 y 1.5 y c de 0, -1, 1.5 y 1000000001 fallan; separación de 300 ms", async () => {
    const uid = await miembro("c1");
    for (const n of [0, 9, 1.5, -1, "1", null]) {
      await assertFails(set(own(uid, "claps"), clap(1, n)));
    }
    for (const c of [0, -1, 1.5, 1_000_000_001, "1", null]) {
      await assertFails(set(own(uid, "claps"), clap(c, 1)));
    }
    expect(await leer(ruta("claps", uid))).toBeNull();
    // extremos válidos, y la separación
    await assertSucceeds(set(own(uid, "claps"), clap(1_000_000_000, 8)));
    await assertFails(set(own(uid, "claps"), clap(1, 1)));
    await wait(400);
    await assertSucceeds(set(own(uid, "claps"), clap(1, 1)));
    const nodo = (await leer(ruta("claps", uid))) as Record<string, unknown>;
    expect(Object.keys(nodo).sort()).toEqual(["at", "c", "n"]);
    expect(nodo).toMatchObject({ c: 1, n: 1 });
  });

  comunes("claps");

  test("el anfitrión borra claps entero; no escribe valores ni borra un solo hijo; tras el borrado el miembro escribe sin esperar", async () => {
    await anfitrionBorra("claps");
  });

  test("el miembro no lee su nodo de claps", async () => {
    const uid = await miembro("c-lee");
    await assertSucceeds(set(own(uid, "claps"), clap()));
    await assertFails(get(own(uid, "claps")));
  });
});

/**
 * X1: prioridades. Cada ataque usa su propio uid, así el resultado de uno no cambia el del siguiente
 * (en la variante algunos pasan). `conPrioridad` dice si algo llegó a guardarse con `.priority`.
 */
async function ataquesX1(banco: Banco, route: Ruta) {
  const { llave, otro } = HOJA[route];
  const uids = {
    nodo: await banco.miembro(`x1-${route}-nodo`),
    hoja: await banco.miembro(`x1-${route}-hoja`),
    sello: await banco.miembro(`x1-${route}-sello`),
    despues: await banco.miembro(`x1-${route}-despues`),
  };
  const nodo = (uid: string) => ref(banco.db(uid), ruta(route, uid));
  await assertSucceeds(set(nodo(uids.despues), valido[route]()));
  const resultados = {
    nodo: await resultado(setWithPriority(nodo(uids.nodo), valido[route](), "x")),
    hoja: await resultado(set(nodo(uids.hoja), { ...valido[route](), [llave]: { ".value": otro, ".priority": "x" } })),
    sello: await resultado(
      set(nodo(uids.sello), { ...valido[route](), at: { ".value": serverTimestamp(), ".priority": "x" } }),
    ),
    despues: "falla" as Resultado,
  };
  await banco.envejecer(ruta(route, uids.despues));
  resultados.despues = await resultado(setPriority(nodo(uids.despues), "x"));
  const guardado = await Promise.all(Object.values(uids).map((uid) => banco.leer(ruta(route, uid))));
  return { ...resultados, conPrioridad: JSON.stringify(guardado).includes(".priority") };
}

/**
 * X2: escribir debajo de una hoja, tras una escritura válida y la espera. `intactos` dice si los tres
 * nodos siguen exactamente como los dejó la escritura válida.
 */
async function ataquesX2(banco: Banco, route: Ruta) {
  const { llave } = HOJA[route];
  const raiz = await banco.miembro(`x2-${route}-raiz`);
  const nodo = await banco.miembro(`x2-${route}-nodo`);
  const bajoAt = await banco.miembro(`x2-${route}-bajo-at`);
  const uids = [raiz, nodo, bajoAt];
  for (const uid of uids) await assertSucceeds(set(ref(banco.db(uid), ruta(route, uid)), valido[route]()));
  for (const uid of uids) await banco.envejecer(ruta(route, uid));
  const antes = await Promise.all(uids.map((uid) => banco.leer(ruta(route, uid))));
  const resultados = {
    raiz: await resultado(
      update(ref(banco.db(raiz)), {
        [`${ruta(route, raiz)}/${llave}/x`]: 1,
        [`${ruta(route, raiz)}/at`]: serverTimestamp(),
      }),
    ),
    nodo: await resultado(set(ref(banco.db(nodo), ruta(route, nodo)), { ...valido[route](), [llave]: { x: 1 } })),
    bajoAt: await resultado(set(ref(banco.db(bajoAt), `${ruta(route, bajoAt)}/at/x`), 1)),
  };
  const despues = await Promise.all(uids.map((uid) => banco.leer(ruta(route, uid))));
  return { ...resultados, intactos: JSON.stringify(despues) === JSON.stringify(antes) };
}

const RUTAS = ["reactions", "status", "claps"] as const;
const porRuta = async <T>(fn: (route: Ruta) => Promise<T>): Promise<Record<Ruta, T>> => {
  const [reactions, status, claps] = await Promise.all(RUTAS.map(fn));
  return { reactions: reactions as T, status: status as T, claps: claps as T };
};

describe("ataques X1–X10", () => {
  test("X1: una prioridad en el nodo, en una hoja o puesta después falla en las tres rutas", async () => {
    const todoFalla = { nodo: "falla", hoja: "falla", sello: "falla", despues: "falla", conPrioridad: false };
    expect(await porRuta((route) => ataquesX1(real, route))).toEqual({
      reactions: todoFalla,
      status: todoFalla,
      claps: todoFalla,
    });
  });

  test("la variante quita las 18 cláusulas de prioridad y de tipos de los tres .write y nada más", () => {
    expect(variante.quitadas).toBe(18); // 4 de reactions, 8 de status y 6 de claps
    const reglas = JSON.parse(variante.rules) as { rules: { liveSessions: { $sid: Record<string, unknown> } } };
    const original = JSON.parse(readFileSync("database.rules.json", "utf8")) as typeof reglas;
    expect(reglas.rules.liveSessions.$sid.presence).toEqual(original.rules.liveSessions.$sid.presence);
    for (const route of RUTAS) {
      const escribir = (reglas.rules.liveSessions.$sid[route] as { $uid: { ".write": string } }).$uid[".write"];
      expect(escribir).not.toMatch(/getPriority|isNumber|isString/);
      expect(escribir).toContain("newData.child('at').val() === now");
    }
  });

  // Resultado en el emulador: SIN las cláusulas `getPriority() === null` el ataque PASABA. En las tres rutas se
  // guardan con `.priority` el nodo entero, una hoja de valor y la hoja `at`; solo falla `setPriority` sobre un
  // nodo ya escrito, y no por la prioridad sino porque `at` deja de ser `now`. Las cláusulas de prioridad son necesarias.
  test("X1 contra la variante sin cláusulas de prioridad ni de tipos: las prioridades entran", async () => {
    const entran = { nodo: "pasa", hoja: "pasa", sello: "pasa", despues: "falla", conPrioridad: true };
    expect(await porRuta((route) => ataquesX1(sinClausulas, route))).toEqual({
      reactions: entran,
      status: entran,
      claps: entran,
    });
  });

  test("X2: escribir debajo de una hoja falla y el nodo sigue igual, en las tres rutas", async () => {
    const todoFalla = { raiz: "falla", nodo: "falla", bajoAt: "falla", intactos: true };
    expect(await porRuta((route) => ataquesX2(real, route))).toEqual({
      reactions: todoFalla,
      status: todoFalla,
      claps: todoFalla,
    });
  });

  test("X2: tras los ataques el nodo sigue siendo { e, at } con números", async () => {
    const uid = await miembro("x2-forma");
    await assertSucceeds(set(own(uid, "reactions"), reaction(2)));
    await envejecer(ruta("reactions", uid));
    await assertFails(
      update(ref(dbOf(uid)), {
        [`${ruta("reactions", uid)}/e/x`]: 1,
        [`${ruta("reactions", uid)}/at`]: serverTimestamp(),
      }),
    );
    await assertFails(set(own(uid, "reactions"), { e: { x: 1 }, at: serverTimestamp() }));
    await assertFails(set(ref(dbOf(uid), `${ruta("reactions", uid)}/at/x`), 1));
    const nodo = (await leer(ruta("reactions", uid))) as Record<string, unknown>;
    expect(Object.keys(nodo).sort()).toEqual(["at", "e"]);
    expect(nodo.e).toBe(2);
    expect(typeof nodo.at).toBe("number");
    await assertSucceeds(set(own(uid, "reactions"), reaction(3)));
  });

  // Resultado en el emulador: SIN las cláusulas `isNumber()` / `isString()` de `.write` el ataque NO pasaba. Los
  // tres intentos fallan igual en las tres rutas y los nodos quedan intactos: el emulador sí evalúa el `.validate`
  // de la hoja al escribir debajo de ella, y `at/x` ya rompe `at === now`. Las cláusulas de tipos de `.write` son
  // una segunda barrera, no la única; se conservan tal cual (Anexo C) para no depender de ese comportamiento.
  test("X2 contra la variante sin cláusulas de prioridad ni de tipos: sigue fallando", async () => {
    const todoFalla = { raiz: "falla", nodo: "falla", bajoAt: "falla", intactos: true };
    expect(await porRuta((route) => ataquesX2(sinClausulas, route))).toEqual({
      reactions: todoFalla,
      status: todoFalla,
      claps: todoFalla,
    });
  });

  test("X3: update(nodo, { e: null, at }) falla", async () => {
    const uid = await miembro("x3");
    await assertSucceeds(set(own(uid, "reactions"), reaction(2)));
    await envejecer(ruta("reactions", uid));
    const antes = await leer(ruta("reactions", uid));
    await assertFails(update(own(uid, "reactions"), { e: null, at: serverTimestamp() }));
    expect(await leer(ruta("reactions", uid))).toEqual(antes);
    await assertSucceeds(set(own(uid, "reactions"), reaction(3)));
  });

  test("X4: una actualización desde la raíz que escribe los tres nodos propios pasa", async () => {
    const uid = await miembro("x4");
    const tres = () => ({
      [ruta("reactions", uid)]: reaction(),
      [ruta("status", uid)]: status(),
      [ruta("claps", uid)]: clap(),
    });
    await assertSucceeds(update(ref(dbOf(uid)), tres()));
    // repetida al instante falla: las tres separaciones siguen contando
    await assertFails(update(ref(dbOf(uid)), tres()));
    for (const route of RUTAS) expect(await leer(ruta(route, uid))).not.toBeNull();
  });

  test("X5: el nodo propio y uno ajeno en la misma actualización falla y el propio no cambia", async () => {
    const a = await miembro("x5-a");
    const b = await miembro("x5-b");
    await assertSucceeds(set(own(a, "reactions"), reaction(0)));
    await envejecer(ruta("reactions", a));
    const antes = await leer(ruta("reactions", a));
    await assertFails(
      update(ref(dbOf(a)), { [ruta("reactions", a)]: reaction(1), [ruta("reactions", b)]: reaction(1) }),
    );
    expect(await leer(ruta("reactions", a))).toEqual(antes);
    expect(await leer(ruta("reactions", b))).toBeNull();
    await assertSucceeds(set(own(a, "reactions"), reaction(1)));
  });

  test("X6: e: increment(1) sobre e: 4 y at: increment(1) fallan", async () => {
    const uid = await miembro("x6");
    await assertSucceeds(set(own(uid, "reactions"), reaction(4)));
    await envejecer(ruta("reactions", uid));
    const antes = await leer(ruta("reactions", uid));
    await assertFails(update(own(uid, "reactions"), { e: increment(1), at: serverTimestamp() }));
    await assertFails(update(own(uid, "reactions"), { at: increment(1) }));
    await assertFails(set(own(uid, "reactions"), { e: 0, at: increment(1) }));
    await assertFails(set(own(uid, "reactions"), { e: 0, at: increment(0) }));
    expect(await leer(ruta("reactions", uid))).toEqual(antes);
    await assertSucceeds(set(own(uid, "reactions"), reaction(0)));
  });

  test("X7: el anfitrión no borra status/a existiendo status/b ni escribe reactions o claps ajenos; sin autenticar no se lee ni se escribe", async () => {
    const a = await miembro("x7-a");
    const b = await miembro("x7-b");
    await assertSucceeds(set(own(a, "status"), status()));
    await assertSucceeds(set(own(b, "status"), status()));
    await assertFails(remove(ref(dbOf("host"), ruta("status", a))));
    await assertFails(set(ref(dbOf("host"), ruta("reactions", a)), reaction()));
    await assertFails(set(ref(dbOf("host"), ruta("claps", a)), clap()));
    expect(await leer(ruta("status", a))).not.toBeNull();
    expect(await leer(ruta("reactions", a))).toBeNull();
    expect(await leer(ruta("claps", a))).toBeNull();
    for (const route of RUTAS) {
      await assertFails(get(padre(null, route)));
      await assertFails(get(ref(real.db(null), ruta(route, a))));
      await assertFails(set(ref(real.db(null), ruta(route, a)), valido[route]()));
      await assertFails(remove(padre(null, route)));
    }
  });

  test("X8: un onDisconnect que se ejecuta dentro de la separación no cambia el nodo", async () => {
    const control = await miembro("x8-control");
    const tras = await miembro("x8-tras");
    const previo = await miembro("x8-previo");
    // control: sin nodo anterior, el onDisconnect sí se ejecuta al cortar (el ataque no falla por otra cosa)
    await assertSucceeds(onDisconnect(own(control, "reactions")).set(reaction(3)));
    // orden de la spec: escritura válida y, dentro de la separación, onDisconnect + corte
    await assertSucceeds(set(own(tras, "reactions"), reaction(0)));
    // (el servidor comprueba las reglas ya al registrar: dentro de la separación ni siquiera queda en cola)
    await assertFails(onDisconnect(own(tras, "reactions")).set(reaction(3)));
    // al revés: se registra antes (sin nodo, la escritura sería válida) y luego se escribe y se corta;
    // aquí las reglas se vuelven a comprobar al ejecutar, con el nodo recién escrito
    await assertSucceeds(onDisconnect(own(previo, "reactions")).set(reaction(3)));
    await assertSucceeds(set(own(previo, "reactions"), reaction(0)));
    for (const uid of [control, tras, previo]) goOffline(dbOf(uid));
    await wait(400); // no es la separación: el tiempo que tarda el servidor en ejecutar los onDisconnect del corte
    expect(await leer(ruta("reactions", control))).toMatchObject({ e: 3 });
    expect(await leer(ruta("reactions", tras))).toMatchObject({ e: 0 });
    expect(await leer(ruta("reactions", previo))).toMatchObject({ e: 0 });
  });

  test("X9: con members/{uid} en false, una cadena o un objeto, toda escritura falla", async () => {
    const casos: Array<[string, unknown]> = [
      ["x9-false", false],
      ["x9-cadena", "true"],
      ["x9-objeto", { a: true }],
      ["x9-uno", 1],
    ];
    for (const [uid, valor] of casos) {
      await sembrar(`liveSessions/s1/members/${uid}`, valor);
      for (const route of RUTAS) {
        await assertFails(set(own(uid, route), valido[route]()));
        expect(await leer(ruta(route, uid))).toBeNull();
      }
      await assertFails(set(ref(dbOf(uid), `liveSessions/s1/presence/${uid}/c1`), { connectedAt: serverTimestamp() }));
    }
  });

  test("X10: presence/alice/zz9 y una clave de 21 caracteres fallan; c1 pasa; borrar un nodo viejo de 20 caracteres pasa; prioridad en el nodo o en connectedAt falla", async () => {
    const pres = (connId: string) => ref(dbOf("alice"), `liveSessions/s1/presence/alice/${connId}`);
    const conexion = () => ({ connectedAt: serverTimestamp() });
    const vieja = "-OldPushId0123456789"; // 20 caracteres, como las claves de push() de la entrega anterior
    expect(vieja).toHaveLength(20);
    await assertFails(set(pres("zz9"), conexion()));
    await assertFails(set(pres(`${vieja}0`), conexion()));
    await assertFails(set(pres("a".repeat(21)), conexion()));
    for (const connId of ["zz", "C1", "c", "c1c", "0g", " c1"]) {
      await assertFails(set(pres(connId), conexion()));
    }
    await assertSucceeds(set(pres("c1"), conexion()));
    await assertSucceeds(set(pres("0f"), conexion()));
    // un nodo viejo de 20 caracteres no se reescribe, pero se puede borrar
    await sembrar(`liveSessions/s1/presence/alice/${vieja}`, { connectedAt: 1 });
    await assertFails(set(pres(vieja), conexion()));
    await assertSucceeds(remove(pres(vieja)));
    expect(await leer(`liveSessions/s1/presence/alice/${vieja}`)).toBeNull();
    // prioridades
    await assertFails(setWithPriority(pres("c2"), conexion(), "x"));
    await assertFails(set(pres("c2"), { connectedAt: { ".value": 1, ".priority": "x" } }));
    await assertFails(setPriority(pres("c1"), "x"));
    await assertFails(setPriority(ref(dbOf("alice"), "liveSessions/s1/presence/alice/c1/connectedAt"), "x"));
    expect(JSON.stringify(await leer("liveSessions/s1/presence/alice"))).not.toContain(".priority");
    // el borrado propio (onDisconnect().remove() en el cliente) sigue pasando
    await assertSucceeds(remove(pres("0f")));
  });
});

describe("orden de eventos", () => {
  /** Tres nodos ya guardados y los tres oyentes sobre el mismo ref, registrados en el orden pedido. */
  async function ordenDeLlegada(sid: string, valuePrimero: boolean): Promise<string[]> {
    for (const uid of ["o1", "o2", "o3"]) await sembrar(ruta("claps", uid, sid), { c: 1, n: 1, at: 1 });
    const claps = padre("host", "claps", sid);
    const order: string[] = [];
    const bajas: Array<() => void> = [];
    await new Promise<void>((resolve, reject) => {
      const hijos = () => {
        bajas.push(onChildAdded(claps, () => void order.push("added"), reject));
        bajas.push(onChildChanged(claps, () => void order.push("changed"), reject));
      };
      const valor = () =>
        onValue(
          claps,
          () => {
            order.push("value");
            resolve();
          },
          reject,
          { onlyOnce: true },
        );
      if (valuePrimero) {
        valor();
        hijos();
      } else {
        hijos();
        valor();
      }
    });
    for (const baja of bajas) baja();
    return order;
  }

  test("orden de eventos: los child_added de lo ya guardado llegan antes que el primer value", async () => {
    // sembrar tres nodos en claps; como "host": onChildAdded + onChildChanged + onValue(…, { onlyOnce: true }) sobre el mismo ref
    const order = await ordenDeLlegada("s3", false);
    expect(order).toEqual(["added", "added", "added", "value"]);
  });

  test("orden de eventos: tampoco cambia si el oyente de value se registra primero", async () => {
    const order = await ordenDeLlegada("s4", true);
    expect(order).toEqual(["added", "added", "added", "value"]);
  });
});
