import type {
  Preferences,
  LeftoverItem,
  MealPlan,
  GeneratePlanResult,
  ShoppingListResponse,
  UsualExtra,
  ExtraItem,
  MealType,
  AisleCategory,
} from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ? JSON.stringify(body.error) : `Request to ${url} failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  getPreferences: () => request<Preferences>("/api/preferences"),
  updatePreferences: (data: Omit<Preferences, "id">) =>
    request<Preferences>("/api/preferences", { method: "PUT", body: JSON.stringify(data) }),

  getLeftovers: () => request<LeftoverItem[]>("/api/leftovers"),
  addLeftover: (text: string) =>
    request<LeftoverItem>("/api/leftovers", { method: "POST", body: JSON.stringify({ text }) }),
  deleteLeftover: (id: string) => request<{ ok: true }>(`/api/leftovers/${id}`, { method: "DELETE" }),

  getLatestPlan: () => request<{ id: string; weekStartDate: string; createdAt: string } | null>("/api/plan"),
  generatePlan: () => request<GeneratePlanResult>("/api/plan/generate", { method: "POST" }),
  getPlan: (id: string) => request<MealPlan>(`/api/plan/${id}`),
  swapSlot: (id: string, day: number, mealType: MealType) =>
    request<{ slotId: string; unplaceableLeftovers: { item: string; reason: string }[] }>(
      `/api/plan/${id}/swap`,
      { method: "POST", body: JSON.stringify({ day, mealType }) }
    ),

  getShoppingList: (planId: string) => request<ShoppingListResponse>(`/api/plan/${planId}/shopping-list`),
  toggleChecked: (planId: string, normalizedName: string, unit: string, checked: boolean) =>
    request<{ ok: true }>(`/api/plan/${planId}/shopping-list`, {
      method: "PATCH",
      body: JSON.stringify({ normalizedName, unit, checked }),
    }),

  getExtras: (planId: string) => request<ExtraItem[]>(`/api/plan/${planId}/extras`),
  addExtra: (
    planId: string,
    data: { name: string; quantity?: number; unit?: string; aisleCategory?: AisleCategory; saveAsUsual?: boolean }
  ) => request<ExtraItem>(`/api/plan/${planId}/extras`, { method: "POST", body: JSON.stringify(data) }),
  deleteExtra: (planId: string, extraId: string) =>
    request<{ ok: true }>(`/api/plan/${planId}/extras/${extraId}`, { method: "DELETE" }),

  getUsualExtras: () => request<UsualExtra[]>("/api/usual-extras"),
  deleteUsualExtra: (id: string) => request<{ ok: true }>(`/api/usual-extras/${id}`, { method: "DELETE" }),
  addUsualExtraToPlan: (usualExtraId: string, mealPlanId: string) =>
    request<ExtraItem>(`/api/usual-extras/${usualExtraId}/add`, {
      method: "POST",
      body: JSON.stringify({ mealPlanId }),
    }),
};
