import type { Category } from "@/shared/enums";

/** Rough INR per unit, to keep foreign amounts realistic. */
export const INR_PER: Record<string, number> = { INR: 1, THB: 2.4, AED: 23, SGD: 63, EUR: 90, USD: 84, GBP: 106 };

export const DESCRIPTIONS: Record<Category, string[]> = {
  FOOD: [
    "Dinner at Toit",
    "Lunch",
    "Breakfast",
    "Swiggy order",
    "Zomato order",
    "Biryani night",
    "Pizza",
    "Chai & snacks",
    "Brunch at Glen's",
    "Drinks at Arbor",
    "Coffee",
    "Dessert run",
    "Dinner",
    "Street food",
    "Momos",
    "Beers",
    "Dosa breakfast",
    "Sushi dinner",
    "Burgers",
    "Late night Maggi",
  ],
  GROCERIES: ["Blinkit groceries", "Zepto order", "BigBasket", "Instamart", "Vegetables", "Milk & bread", "DMart run", "Fruits"],
  RENT: ["Rent", "Maintenance", "Society charges"],
  UTILITIES: ["Wifi", "Electricity", "Water bill", "Gas cylinder", "Maid", "Cook", "Phone recharge"],
  TRANSPORT: ["Uber to airport", "Ola", "Auto", "Cab", "Petrol", "Parking", "Toll", "Rapido", "Metro cards", "Scooter rental"],
  TRAVEL: ["Flights", "Train tickets", "Bus tickets", "Ferry", "Visa fees", "Airport transfer"],
  STAYS: ["Airbnb", "Hotel", "Hostel", "Villa", "Homestay", "Resort"],
  SHOPPING: ["Amazon order", "IKEA", "Decor", "Kitchen stuff", "Curtains", "Myntra order", "Souvenirs"],
  FUN: [
    "Movie tickets",
    "Bowling",
    "Concert",
    "Netflix",
    "Spotify family",
    "Trek fees",
    "Scuba diving",
    "Boat tour",
    "Club entry",
    "Game night",
  ],
  HEALTH: ["Pharmacy", "Doctor visit", "Gym pass", "First aid kit"],
  GIFTS: ["Birthday cake", "Birthday gift", "Farewell gift", "Flowers", "Wedding gift"],
  OTHER: ["Misc", "Laundry", "Printing", "Tips", "Repairs"],
};

/** INR ranges per category, in rupees. */
export const RANGES: Record<Category, [number, number]> = {
  FOOD: [250, 5500],
  GROCERIES: [400, 4200],
  RENT: [36000, 120000],
  UTILITIES: [600, 5500],
  TRANSPORT: [90, 2400],
  TRAVEL: [3500, 55000],
  STAYS: [5000, 60000],
  SHOPPING: [600, 9000],
  FUN: [600, 9000],
  HEALTH: [200, 3000],
  GIFTS: [600, 6000],
  OTHER: [150, 2500],
};

export const INDIA_TRIPS: [string, string][] = [
  ["Goa", "🏖️"],
  ["Manali", "🏔️"],
  ["Coorg weekend", "⛰️"],
  ["Pondicherry", "🌊"],
  ["Rishikesh", "🛶"],
  ["Gokarna", "🏝️"],
  ["Jaipur", "🏰"],
  ["Udaipur", "🌅"],
  ["Kasol", "🏕️"],
  ["Ladakh road trip", "🏍️"],
  ["Kerala backwaters", "🛶"],
  ["Hampi", "🪨"],
  ["Wayanad", "🌿"],
  ["Ooty", "🚂"],
  ["Spiti", "🏔️"],
  ["Varkala", "🌴"],
  ["Chikmagalur", "☕"],
  ["Meghalaya", "🌧️"],
];

export const FOREIGN_TRIPS: [string, string, string][] = [
  ["Phuket", "🌴", "THB"],
  ["Bangkok", "🛺", "THB"],
  ["Krabi", "🏝️", "THB"],
  ["Dubai long weekend", "🏙️", "AED"],
  ["Abu Dhabi", "🕌", "AED"],
  ["Singapore", "🦁", "SGD"],
  ["Europe", "✈️", "EUR"],
  ["Paris", "🥐", "EUR"],
  ["Amsterdam", "🚲", "EUR"],
  ["New York", "🗽", "USD"],
  ["Bali", "🌺", "USD"],
];

export const FLAT_NAMES = [
  "HSR flat",
  "Koramangala flat",
  "Bandra flat",
  "Powai flat",
  "Indiranagar 2BHK",
  "Whitefield house",
  "Hauz Khas flat",
  "Kothrud flat",
  "Gachibowli flat",
  "Andheri flat",
  "Baner flat",
  "Salt Lake flat",
  "Jayanagar house",
  "Viman Nagar flat",
  "The flat",
  "Home",
  "Flat 402",
  "Flat 1102",
  "Villa 7",
  "Our place",
];
export const FLAT_EMOJI = ["🏠", "🏡", "🛋️"];

export const COUPLE_NAMES = ["Us", "Home", "Date nights", "Weekend plans", "Groceries & bills", "The two of us"];
export const COUPLE_EMOJI = ["💛", "❤️", "🏡", "💑"];

export const WORK_GROUPS: [string, string][] = [
  ["Lunch at work", "🍱"],
  ["Design team", "🎨"],
  ["Friday drinks", "🍻"],
  ["Team offsite", "💼"],
  ["Coffee club", "☕"],
  ["Eng lunches", "🍱"],
  ["Sales team", "📈"],
  ["Birthday fund", "🎂"],
];

export const CLUB_GROUPS: [string, string, string[]][] = [
  ["Sunday football", "⚽", ["Turf booking", "Water & snacks", "New ball"]],
  ["Book club", "📚", ["Books", "Cafe meetup", "Snacks"]],
  ["Badminton", "🏸", ["Court booking", "Shuttles"]],
  ["Running club", "🏃", ["Race entry", "Breakfast after run", "Jerseys"]],
  ["Trek group", "🥾", ["Trek fees", "Bus booking", "Breakfast"]],
  ["Cricket weekends", "🏏", ["Ground booking", "Balls", "Lunch"]],
];

export const FEST_ITEMS: [string, number, number][] = [
  ["Snacks for volunteers", 300, 2500],
  ["Printing", 200, 3000],
  ["Decor", 800, 9000],
  ["Cab", 150, 900],
  ["Banners", 1200, 6000],
  ["Water cans", 200, 900],
  ["Stage lights", 5000, 25000],
  ["Tea & coffee", 150, 1200],
  ["Lunch for crew", 1500, 9000],
  ["Stationery", 100, 1500],
  ["Tape & cables", 150, 1500],
  ["T-shirts", 4000, 30000],
  ["Sound check dinner", 1200, 6000],
  ["Auto", 60, 300],
  ["Badges", 300, 2500],
];
