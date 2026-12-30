import test from "node:test";
import assert from "node:assert/strict";
import { refreshGoogleAccessToken } from "../src/lib/google.ts";

test("Google refresh validates credentials and reports safe recovery steps", async (t) => {
  process.env.GOOGLE_CLIENT_ID = " client\n";
  process.env.GOOGLE_CLIENT_SECRET = " secret ";
  const request = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const body = init.body as URLSearchParams;
    assert.equal(body.get("client_id"), "client");
    assert.equal(body.get("client_secret"), "secret");
    return Response.json({ access_token: "ok" });
  });
  assert.equal(await refreshGoogleAccessToken("token"), "ok");
  request.mock.mockImplementation(async () => Response.json({ error: "invalid_client", error_description: "private" }, { status: 401 }));
  await assert.rejects(refreshGoogleAccessToken("token"), (err: Error) =>
    err.message.includes("GOOGLE_CLIENT_SECRET") && !err.message.includes("private"));
  request.mock.mockImplementation(async () => Response.json({ error: "invalid_grant" }, { status: 400 }));
  await assert.rejects(refreshGoogleAccessToken("token"), /Reconnect Google/);
  delete process.env.GOOGLE_CLIENT_SECRET;
  await assert.rejects(refreshGoogleAccessToken("token"), /Set GOOGLE_CLIENT_ID/);
  assert.equal(request.mock.callCount(), 3);
});
