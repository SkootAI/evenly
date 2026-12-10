import { Category } from "./enums";

export { Category };

export const CATEGORY_META: Record<Category, { label: string; hue: number; words: string[] }> = {
  FOOD: {
    label: "Food & drink",
    hue: 28,
    words: [
      "dinner",
      "lunch",
      "breakfast",
      "cafe",
      "coffee",
      "chai",
      "pizza",
      "biryani",
      "swiggy",
      "zomato",
      "drinks",
      "beer",
      "bar",
      "brunch",
      "snacks",
      "dessert",
      "restaurant",
    ],
  },
  GROCERIES: {
    label: "Groceries",
    hue: 130,
    words: ["grocer", "blinkit", "zepto", "bigbasket", "instamart", "vegetables", "milk", "fruits", "supermarket", "dmart"],
  },
  RENT: { label: "Rent", hue: 255, words: ["rent", "deposit", "maintenance", "society"] },
  UTILITIES: {
    label: "Bills",
    hue: 200,
    words: ["electricity", "wifi", "internet", "broadband", "water", "gas", "cylinder", "recharge", "maid", "cook", "bill"],
  },
  TRANSPORT: {
    label: "Transport",
    hue: 45,
    words: ["uber", "ola", "cab", "taxi", "auto", "metro", "fuel", "petrol", "diesel", "parking", "toll", "rapido", "bus", "grab"],
  },
  TRAVEL: { label: "Travel", hue: 190, words: ["flight", "train", "visa", "airport", "ferry", "tickets", "boat"] },
  STAYS: { label: "Stays", hue: 285, words: ["hotel", "airbnb", "hostel", "stay", "resort", "villa", "homestay"] },
  SHOPPING: { label: "Shopping", hue: 330, words: ["amazon", "flipkart", "myntra", "shopping", "clothes", "decor", "furniture", "ikea"] },
  FUN: {
    label: "Fun",
    hue: 350,
    words: ["movie", "concert", "game", "bowling", "netflix", "spotify", "party", "club", "trek", "scuba", "tour", "museum"],
  },
  HEALTH: { label: "Health", hue: 160, words: ["pharmacy", "medicine", "doctor", "gym", "clinic", "hospital"] },
  GIFTS: { label: "Gifts", hue: 310, words: ["gift", "birthday", "cake", "flowers", "wedding", "farewell"] },
  OTHER: { label: "Other", hue: 240, words: [] },
};

export const CATEGORIES = Object.keys(CATEGORY_META) as Category[];

/** Best guess from the description; null when nothing matches. */
export function suggestCategory(description: string): Category | null {
  const text = description.toLowerCase();
  for (const category of CATEGORIES) {
    if (CATEGORY_META[category].words.some((w) => text.includes(w))) return category;
  }
  return null;
}
