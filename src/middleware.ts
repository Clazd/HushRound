import { NextResponse, type NextRequest } from "next/server";

/**
 * One codebase, two services (F18/F19 demo). A process started with
 * HUSHROUND_ROLE=b is Server B and serves ONLY /api/b/*; every other process
 * is Server A and never serves /api/b/*. Each runs with its own secret and
 * its own store.
 */
export function middleware(req: NextRequest) {
  const isB = process.env.HUSHROUND_ROLE === "b";
  const bPath = req.nextUrl.pathname.startsWith("/api/b/");
  if (isB !== bPath) return new NextResponse("Not found", { status: 404 });
  return NextResponse.next();
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/).*)"],
};
