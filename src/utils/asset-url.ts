/** Resolve an app asset (`./images/...`) against the app base, so it loads from any page path */
export function assetUrl(value: unknown, base = import.meta.env.BASE_URL ?? "/"): string {
  const url = String(value ?? "");
  return url.startsWith("./") ? `${base}${url.slice(2)}` : url;
}
