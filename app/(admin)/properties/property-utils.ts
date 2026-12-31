
import type { ExtraPayload } from "./property-extra";

// ---------- The options shown in dropdowns ----------

export const PROPERTY_TYPES = [
    "industrial",
    "commercial",
    "pg_coliving",
    "Luxury Residential",
    "Gated Community Villas",
    "Other",
];

// ---------- Types (the "shape" of our data) ----------

export interface Property {
    _id?: string;
    id?: string;
    name: string;
    location: string;
    type: string;
    units: number;
    occupied: number;
    rent: number;
    rating?: number;
    image?: string;
    floorPlanImage?: string;
    roomImages?: Record<string, string>;
    tags: string[];
    status: string;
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

export type BasePropertyPayload = Omit<Property, "_id" | "id">;
export type PropertyPayload = BasePropertyPayload & ExtraPayload;

// ---------- Form State ----------

export interface FormState {
    name: string;
    location: string;
    type: string;
    units: string;
    occupied: string;
    rent: string;
    image: string;
    tags: string;
    floorPlanImage: string;
    roomImages: Record<string, string>;
}

export type FormErrors = Partial<Record<keyof FormState, string>>;

export const EMPTY_FORM: FormState = {
    name: "",
    location: "",
    type: PROPERTY_TYPES[0],
    units: "",
    occupied: "0",
    rent: "",
    image: "",
    tags: "",
    floorPlanImage: "",
    roomImages: {},
};

// ---------- Small helpers ----------

export function getId(property: Property): string {
    return property._id ?? property.id ?? property.name;
}

export function isLocal(id: string): boolean {
    return id.startsWith("local-");
}

export function statusFor(units: number, occupied: number): string {
    const vacant = units - occupied;

    if (vacant <= 0) return "Fully Occupied";

    return `${vacant} Vacant`;
}

export function mergeResponse(
    base: object,
    response: unknown
): Record<string, unknown> {
    let data: unknown = {};

    if (response && typeof response === "object") {
        const answer = response as { data?: unknown };
        data = answer.data ?? response;
    }

    return {
        ...base,
        ...(typeof data === "object" && data !== null ? data : {}),
    };
}

export function getOccupancyPercent(property: Property): number {
    if (property.units <= 0) return 0;

    const percent = Math.round(
        (property.occupied / property.units) * 100
    );

    return Math.min(100, percent);
}

export function getStatus(
    property: Property
): "Fully Occupied" | "Has Vacancies" | "Vacant" {
    if (property.units <= 0 || property.occupied === 0) {
        return "Vacant";
    }

    if (property.occupied >= property.units) {
        return "Fully Occupied";
    }

    return "Has Vacancies";
}

export function formatRent(amount: number): string {
    if (amount >= 10000000) {
        return `₹${Number((amount / 10000000).toFixed(2))} Cr`;
    }

    if (amount >= 100000) {
        return `₹${Number((amount / 100000).toFixed(2))} L`;
    }

    return `₹${amount.toLocaleString("en-IN")}`;
}

// ---------- Portfolio statistics ----------

export function calculateTotals(items: Property[]) {
    const totalProperties = items.length;

    const totalUnits = items.reduce(
        (acc, p) => acc + p.units,
        0
    );

    const totalOccupied = items.reduce(
        (acc, p) => acc + p.occupied,
        0
    );

    const totalRent = items.reduce(
        (acc, p) => acc + p.rent,
        0
    );

    const occupancyRate =
        totalUnits > 0
            ? Math.round((totalOccupied / totalUnits) * 100)
            : 0;

    return {
        totalProperties,
        totalUnits,
        totalOccupied,
        totalRent,
        occupancyRate,
    };
}

// ---------- Local Storage ----------

export const PROPERTIES_STORAGE_KEY =
    "rental_management_actual_properties";

// ---------- Clean Property Data ----------

export function cleanProperty(data: unknown): Property {
    const raw = (data ?? {}) as Record<string, unknown>;

    const units = Number(raw.units ?? 0);
    const occupied = Number(raw.occupied ?? 0);

    const optionalNumber = (
        value: unknown
    ): number | undefined =>
        value == null ? undefined : Number(value);

    return {
        _id: raw._id ? String(raw._id) : undefined,

        id: raw.id ? String(raw.id) : undefined,

        name: String(raw.name ?? "Untitled Property"),

        location: String(raw.location ?? raw.address ?? ""),

        type: String(raw.type ?? "Other"),

        units,

        occupied,

        rent: Number(raw.rent ?? raw.monthlyRevenue ?? 0),

        rating:
            raw.rating != null
                ? Number(raw.rating)
                : undefined,

        image:
            typeof raw.image === "string" && raw.image
                ? raw.image
                : undefined,

        floorPlanImage:
            typeof raw.floorPlanImage === "string" &&
                raw.floorPlanImage
                ? raw.floorPlanImage
                : undefined,

        roomImages:
            raw.roomImages &&
                typeof raw.roomImages === "object"
                ? (raw.roomImages as Record<string, string>)
                : undefined,

        tags: Array.isArray(raw.tags)
            ? raw.tags.map(String)
            : [],

        status: statusFor(units, occupied),

        constructionYear: optionalNumber(raw.constructionYear),

        yearOfAge: optionalNumber(raw.yearOfAge),

        landmark:
            typeof raw.landmark === "string"
                ? raw.landmark
                : undefined,

        mapEmbedUrl:
            typeof raw.mapEmbedUrl === "string"
                ? raw.mapEmbedUrl
                : undefined,

        mapDirectionUrl:
            typeof raw.mapDirectionUrl === "string"
                ? raw.mapDirectionUrl
                : undefined,

        carpetArea: optionalNumber(raw.carpetArea),

        totalFloors: optionalNumber(raw.totalFloors),

        managerName:
            typeof raw.managerName === "string"
                ? raw.managerName
                : undefined,

        managerPhone:
            typeof raw.managerPhone === "string"
                ? raw.managerPhone
                : undefined,

        description:
            typeof raw.description === "string"
                ? raw.description
                : undefined,
    };
}

// ---------- Form Helpers ----------

export function toForm(property: Property): FormState {
    return {
        name: property.name,

        location: property.location,

        type: property.type,

        units: String(property.units),

        occupied: String(property.occupied),

        rent: String(property.rent),

        image: property.image ?? "",

        tags: property.tags.join(", "),

        floorPlanImage: property.floorPlanImage ?? "",

        roomImages: property.roomImages
            ? { ...property.roomImages }
            : {},
    };
}

export function validateForm(form: FormState): FormErrors {
    const errors: FormErrors = {};

    const units = Number(form.units);
    const occupied = Number(form.occupied);
    const rent = Number(form.rent);

    if (form.name.trim() === "") {
        errors.name = "Please enter the property name";
    }

    if (form.location.trim() === "") {
        errors.location = "Please enter the location";
    }

    if (form.type.trim() === "") {
        errors.type = "Please enter or select a property type";
    }

    if (!Number.isInteger(units) || units < 1) {
        errors.units = "Enter at least 1 unit";
    }

    if (!Number.isInteger(occupied) || occupied < 0) {
        errors.occupied = "Enter 0 or more";
    } else if (occupied > units) {
        errors.occupied = "Cannot be more than total units";
    }

    if (
        form.rent.trim() === "" ||
        Number.isNaN(rent) ||
        rent < 0
    ) {
        errors.rent = "Enter a valid rent amount";
    }

    const image = form.image.trim();

    if (
        image !== "" &&
        !image.startsWith("http://") &&
        !image.startsWith("https://") &&
        !image.startsWith("data:image/")
    ) {
        errors.image = "Must be a valid photo link or uploaded file";
    }

    return errors;
}

export function toPayload(
    form: FormState
): BasePropertyPayload {
    const units = Number(form.units);
    const occupied = Number(form.occupied);

    return {
        name: form.name.trim(),

        location: form.location.trim(),

        type: form.type,

        units,

        occupied,

        rent: Number(form.rent),

        image: form.image.trim() || undefined,

        floorPlanImage: form.floorPlanImage || undefined,

        roomImages: Object.values(form.roomImages).some(
            (value) => value
        )
            ? form.roomImages
            : undefined,

        status: statusFor(units, occupied),

        tags: form.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter((tag) => tag !== ""),
    };
}

// =====================================================
// GOOGLE MAPS HELPERS
// =====================================================

// Extract Google Maps / OpenStreetMap URL from iframe or URL

export function extractMapEmbedUrl(input: string): string {
    const value = input.trim();

    if (!value) return "";

    // Extract src from iframe HTML
    const srcMatch = value.match(/src=["']([^"']+)["']/i);

    const url = srcMatch
        ? srcMatch[1].trim()
        : value;

    // Allow only Google Maps and OpenStreetMap URLs
    const isAllowed =
        /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/i.test(url) ||
        /^https:\/\/maps\.google\.[a-z.]+\/maps/i.test(url) ||
        /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html/i.test(url);

    return isAllowed ? url : "";
}

// Generate fallback Google Maps embed URL using location

export function buildFallbackEmbedUrl(
    location: string,
    landmark?: string
): string {
    const q = [location, landmark]
        .filter(Boolean)
        .join(", ")
        .trim();

    if (!q) return "";

    return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`;
}

// Generate Google Maps Directions URL

export function buildDirectionsUrl(
    location: string,
    landmark?: string,
    customUrl?: string,
): string {
    if (
        customUrl &&
        /^https?:\/\//i.test(customUrl.trim())
    ) {
        return customUrl.trim();
    }

    const q = [location, landmark]
        .filter(Boolean)
        .join(", ")
        .trim();

    if (!q) return "";

    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}
