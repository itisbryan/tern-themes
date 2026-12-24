export const SITE_NAME = "Tern Themes";
export const REPO_URL = "https://github.com/itisbryan/tern-themes";
export const BASE = import.meta.env.BASE_URL;
export const themePath = (slug: string) => `${BASE}t/${slug}/`;
export const shotUrl = (slug: string, mode: string) => `${BASE}shots/${slug}.${mode}.webp`;
export const fileUrl = (name: string) => `${BASE}themes/${name}`;
