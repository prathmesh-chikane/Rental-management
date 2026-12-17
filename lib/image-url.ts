const FILE_BASE = (
  process.env.NEXT_PUBLIC_FILE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://rental-management-qg5f.onrender.com/trishul"
    : "http://localhost:3001/trishul")
)
  .replace(/\/trishul\/?$/, "")
  .replace(/\/+$/, "");

export function resolveImageUrl(src?: string | null): string | undefined {
  if (!src) return undefined;
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  return `${FILE_BASE}/${src.replace(/^\/+/, "")}`;
}
