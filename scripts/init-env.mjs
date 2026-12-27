import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const template = readFileSync(
  new URL("../.env.example", import.meta.url),
  "utf8",
);
const env = template.replace(
  /^(BETTER_AUTH_SECRET|LIVEKIT_API_SECRET|PGPASSWORD)=$/gm,
  (_, key) => `${key}=${randomBytes(32).toString("hex")}`,
);

try {
  writeFileSync(new URL("../.env", import.meta.url), env, {
    flag: "wx",
    mode: 0o600,
  });
  console.log(".env を作成しました。UniQUE の設定を記入してください。");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.error(
    "既存の .env は変更しません。不足する項目は .env.example を参照してください。",
  );
  process.exitCode = 1;
}
