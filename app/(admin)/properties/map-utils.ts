// ही Frontend (Next.js) मधील सहाय्यक/कॉन्फिगरेशन फाइल आहे.

/**
 * Extracts a safe embed URL from either a pasted <iframe src="..."> snippet
 * or a direct Google Maps / OpenStreetMap embed URL.
 * Only trusted embed origins are allowed to prevent arbitrary iframe injection.
 */
export function extractMapEmbedUrl(input: string): string {
  const value = input.trim();
  if (!value) return "";

  const srcMatch = value.match(/src=["']([^"']+)["']/i);
  const url = srcMatch ? srcMatch[1].trim() : value;

  const isAllowed =
    /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/i.test(url) ||
    /^https:\/\/maps\.google\.[a-z.]+\/maps/i.test(url) ||
    /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html/i.test(url);

  return isAllowed ? url : "";
}

function buildLocationQuery(location: string, landmark?: string): string {
  const loc = location.trim();
  const mark = (landmark ?? "").trim();
  if (!loc) return mark;
  // If location already looks like a full address, don't append a possibly stale landmark
  if (!mark || loc.includes(",") || /\b\d{6}\b/.test(loc)) {
    return loc;
  }
  return `${loc}, ${mark}`;
}

/**
 * Builds a free keyless Google Maps embed URL from a location/landmark string.
 */
export function buildFallbackEmbedUrl(
  location: string,
  landmark?: string,
): string {
  const q = buildLocationQuery(location, landmark);
  if (!q) return "";
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`;
}

/**
 * Builds a "Get Directions" URL that opens Google Maps with the property location.
 */
export function buildDirectionsUrl(
  location: string,
  landmark?: string,
  customUrl?: string,
): string {
  if (customUrl && /^https?:\/\//i.test(customUrl.trim())) {
    return customUrl.trim();
  }
  const q = buildLocationQuery(location, landmark);
  if (!q) return "";
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}
