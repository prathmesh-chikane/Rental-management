// ही Frontend (Next.js) मधील सहाय्यक/कॉन्फिगरेशन फाइल आहे.
// =============================================================================
// Extra property fields retained by the property form.
// =============================================================================

export const QUICK_AMENITIES = [
    "Lift", "Power Backup", "24x7 Security", "CCTV", "Gym", "Swimming Pool", "Garden",
    "Children Play Area", "Clubhouse", "Water Supply 24x7", "Intercom", "Fire Safety",
] as const;

export interface ExtraState {
    constructionYear: string;
    yearOfAge: string;
    landmark: string;
    mapEmbedUrl: string;
    mapDirectionUrl: string;
    carpetArea: string;
    totalFloors: string;
    managerName: string;
    managerPhone: string;
    description: string;
}

export interface ExtraPayload {
    constructionYear?: number;
    yearOfAge?: number;
    landmark?: string;
    mapEmbedUrl?: string;
    mapDirectionUrl?: string;
    carpetArea?: number;
    totalFloors?: number;
    managerName?: string;
    managerPhone?: string;
    description?: string;
}

export const EMPTY_EXTRA: ExtraState = {
    constructionYear: "",
    yearOfAge: "",
    landmark: "",
    mapEmbedUrl: "",
    mapDirectionUrl: "",
    carpetArea: "",
    totalFloors: "",
    managerName: "",
    managerPhone: "",
    description: "",
};

function text(value: unknown): string {
    return value == null ? "" : String(value);
}

export function extraFromProperty(property: unknown): ExtraState {
    const raw = (property ?? {}) as Record<string, unknown>;
    return {
        constructionYear: text(raw.constructionYear),
        yearOfAge: text(raw.yearOfAge),
        landmark: text(raw.landmark),
        mapEmbedUrl: text(raw.mapEmbedUrl),
        mapDirectionUrl: text(raw.mapDirectionUrl),
        carpetArea: text(raw.carpetArea),
        totalFloors: text(raw.totalFloors),
        managerName: text(raw.managerName),
        managerPhone: text(raw.managerPhone),
        description: text(raw.description),
    };
}

export function cleanPhone(value: string): string {
    const digits = value.replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
    return digits;
}

export function extraToPayload(extra: ExtraState): ExtraPayload {
    const optionalNumber = (value: string): number | undefined =>
        value.trim() === "" ? undefined : Number(value);
    const optionalText = (value: string): string | undefined => value.trim() || undefined;

    return {
        constructionYear: optionalNumber(extra.constructionYear),
        yearOfAge: optionalNumber(extra.yearOfAge),
        landmark: optionalText(extra.landmark),
        mapEmbedUrl: optionalText(extra.mapEmbedUrl),
        mapDirectionUrl: optionalText(extra.mapDirectionUrl),
        carpetArea: optionalNumber(extra.carpetArea),
        totalFloors: optionalNumber(extra.totalFloors),
        managerName: optionalText(extra.managerName),
        managerPhone: extra.managerPhone.trim() ? cleanPhone(extra.managerPhone) : undefined,
        description: optionalText(extra.description),
    };
}
