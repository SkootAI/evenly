import { describe, expect, it } from "vitest";
import { nameFromEmail } from "@/shared/names";

describe("nameFromEmail", () => {
  it("turns the local part into a name", () => {
    expect(nameFromEmail("riya.sharma42@example.com")).toBe("Riya Sharma");
    expect(nameFromEmail("dev_k+evenly@example.com")).toBe("Dev K Evenly");
  });

  it("falls back to the local part when it has no letters", () => {
    expect(nameFromEmail("1234@example.com")).toBe("1234");
  });
});
