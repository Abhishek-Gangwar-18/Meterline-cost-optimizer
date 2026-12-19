import { NextResponse } from "next/server";
import { reportStore } from "@/lib/report-store";
import { decodeWorkload } from "@/lib/workload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Creates a short slug for a report. The payload is validated before it is
 * stored, so a slug can only ever point at a workload the engine accepts.
 */
export async function POST(request: Request) {
  let payload = "";
  try {
    const body = (await request.json()) as { d?: unknown };
    payload = typeof body.d === "string" ? body.d : "";
  } catch {
    payload = "";
  }

  const workload = payload ? decodeWorkload(payload) : null;
  if (!workload) {
    return NextResponse.json(
      { ok: false, message: "That report payload could not be read." },
      { status: 400 },
    );
  }

  const slug = await reportStore.put(payload);
  const origin = new URL(request.url).origin;
  return NextResponse.json({ ok: true, slug, url: `${origin}/r/${slug}` }, { status: 201 });
}
