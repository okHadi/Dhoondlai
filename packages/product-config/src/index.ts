export const productConfig = {
  name: "Dhoondlai",
  publicUrl: "https://dhoondlai.com",
  apiPrefix: "/v1",
  categories: [
    { key: "processors", label: "Processors" },
    { key: "graphics-cards", label: "Graphics cards" },
    { key: "memory", label: "Memory" },
    { key: "storage", label: "Storage" },
    { key: "motherboards", label: "Motherboards" },
  ],
  vendors: [
    { key: "junaidtech", displayName: "Junaid Tech", websiteUrl: "https://junaidtech.pk" },
    { key: "rbtechngames", displayName: "RBTechNGames", websiteUrl: "https://rbtechngames.com" },
    { key: "techmatched", displayName: "TechMatched", websiteUrl: "https://techmatched.pk" },
    { key: "walistech", displayName: "WalisTech", websiteUrl: "https://walistech.pk" },
    { key: "buyerspk", displayName: "BuyersPK", websiteUrl: "https://www.buyerspk.com" },
    { key: "connect2aryans", displayName: "Connect2Aryans", websiteUrl: "https://connect2aryans.com" },
  ],
} as const;

export type ProductCategory = (typeof productConfig.categories)[number]["key"];
