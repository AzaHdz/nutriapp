export const MENU_MAX_BYTES = 20 * 1024 * 1024;

/** Every menu lives under its owner's folder, so an upload can be checked by path. */
export const menuPrefix = (userId: string) => `menus/${userId}/`;
