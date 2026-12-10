import { describe, expect, it } from "vitest";
import { suggestCategory } from "@/shared/categories";

describe("suggestCategory", () => {
  it("guesses from the description", () => {
    expect(suggestCategory("Dinner at Toit")).toBe("FOOD");
    expect(suggestCategory("Blinkit groceries")).toBe("GROCERIES");
    expect(suggestCategory("Uber to airport")).toBe("TRANSPORT");
    expect(suggestCategory("Airbnb Goa")).toBe("STAYS");
    expect(suggestCategory("Electricity – Oct")).toBe("UTILITIES");
    expect(suggestCategory("RENT for March")).toBe("RENT");
  });

  it("returns null when nothing matches", () => {
    expect(suggestCategory("xyz")).toBeNull();
    expect(suggestCategory("")).toBeNull();
  });
});
