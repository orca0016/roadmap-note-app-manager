// The app is 100% offline (IndexedDB on-device). This endpoint only exists so
// the preview platform can verify that the server is up.
export const dynamic = "force-static";

export async function GET() {
  return Response.json({ ok: true });
}
