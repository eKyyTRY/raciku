import { useMemo } from "react";
import { categoriesFor, getRecommendedMenusForContext } from "@/lib/onboarding";
import { useData } from "@/lib/store";

export function useMenuOptions() {
  const { menus, settings, businessContext } = useData();
  return useMemo(() => {
    const categories = menus.map((menu) => menu.category.trim()).filter(Boolean);
    return {
      categoryOptions: [...new Set([...categories, ...categoriesFor(settings.category)])],
      recommendedMenus: getRecommendedMenusForContext(
        businessContext,
        settings.category,
        menus.map((menu) => menu.name),
      ).slice(0, 6),
    };
  }, [businessContext, menus, settings.category]);
}
