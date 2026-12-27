import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { genericOAuth } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { username } from "../model";
import { db } from "./db";
import { account, session, user, verification } from "./schema";

const clientId = process.env.UNIQUE_CLIENT_ID;
const secret = process.env.UNIQUE_CLIENT_SECRET;
const issuer = process.env.UNIQUE_ISSUER?.replace(/\/$/, "");
export const configured = Boolean(clientId && issuer);

export const auth = betterAuth({
  appName: "Lume",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  user: {
    additionalFields: { username: { type: "string", required: false } },
  },
  account: { accountLinking: { enabled: false }, encryptOAuthTokens: true },
  plugins: [
    genericOAuth({
      config:
        clientId && issuer
          ? [
              {
                providerId: "unique",
                name: "UniQUE",
                clientId,
                clientSecret: secret || undefined,
                tokenEndpointAuth: {
                  method: secret ? "client_secret_post" : "none",
                },
                discoveryUrl: `${issuer}/.well-known/openid-configuration`,
                requireIdTokenVerification: true,
                pkce: true,
                scopes: ["openid", "profile", "email"],
                overrideUserInfo: true,
                mapProfileToUser: (profile) => ({
                  name:
                    profile.name ||
                    String(profile.preferred_username ?? profile.sub),
                  username:
                    username.safeParse(profile.preferred_username).data || null,
                }),
              },
            ]
          : [],
    }),
    tanstackStartCookies(),
  ],
});
