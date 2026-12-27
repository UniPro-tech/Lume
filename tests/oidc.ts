import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

// UniQUE の代わりにテストプロセス内だけで動かす。アプリ側に認証バイパスは置かない。
export async function startProvider(app: string) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const codes = new Map<
    string,
    { sub: string; nonce: string; challenge: string }
  >();
  const users = new Map<string, string>();
  const redirect = `${app}/api/auth/callback/unique`;
  let issuer = "";
  const server = createServer(async (req, res) => {
    const { pathname, searchParams: params } = new URL(req.url ?? "/", issuer);
    function json(data: object, status = 200) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    }
    if (pathname === "/.well-known/openid-configuration") {
      return json({
        issuer,
        authorization_endpoint: `${issuer}/authorization`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
        jwks_uri: `${issuer}/.well-known/jwks.json`,
        id_token_signing_alg_values_supported: ["RS256"],
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
      });
    }
    if (pathname === "/.well-known/jwks.json") {
      return json({
        keys: [{ ...jwk, kid: "test", use: "sig", alg: "RS256" }],
      });
    }
    if (
      pathname === "/authorization" &&
      params.get("client_id") === "lume-test" &&
      params.get("redirect_uri") === redirect &&
      params.get("code_challenge_method") === "S256" &&
      params.has("nonce") &&
      params.has("state")
    ) {
      const sub = params.get("sub");
      if (!sub) {
        res.writeHead(200, { "Content-Type": "text/html" });
        const escapeHtmlAttr = (value: string) =>
          value
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
        return res.end(
          ["host", "speaker", "guest"]
            .map((user) => {
              const linkParams = new URLSearchParams(params);
              linkParams.set("sub", user);
              const href = `/authorization?${linkParams.toString()}`;
              return `<a href="${escapeHtmlAttr(href)}">${user}</a>`;
            })
            .join(" "),
        );
      }
      const code = randomUUID();
      codes.set(code, {
        sub,
        nonce: params.get("nonce") ?? "",
        challenge: params.get("code_challenge") ?? "",
      });
      res.writeHead(302, {
        location: `${redirect}?code=${code}&state=${params.get("state")}`,
      });
      return res.end();
    }
    if (pathname === "/token") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const form = new URLSearchParams(body);
      const code = form.get("code") ?? "";
      const auth = codes.get(code);
      codes.delete(code);
      const challenge = createHash("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url");
      if (
        !auth ||
        form.get("client_secret") !== "test-only" ||
        form.get("client_id") !== "lume-test" ||
        form.get("redirect_uri") !== redirect ||
        challenge !== auth.challenge
      ) {
        return json({ error: "invalid_grant" }, 400);
      }
      const token = randomUUID();
      users.set(token, auth.sub);
      const idToken = await new SignJWT({ nonce: auth.nonce })
        .setProtectedHeader({ alg: "RS256", kid: "test" })
        .setIssuedAt()
        .setAudience("lume-test")
        .setIssuer(issuer)
        .setSubject(auth.sub)
        .setExpirationTime("3m")
        .sign(privateKey);
      return json({
        access_token: token,
        token_type: "Bearer",
        id_token: idToken,
        expires_in: 180,
      });
    }
    const sub = users.get(req.headers.authorization?.slice(7) ?? "");
    if (pathname === "/userinfo" && sub) {
      return json({
        sub,
        name: sub,
        preferred_username: sub === "guest" ? "visitor" : sub,
        email: `${sub}@example.org`,
        email_verified: true,
      });
    }
    return json({ error: "bad_request" }, 400);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("OIDCテストサーバーの起動に失敗");
  issuer = `http://127.0.0.1:${address.port}`;
  return { issuer, close: () => server.close() };
}
