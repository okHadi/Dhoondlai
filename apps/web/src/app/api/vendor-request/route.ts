const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";

export async function POST(request: Request) {
  const form = await request.formData();
  const payload = Object.fromEntries(form.entries());
  let succeeded = false;
  try {
    const response = await fetch(`${apiUrl}/v1/vendor-requests`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    succeeded = response.ok;
  } catch {
    // The backend may be unavailable during local UI work; production records
    // are written when the configured API is reachable.
  }
  return Response.redirect(new URL(succeeded ? "/request-vendor?sent=1" : "/request-vendor?error=1", request.url), 303);
}
