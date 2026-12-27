import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "~/lib/api";

afterEach(() => vi.unstubAllGlobals());

function stub(status: number) {
	const assign = vi.fn();
	vi.stubGlobal("window", { location: { assign } });
	vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "nope" }, { status })));
	return assign;
}

describe("api calls", () => {
	it("go to login when the login has run out", async () => {
		const assign = stub(401);
		await expect(api.news()).rejects.toThrow("logged out");
		expect(assign).toHaveBeenCalledWith("/auth/login");
	});

	it("stay on the page for other errors", async () => {
		const assign = stub(502);
		await expect(api.news()).rejects.toThrow("nope");
		expect(assign).not.toHaveBeenCalled();
	});
});
