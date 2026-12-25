import type { ToolDef } from "./tools";

type Category = ToolDef["category"];

/** Each kind of tool has a color, used on its folder tab and icons. */
export const CATEGORIES: { id: Category; label: string; tab: string; icon: string; text: string }[] = [
  { id: "pdf", label: "PDF", tab: "bg-[#F5CF8B] text-amber-950 dark:bg-amber-900 dark:text-amber-50", icon: "text-amber-700 dark:text-amber-400", text: "text-amber-800 dark:text-amber-300" },
  { id: "image", label: "Images", tab: "bg-[#B7D0F0] text-blue-950 dark:bg-blue-900 dark:text-blue-50", icon: "text-blue-700 dark:text-blue-400", text: "text-blue-800 dark:text-blue-300" },
  { id: "file", label: "Any file", tab: "bg-[#A8D5C9] text-teal-950 dark:bg-teal-900 dark:text-teal-50", icon: "text-teal-700 dark:text-teal-400", text: "text-teal-800 dark:text-teal-300" },
];

export const categoryOf = (id: Category) => CATEGORIES.find(c => c.id === id)!;
