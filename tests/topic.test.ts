import { describe, expect, it } from "vitest";
import { customTopicId, findTopic, MAX_TOPIC_CHARS } from "~/lib/domain";

describe("topics", () => {
	it("finds presets and rejects unknown ids", () => {
		expect(findTopic("food")?.en).toBe("Food and restaurants");
		for (const bad of ["nope", "custom:", "custom:  ", null, 3]) expect(findTopic(bad)).toBeUndefined();
	});

	it("accepts typed topics, tidied and capped", () => {
		expect(customTopicId("   ")).toBeNull();
		expect(findTopic(customTopicId(' my "dog"\n Toby '))?.es).toBe("my dog Toby");
		expect(findTopic(`custom:${"a".repeat(500)}`)?.es).toHaveLength(MAX_TOPIC_CHARS);
	});
});
