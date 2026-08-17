// Client-side view models. Deliberately separate from the Prisma models —
// these are what the API routes actually return over the wire.

export type DietFlag =
  | "VEGETARIAN"
  | "VEGAN"
  | "GLUTEN_FREE"
  | "DAIRY_FREE"
  | "NUT_FREE"
  | "HALAL"
  | "KOSHER"
  | "LOW_CARB"
  | "PESCATARIAN";

export type Retailer = "WOOLWORTHS" | "COLES";
export type MealType = "BREAKFAST" | "LUNCH" | "DINNER";
export type AisleCategory =
  | "PRODUCE"
  | "MEAT_SEAFOOD"
  | "DAIRY_EGGS"
  | "BAKERY"
  | "PANTRY"
  | "FROZEN"
  | "DRINKS"
  | "HOUSEHOLD"
  | "OTHER";

export interface Preferences {
  id: string;
  householdSize: number;
  dietFlags: DietFlag[];
  dislikedIngredients: string[];
  cuisinePreferences: string[];
  weeklyBudgetAudCents: number | null;
  maxMinutesPerMeal: number;
  planBreakfast: boolean;
  planLunch: boolean;
  planDinner: boolean;
  preferredRetailers: Retailer[];
}

export interface LeftoverItem {
  id: string;
  rawText: string;
  parsedName: string | null;
  parsedQuantity: number | null;
  parsedUnit: string | null;
  status: "UNUSED" | "PARTIALLY_USED" | "USED" | "UNPLACEABLE";
  unplaceableReason: string | null;
  mealPlanId: string | null;
}

export interface RecipeIngredient {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  aisleCategory: AisleCategory;
  notes: string | null;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  cuisine: string | null;
  dietFlags: DietFlag[];
  steps: string[];
  caloriesPerServe: number;
  proteinGramsPerServe: number;
  carbsGramsPerServe: number;
  fatGramsPerServe: number;
  usesLeftovers: boolean;
  usedLeftoverNames: string[];
  ingredients: RecipeIngredient[];
}

export interface MealSlot {
  id: string;
  day: number;
  mealType: MealType;
  recipe: Recipe;
}

export interface MealPlan {
  id: string;
  weekStartDate: string;
  createdAt: string;
  slots: MealSlot[];
  leftovers: LeftoverItem[];
}

export interface UnplaceableLeftover {
  item: string;
  reason: string;
}

export interface GeneratePlanResult {
  mealPlanId: string;
  unplaceableLeftovers: UnplaceableLeftover[];
  missingMealTypes: MealType[];
}

export interface ShoppingListItemView {
  normalizedName: string;
  displayName: string;
  quantity: number;
  unit: string;
  aisleCategory: AisleCategory;
  source: "RECIPE" | "EXTRA" | "MIXED";
  packSizeNote?: string;
  leftoverCoverageNote?: string;
  checked: boolean;
  links: Record<string, string>;
}

export interface ShoppingListResponse {
  items: ShoppingListItemView[];
  fullyCoveredByLeftovers: Array<{ normalizedName: string; displayName: string }>;
  retailers: Retailer[];
}

export interface UsualExtra {
  id: string;
  name: string;
  defaultQuantity: number;
  defaultUnit: string;
  aisleCategory: AisleCategory;
  lastUsedAt: string | null;
}

export interface ExtraItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  aisleCategory: AisleCategory;
}
