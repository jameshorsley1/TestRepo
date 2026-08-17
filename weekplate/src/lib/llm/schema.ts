import { z } from "zod";

// These mirror the Prisma enums in prisma/schema.prisma. Duplicated as
// plain string arrays (rather than importing the Prisma enum objects)
// because this file also has to describe a JSON schema for the Anthropic
// tool call, and keeping both in one obviously-paired place makes it hard
// for them to drift silently.
export const DIET_FLAGS = [
  "VEGETARIAN",
  "VEGAN",
  "GLUTEN_FREE",
  "DAIRY_FREE",
  "NUT_FREE",
  "HALAL",
  "KOSHER",
  "LOW_CARB",
  "PESCATARIAN",
] as const;

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "DINNER"] as const;

export const AISLE_CATEGORIES = [
  "PRODUCE",
  "MEAT_SEAFOOD",
  "DAIRY_EGGS",
  "BAKERY",
  "PANTRY",
  "FROZEN",
  "DRINKS",
  "HOUSEHOLD",
  "OTHER",
] as const;

const IngredientSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().positive(),
  unit: z.string().min(1),
  aisleCategory: z.enum(AISLE_CATEGORIES),
  notes: z.string().optional(),
});

const NutritionSchema = z.object({
  caloriesPerServe: z.number().int().nonnegative(),
  proteinGramsPerServe: z.number().nonnegative(),
  carbsGramsPerServe: z.number().nonnegative(),
  fatGramsPerServe: z.number().nonnegative(),
});

export const RecipeSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  prepMinutes: z.number().int().nonnegative(),
  cookMinutes: z.number().int().nonnegative(),
  servings: z.number().int().positive(),
  cuisine: z.string().optional(),
  dietFlags: z.array(z.enum(DIET_FLAGS)).default([]),
  ingredients: z.array(IngredientSchema).min(1),
  steps: z.array(z.string().min(1)).min(1),
  nutrition: NutritionSchema,
  usesLeftovers: z.boolean(),
  usedLeftoverNames: z.array(z.string()).default([]),
});

const UnplaceableLeftoverSchema = z.object({
  item: z.string().min(1),
  reason: z.string().min(1),
});

export const MealSlotSchema = z.object({
  day: z.number().int().min(0).max(6),
  mealType: z.enum(MEAL_TYPES),
  recipe: RecipeSchema,
});

export const WeeklyPlanSchema = z.object({
  meals: z.array(MealSlotSchema).min(1),
  unplaceableLeftovers: z.array(UnplaceableLeftoverSchema).default([]),
});

export const SwapSlotSchema = z.object({
  recipe: RecipeSchema,
  unplaceableLeftovers: z.array(UnplaceableLeftoverSchema).default([]),
});

export type Recipe = z.infer<typeof RecipeSchema>;
export type WeeklyPlan = z.infer<typeof WeeklyPlanSchema>;
export type SwapSlotResult = z.infer<typeof SwapSlotSchema>;

// Hand-authored JSON Schema (Anthropic tool input_schema) mirroring the
// zod shapes above, so the model is *forced* to emit exactly this shape
// via tool-use rather than us parsing free text.
const ingredientJsonSchema = {
  type: "object",
  properties: {
    name: { type: "string", description: "Ingredient name, Australian grocery naming (e.g. 'capsicum' not 'bell pepper')." },
    quantity: { type: "number" },
    unit: { type: "string", description: "e.g. g, kg, ml, L, each, bunch, clove, tbsp, tsp, cup, can, packet." },
    aisleCategory: { type: "string", enum: [...AISLE_CATEGORIES] },
    notes: { type: "string" },
  },
  required: ["name", "quantity", "unit", "aisleCategory"],
};

const recipeJsonSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    description: { type: "string", description: "One or two sentences." },
    prepMinutes: { type: "integer" },
    cookMinutes: { type: "integer" },
    servings: { type: "integer" },
    cuisine: { type: "string" },
    dietFlags: { type: "array", items: { type: "string", enum: [...DIET_FLAGS] } },
    ingredients: { type: "array", items: ingredientJsonSchema, minItems: 1 },
    steps: { type: "array", items: { type: "string" }, minItems: 1 },
    nutrition: {
      type: "object",
      properties: {
        caloriesPerServe: { type: "integer" },
        proteinGramsPerServe: { type: "number" },
        carbsGramsPerServe: { type: "number" },
        fatGramsPerServe: { type: "number" },
      },
      required: ["caloriesPerServe", "proteinGramsPerServe", "carbsGramsPerServe", "fatGramsPerServe"],
    },
    usesLeftovers: { type: "boolean", description: "True if this recipe was built around one or more of the user's declared leftover items." },
    usedLeftoverNames: { type: "array", items: { type: "string" }, description: "Which declared leftover items this recipe uses, verbatim as given." },
  },
  required: [
    "name",
    "description",
    "prepMinutes",
    "cookMinutes",
    "servings",
    "ingredients",
    "steps",
    "nutrition",
    "usesLeftovers",
  ],
};

const unplaceableLeftoverJsonSchema = {
  type: "object",
  properties: {
    item: { type: "string" },
    reason: { type: "string", description: "Brief, specific reason this leftover couldn't reasonably be worked into the plan." },
  },
  required: ["item", "reason"],
};

export const WEEKLY_PLAN_TOOL = {
  name: "return_meal_plan",
  description:
    "Return the full structured 7-day meal plan. Every declared leftover item must either appear in usedLeftoverNames on at least one recipe, or be listed in unplaceableLeftovers with a reason.",
  input_schema: {
    type: "object",
    properties: {
      meals: {
        type: "array",
        items: {
          type: "object",
          properties: {
            day: { type: "integer", minimum: 0, maximum: 6, description: "0-indexed day of the plan week." },
            mealType: { type: "string", enum: [...MEAL_TYPES] },
            recipe: recipeJsonSchema,
          },
          required: ["day", "mealType", "recipe"],
        },
      },
      unplaceableLeftovers: { type: "array", items: unplaceableLeftoverJsonSchema },
    },
    required: ["meals", "unplaceableLeftovers"],
  },
} as const;

export const SWAP_SLOT_TOOL = {
  name: "return_swapped_meal",
  description:
    "Return a single replacement recipe for the requested slot. If any still-unused leftover couldn't be worked into this recipe, list it in unplaceableLeftovers with a reason.",
  input_schema: {
    type: "object",
    properties: {
      recipe: recipeJsonSchema,
      unplaceableLeftovers: { type: "array", items: unplaceableLeftoverJsonSchema },
    },
    required: ["recipe", "unplaceableLeftovers"],
  },
} as const;
