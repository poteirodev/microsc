import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";

// El grupo comparte una barrera de acceso al piloto. Los roles dentro de la demo son simulados.
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/api/health") return NextResponse.next();
  const password = process.env.MICROSC_DEMO_PASSWORD;
  if (!password) {
    if (process.env.RENDER === "true")
      return new NextResponse("Falta configurar el acceso del grupo.", {
        status: 503,
      });
    return NextResponse.next();
  }
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(
    "Basic " + Buffer.from("grupo:" + password).toString("base64"),
  );
  if (
    supplied.length === expected.length &&
    timingSafeEqual(supplied, expected)
  )
    return NextResponse.next();
  return new NextResponse("Ingresá con la cuenta del grupo.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Micro SC", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}
