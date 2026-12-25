import { db, pool } from "../src/server/db";
import { user } from "../src/server/schema";
import { setHost } from "../src/server/venue";

const [action, id] = process.argv.slice(2);
try {
	if (action === "list") {
		console.table(
			await db
				.select({
					id: user.id,
					name: user.name,
					email: user.email,
					host: user.isHost,
				})
				.from(user),
		);
	} else if (id && (action === "grant" || action === "revoke")) {
		const name = await setHost(id, action === "grant");
		console.log(
			`${name} の司会権限を${action === "grant" ? "付与" : "解除"}しました`,
		);
	} else {
		console.error(
			"pnpm host list | pnpm host grant <ID> | pnpm host revoke <ID>",
		);
		process.exitCode = 1;
	}
} finally {
	await pool.end();
}
