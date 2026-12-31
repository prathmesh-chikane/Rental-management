/* eslint-disable @next/next/no-img-element */
"use client";
// SaaS-style home picker: stats -> filters -> floor tabs -> unit cards -> unit detail with booking card.
// Place at: components/ExploreSection.tsx
// Usage unchanged:
//   <ExploreSection property={selectedProperty} onRegisterAction={(unitId, propertyName) => { ... }} />

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Building2,
  Car,
  Check,
  ChevronRight,
  Compass,
  Dumbbell,
  ExternalLink,
  MapPin,
  Maximize2,
  Navigation,
  ShieldCheck,
  Trees,
  Waves,
  Wifi,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { Inter } from "next/font/google";
import gsap from "gsap";
import { resolveImageUrl } from "@/lib/image-url";
import {
  buildDirectionsUrl,
  buildFallbackEmbedUrl,
  extractMapEmbedUrl,
} from "@/app/(admin)/properties/map-utils";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export type ExploreProperty = {
  _id?: string;
  name: string;
  location?: string;
  type?: string;
  rent?: number;
  units?: number;
  totalFloors?: number;
  image?: string;
  floorPlanImage?: string;
  tags?: string[];
  carpetArea?: number | string; // property-level "Avg. Carpet Area" saved by the admin form
  constructionYear?: number;
  yearOfAge?: number;
  landmark?: string;
  mapEmbedUrl?: string;
  mapDirectionUrl?: string;
  managerName?: string;
  managerPhone?: string;
  description?: string;
  roomImages?: {
    living?: string;
    kitchen?: string;
    bath?: string;
    bedroom?: string;
    balcony?: string;
  };
};

type Status = "available" | "reserved" | "occupied";

type Unit = {
  id: string;
  floor: number;
  index: number;
  status: Status;
  rent: number;
  type: string;
  carpet?: number;
  builtUpArea?: number;
  superBuiltUpArea?: number;
  balconyArea?: number;
  deposit?: number;
  maintenance?: number;
  rentFrequency?: string;
  availableFrom?: string;
  facing?: string;
  floorLabel?: string;
  viewType?: string;
  furnishingStatus?: string;
  furnishings?: string[];
  amenities?: string[];
  parkingSlots?: number;
  parkingType?: string;
  bedrooms?: number;
  bathrooms?: number;
  balconies?: number;
  floorPlanImage?: string;
  roomImages?: {
    living?: string;
    kitchen?: string;
    bedroom?: string;
    bathroom?: string;
    bath?: string;
    balcony?: string;
  };
  description?: string;
};

type ApiUnit = {
  unitNumber?: string;
  floor?: number;
  status?: string;
  tenantId?: string | null;
  rentAmount?: number;
  depositAmount?: number;
  maintenanceCharges?: number;
  type?: string | { label?: string };
  carpetArea?: number | string;
  builtUpArea?: number | string;
  superBuiltUpArea?: number | string;
  balconyArea?: number | string;
  rentFrequency?: string;
  availableFrom?: string;
  carpet_area?: number | string;
  area?: number | string;
  areaSqFt?: number | string;
  sqft?: number | string;
  facing?: string;
  floorLabel?: string;
  viewType?: string;
  furnishingStatus?: string;
  furnishings?: string[];
  amenities?: string[];
  parkingSlots?: number;
  parkingType?: string;
  bedrooms?: number;
  bathrooms?: number;
  balconies?: number;
  floorPlanImage?: string;
  roomImages?: Unit["roomImages"];
  description?: string;
};

const unitIdFor = (floor: number, index: number) =>
  `${floor}${String(index + 1).padStart(2, "0")}`;

const STATUS: Record<
  Status,
  { label: string; text: string; bg: string; dot: string }
> = {
  available: {
    label: "Available",
    text: "text-emerald-700",
    bg: "bg-emerald-50 ring-emerald-600/20",
    dot: "bg-emerald-500",
  },
  reserved: {
    label: "Reserved",
    text: "text-amber-700",
    bg: "bg-amber-50 ring-amber-600/20",
    dot: "bg-amber-500",
  },
  occupied: {
    label: "Occupied",
    text: "text-slate-600",
    bg: "bg-slate-100 ring-slate-500/20",
    dot: "bg-slate-400",
  },
};

const formatRent = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const rentText = (n: number) => (n > 0 ? formatRent(n) : "On request");
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const LIGHT_STOPS = [
  { at: 0, color: [255, 205, 140], alpha: 0.22 },
  { at: 35, color: [255, 255, 255], alpha: 0 },
  { at: 70, color: [255, 130, 50], alpha: 0.3 },
  { at: 100, color: [8, 16, 44], alpha: 0.62 },
];

function lightFor(value: number) {
  let i = 0;
  while (i < LIGHT_STOPS.length - 2 && value > LIGHT_STOPS[i + 1].at) i++;
  const from = LIGHT_STOPS[i];
  const to = LIGHT_STOPS[i + 1];
  const t = (value - from.at) / (to.at - from.at);
  const [r, g, b] = from.color.map((c, k) =>
    Math.round(mix(c, to.color[k], t)),
  );
  return `rgba(${r}, ${g}, ${b}, ${mix(from.alpha, to.alpha, t).toFixed(3)})`;
}

function timeFor(value: number) {
  const minutes = Math.round((6 * 60 + (value / 100) * 16 * 60) / 15) * 15;
  const h24 = Math.floor(minutes / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(minutes % 60).padStart(2, "0")} ${h24 < 12 ? "am" : "pm"}`;
}

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";
const CARD = "rounded-xl border border-slate-200 bg-white shadow-sm";

function Badge({ status }: { status: Status }) {
  const s = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${s.bg} ${s.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

/* Illustrated building, shown when a property has no photo. Windows follow real unit status. */
const T = { left: 96, right: 264, top: 92, height: 528 };
const T_BOTTOM = T.top + T.height;
const WINDOW_FILL: Record<Status, string> = {
  available: "#FCD34D",
  reserved: "#A5B4FC",
  occupied: "#1E293B",
};

function Tower({
  name,
  floors,
  perFloor,
  statusAt,
  selectedFloor,
  hoveredFloor,
  onSelectFloor,
  onHoverFloor,
}: {
  name: string;
  floors: number;
  perFloor: number;
  statusAt: (floor: number, index: number) => Status | undefined;
  selectedFloor: number;
  hoveredFloor: number | null;
  onSelectFloor: (floor: number) => void;
  onHoverFloor: (floor: number | null) => void;
}) {
  const floorH = T.height / floors;
  const unitW = (T.right - T.left) / perFloor;
  return (
    <svg
      viewBox="0 0 360 700"
      className="h-full w-full"
      role="img"
      aria-label={`Illustration of ${name} with ${floors} floors`}
    >
      <rect x="0" y={T_BOTTOM + 34} width="360" height="80" fill="#E2E8F0" />
      <g fill="#E2E8F0">
        <rect x="6" y="470" width="40" height="170" />
        <rect x="50" y="520" width="34" height="120" />
        <rect x="278" y="440" width="36" height="200" />
        <rect x="318" y="500" width="36" height="140" />
      </g>
      <rect x={T.left + 60} y={T.top - 34} width="48" height="34" fill="#334155" />
      <rect x={T.left + 80} y={T.top - 58} width="8" height="24" fill="#4F46E5" />
      <rect
        x={T.left - 6}
        y={T.top - 8}
        width={T.right - T.left + 12}
        height="8"
        fill="#475569"
      />
      <rect
        x={T.left}
        y={T.top}
        width={T.right - T.left}
        height={T.height}
        fill="#334155"
      />
      <rect
        x={T.left - 14}
        y={T_BOTTOM}
        width={T.right - T.left + 28}
        height="36"
        fill="#1E293B"
      />
      {Array.from({ length: floors }, (_, i) => floors - i).map((floor) => {
        const y = T.top + (floors - floor) * floorH;
        const on = selectedFloor === floor;
        const hov = hoveredFloor === floor;
        return (
          <g key={floor} className="tower-floor">
            {Array.from({ length: perFloor }, (_, i) => {
              const status = statusAt(floor, i);
              const fill = status ? WINDOW_FILL[status] : "#475569";
              const x = T.left + i * unitW;
              return (
                <g key={i}>
                  <rect
                    x={x + unitW * 0.12}
                    y={y + floorH * 0.2}
                    width={unitW * 0.31}
                    height={floorH * 0.55}
                    rx="1"
                    fill={fill}
                  />
                  <rect
                    x={x + unitW * 0.55}
                    y={y + floorH * 0.2}
                    width={unitW * 0.31}
                    height={floorH * 0.55}
                    rx="1"
                    fill={fill}
                  />
                </g>
              );
            })}
            <rect
              x={T.left - 4}
              y={y + floorH - 5}
              width={T.right - T.left + 8}
              height="4"
              fill="#475569"
            />
            <rect
              x={T.left - 8}
              y={y}
              width={T.right - T.left + 16}
              height={floorH}
              fill="#4F46E5"
              fillOpacity={on ? 0.4 : hov ? 0.22 : 0}
              stroke="#FFFFFF"
              strokeOpacity={on ? 0.9 : hov ? 0.5 : 0}
              strokeWidth="1.5"
              style={{ transition: "fill-opacity 0.2s, stroke-opacity 0.2s" }}
            />
            <text
              x={T.left - 16}
              y={y + floorH / 2 + 4}
              textAnchor="end"
              fontSize="12"
              fontWeight="700"
              fill="#0F172A"
              opacity={on || hov ? 1 : 0}
              style={{ transition: "opacity 0.2s" }}
            >
              {floor}
            </text>
            <rect
              x={T.left - 30}
              y={y}
              width={T.right - T.left + 60}
              height={floorH}
              fill="transparent"
              className="cursor-pointer"
              onClick={() => onSelectFloor(floor)}
              onMouseEnter={() => onHoverFloor(floor)}
              onMouseLeave={() => onHoverFloor(null)}
            />
          </g>
        );
      })}
    </svg>
  );
}

function amenityIcon(tag: string) {
  const t = tag.toLowerCase();
  if (t.includes("pool") || t.includes("swim")) return Waves;
  if (t.includes("gym") || t.includes("fit")) return Dumbbell;
  if (t.includes("park") || t.includes("car")) return Car;
  if (t.includes("lift") || t.includes("elev")) return ArrowUpDown;
  if (t.includes("secur") || t.includes("cctv")) return ShieldCheck;
  if (t.includes("wifi") || t.includes("net")) return Wifi;
  if (t.includes("lib") || t.includes("book")) return BookOpen;
  if (t.includes("garden") || t.includes("play")) return Trees;
  return Check;
}

type Sort = "unit" | "rent-asc" | "rent-desc";

export default function ExploreSection({
  property,
  onRegisterAction,
}: {
  property: ExploreProperty | null;
  onRegisterAction: (unitId: string, propertyName: string | null) => void;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [isSectionVisible, setIsSectionVisible] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const observer = new IntersectionObserver(([entry]) => {
      setIsSectionVisible(entry.isIntersecting);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const imageSrc = resolveImageUrl(property?.image) ?? null;
  const buildingName = property?.name ?? "";
  const buildingLocation = property?.location || "Location not specified";
  const listedRent = property?.rent ?? null;

  // Carpet area priority: the unit's own value, then the property's saved average.
  const propertyCarpet =
    Number(property?.carpetArea) > 0 ? Number(property?.carpetArea) : undefined;
  const carpetOf = (u: Unit) => u.carpet ?? propertyCarpet;
  const isAvgCarpet = (u: Unit) =>
    u.carpet === undefined && propertyCarpet !== undefined;
  const areaText = (u: Unit) =>
    carpetOf(u)
      ? `${carpetOf(u)} sq ft${isAvgCarpet(u) ? " (avg.)" : ""}`
      : "—";

  const [backendUnits, setBackendUnits] = useState<Unit[] | null>(null);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [unitsError, setUnitsError] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  useEffect(() => {
    if (!property?._id) {
      void Promise.resolve().then(() => {
        setBackendUnits(null);
        setUnitsLoading(false);
      });
      return;
    }
    void Promise.resolve().then(() => {
      setUnitsLoading(true);
      setUnitsError(false);
    });
    api
      .get<ApiUnit[]>(`/properties/${property._id}/units`)
      .then((data) => {
        if (!Array.isArray(data) || data.length === 0) {
          setBackendUnits(null);
          return;
        }
        setBackendUnits(
          data.map((u, idx) => {
            const raw = (u.status || "available").toLowerCase();
            const status: Status =
              raw === "occupied" && u.tenantId
                ? "occupied"
                : raw === "reserved"
                  ? "reserved"
                  : "available";
            // `type` must end up as text: React cannot render an object.
            const typeLabel =
              typeof u.type === "string" ? u.type : u.type?.label;
            return {
              id: u.unitNumber || unitIdFor(u.floor || 1, idx),
              floor: u.floor && u.floor > 0 ? u.floor : 1,
              index: idx,
              carpet: [u.carpetArea, u.carpet_area, u.area, u.areaSqFt, u.sqft]
                .map(Number)
                .find((n) => n > 0),
              builtUpArea:
                Number(u.builtUpArea) > 0 ? Number(u.builtUpArea) : undefined,
              superBuiltUpArea:
                Number(u.superBuiltUpArea) > 0
                  ? Number(u.superBuiltUpArea)
                  : undefined,
              balconyArea:
                Number(u.balconyArea) > 0 ? Number(u.balconyArea) : undefined,
              rentFrequency: u.rentFrequency,
              availableFrom:
                typeof u.availableFrom === "string" && u.availableFrom
                  ? u.availableFrom.slice(0, 10)
                  : undefined,
              status,
              rent:
                u.rentAmount && u.rentAmount > 0
                  ? u.rentAmount
                  : (listedRent ?? 0),
              type: typeLabel || (u.bedrooms ? `${u.bedrooms} BHK` : "Home"),
              deposit: u.depositAmount,
              maintenance: u.maintenanceCharges,
              facing: u.facing,
              floorLabel: u.floorLabel,
              viewType: u.viewType,
              furnishingStatus: u.furnishingStatus,
              furnishings: Array.isArray(u.furnishings) ? u.furnishings : [],
              amenities: Array.isArray(u.amenities) ? u.amenities : [],
              parkingSlots: u.parkingSlots,
              parkingType: u.parkingType,
              bedrooms: u.bedrooms,
              bathrooms: u.bathrooms,
              balconies: u.balconies,
              floorPlanImage: u.floorPlanImage,
              roomImages: u.roomImages,
              description: u.description,
            };
          }),
        );
      })
      .catch(() => {
        setBackendUnits(null);
        setUnitsError(true);
      })
      .finally(() => setUnitsLoading(false));
  }, [property?._id, listedRent]);

  const allUnits = useMemo(
    () => (unitsLoading ? [] : (backendUnits ?? [])),
    [unitsLoading, backendUnits],
  );

  const floorCount = Math.max(
    property?.totalFloors ?? 0,
    ...allUnits.map((u) => u.floor),
    1,
  );
  const perFloor = Math.max(
    1,
    ...Array.from(
      { length: floorCount },
      (_, i) => allUnits.filter((u) => u.floor === i + 1).length,
    ),
  );

  // backend मधील सर्व units पैकी minimum rent calculate करणे.
  const rents = allUnits.map((u) => u.rent).filter((r) => r > 0);
  const startingRent = rents.length ? Math.min(...rents) : null;

  const [pickedFloor, setPickedFloor] = useState<number>(1);
  const floor = Math.min(pickedFloor, floorCount);

  const [unitId, setUnitId] = useState<string | null>(null);
  const [hoveredFloor, setHoveredFloor] = useState<number | null>(null);
  const [roomPhoto, setRoomPhoto] = useState(0);
  const [light, setLight] = useState(35);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [bhk, setBhk] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("unit");

  const unitsOn = (f: number) => allUnits.filter((u) => u.floor === f);
  const freeOn = (f: number) =>
    unitsOn(f).filter((u) => u.status === "available").length;
  const statusAt = (f: number, i: number) => unitsOn(f)[i]?.status;

  const floorsAsc = useMemo(
    () => Array.from({ length: floorCount }, (_, i) => i + 1),
    [floorCount],
  );
  const bhkOptions = useMemo(
    () => Array.from(new Set(allUnits.map((u) => u.type))).sort(),
    [allUnits],
  );

  const floorUnits = useMemo(() => {
    const list = allUnits.filter(
      (u) =>
        u.floor === floor &&
        (!onlyAvailable || u.status === "available") &&
        (bhk === "all" || u.type === bhk),
    );
    if (sort === "rent-asc") list.sort((a, b) => a.rent - b.rent);
    if (sort === "rent-desc") list.sort((a, b) => b.rent - a.rent);
    return list;
  }, [allUnits, floor, onlyAvailable, bhk, sort]);

  const counts = useMemo(() => {
    const c = { available: 0, reserved: 0, occupied: 0 };
    allUnits.forEach((u) => c[u.status]++);
    return c;
  }, [allUnits]);

  const selectedUnit = useMemo(
    () => allUnits.find((u) => u.id === unitId) ?? null,
    [allUnits, unitId],
  );

  const compareUnits = useMemo(
    () =>
      compareIds
        .map((id) => allUnits.find((u) => u.id === id))
        .filter((u): u is Unit => Boolean(u)),
    [compareIds, allUnits],
  );
  const minCompareRent = Math.min(
    ...compareUnits.map((u) => u.rent).filter((r) => r > 0),
  );
  const toggleCompare = (id: string) =>
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= 3
          ? prev
          : [...prev, id],
    );

  const rooms = useMemo(() => {
    const r = selectedUnit?.roomImages;
    const p = property?.roomImages;
    const roomPhotos = [
      {
        label: "Living room",
        src: resolveImageUrl(r?.living) ?? resolveImageUrl(p?.living),
      },
      {
        label: "Kitchen",
        src: resolveImageUrl(r?.kitchen) ?? resolveImageUrl(p?.kitchen),
      },
      {
        label: "Bathroom",
        src:
          resolveImageUrl(r?.bathroom || r?.bath) ?? resolveImageUrl(p?.bath),
      },
      {
        label: "Bedroom",
        src: resolveImageUrl(r?.bedroom) ?? resolveImageUrl(p?.bedroom),
      },
      {
        label: "Balcony",
        src: resolveImageUrl(r?.balcony) ?? resolveImageUrl(p?.balcony),
      },
      { label: "Building", src: resolveImageUrl(property?.image) },
    ].filter((item): item is { label: string; src: string } =>
      Boolean(item.src),
    );
    return { list: roomPhotos };
  }, [property, selectedUnit]);

  const scrollToSection = () =>
    sectionRef.current?.scrollIntoView({ behavior: "smooth" });
  const openUnit = (unit: Unit) => {
    setUnitId(unit.id);
    setRoomPhoto(0);
    setLight(35);
    scrollToSection();
  };
  const backToBuilding = () => {
    setUnitId(null);
    scrollToSection();
  };

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;
    const targets = root.querySelectorAll(".tower-floor");
    if (targets.length === 0) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.from(targets, {
          opacity: 0,
          y: 14,
          duration: 0.5,
          ease: "power2.out",
          stagger: { each: 0.05, from: "end" },
        });
      }, root);
      return () => ctx.revert();
    });
    return () => mm.revert();
  }, []);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root || unitId) return;
    const targets = root.querySelectorAll(".unit-card");
    if (targets.length === 0) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.from(targets, {
          opacity: 0,
          y: 10,
          duration: 0.3,
          stagger: 0.04,
          ease: "power2.out",
        });
      }, root);
      return () => ctx.revert();
    });
    return () => mm.revert();
  }, [floor, unitId, onlyAvailable, bhk, sort]);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root || !unitId) return;
    const targets = root.querySelectorAll(".unit-detail");
    if (targets.length === 0) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.from(targets, {
          opacity: 0,
          y: 12,
          duration: 0.45,
          stagger: 0.05,
          ease: "power3.out",
        });
      }, root);
      return () => ctx.revert();
    });
    return () => mm.revert();
  }, [unitId]);

  const registerButton = selectedUnit &&
    selectedUnit.status === "available" && (
      <button
        type="button"
        onClick={() =>
          onRegisterAction(selectedUnit.id, property?.name ?? null)
        }
        className={`w-full rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 ${FOCUS}`}
      >
        Register for {selectedUnit.id}
      </button>
    );

  const segment = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition ${FOCUS} ${active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`;

  // Unit card वर: आधी property चा photo, नसेल तर पहिला room photo
  const cardImage = imageSrc ?? rooms.list[0]?.src;
  const activePhoto = rooms.list[roomPhoto] ?? rooms.list[0];

  return (
    <section
      ref={sectionRef}
      id="explore"
      className={`${inter.className} scroll-mt-16 border-y border-slate-200/80 bg-[#FAFAFB] py-12 text-slate-900 antialiased lg:py-16`}
    >
      <style jsx global>{`
        .tower-floor {
          cursor: pointer;
        }
        .tower-floor rect[fill="transparent"] {
          cursor: pointer;
        }
        @media (prefers-reduced-motion: reduce) {
          #explore *,
          #explore *::before,
          #explore *::after {
            transition-duration: 0.01ms !important;
            animation-duration: 0.01ms !important;
          }
        }
      `}</style>
      {!property ? (
        <p className="px-4 text-center text-sm text-slate-500">
          Select a property to see its homes.
        </p>
      ) : selectedUnit === null ? (
        /* ================= LIST VIEW ================= */
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <header className="flex flex-col gap-4 border-b border-slate-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <a
                href="#properties"
                className={`inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-500 transition hover:text-indigo-600 ${FOCUS}`}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                All properties
              </a>
              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                  {buildingName}
                </h2>
                {property.type && (
                  <span className="inline-flex items-center rounded-md border border-indigo-200/70 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                    {property.type}
                  </span>
                )}
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500">
                <MapPin
                  className="h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                {buildingLocation}
              </p>
            </div>
            {startingRent !== null && (
              <div className="shrink-0 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Starting rent
                </p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-slate-900">
                  {formatRent(startingRent)}
                  <span className="text-xs font-normal text-slate-500">
                    {" "}
                    / month
                  </span>
                </p>
              </div>
            )}
          </header>

          {/* Stat cards */}
          <dl className="mt-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {[
              {
                label: "Total homes",
                value: allUnits.length,
                tone: "text-slate-900",
                dot: "bg-indigo-500",
              },
              {
                label: "Available",
                value: counts.available,
                tone: "text-emerald-600",
                dot: "bg-emerald-500",
              },
              {
                label: "Reserved",
                value: counts.reserved,
                tone: "text-amber-600",
                dot: "bg-amber-500",
              },
              {
                label: "Occupied",
                value: counts.occupied,
                tone: "text-slate-600",
                dot: "bg-slate-400",
              },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs transition hover:border-slate-300/80"
              >
                <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${s.dot}`}
                    aria-hidden="true"
                  />
                  {s.label}
                </dt>
                <dd
                  className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${s.tone}`}
                >
                  {unitsLoading ? (
                    <span
                      className="mt-1 block h-7 w-12 animate-pulse rounded-md bg-slate-200/70 motion-reduce:animate-none"
                      aria-label="Loading"
                    />
                  ) : (
                    s.value
                  )}
                </dd>
              </div>
            ))}
          </dl>

          {/* Property Details & Amenities */}
          {(property.description ||
            property.type ||
            property.landmark ||
            property.constructionYear ||
            property.yearOfAge != null ||
            property.managerName ||
            property.managerPhone ||
            property.totalFloors ||
            property.mapEmbedUrl ||
            property.mapDirectionUrl ||
            property.location ||
            (property.tags && property.tags.length > 0)) && (
              <div
                className={`${CARD} mt-4 overflow-hidden border border-slate-200 bg-white`}
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Property Overview
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Property information and available facilities
                    </p>
                  </div>

                  {property.type && (
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                      {property.type}
                    </span>
                  )}
                </div>

                <div className="space-y-5 p-5">
                  {/* Description and Contact */}
                  <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
                    <div className="space-y-2">
                      {property.description && (
                        <>
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            About Property
                          </p>

                          <p className="max-w-3xl text-sm leading-7 text-slate-600">
                            {property.description}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Property Contact */}
                    {(property.managerName || property.managerPhone) && (
                      <div className="min-w-[220px] rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Property Contact
                        </p>

                        {property.managerName && (
                          <p className="text-sm font-semibold text-slate-900">
                            {property.managerName}
                          </p>
                        )}

                        {property.managerPhone && (
                          <p className="mt-1 text-sm text-slate-600">
                            {property.managerPhone}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Property Details */}
                  {(property.landmark ||
                    property.constructionYear ||
                    property.yearOfAge != null ||
                    property.totalFloors) && (
                      <div>
                        <div className="mb-3">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Property Details
                          </h4>
                        </div>

                        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {[
                            {
                              term: "Landmark",
                              value: property.landmark,
                            },
                            {
                              term: "Built Year",
                              value: property.constructionYear,
                            },
                            {
                              term: "Total Floors",
                              value: property.totalFloors,
                            },
                            {
                              term: "Year of Age",
                              value:
                                property.yearOfAge != null
                                  ? `${property.yearOfAge} yrs`
                                  : undefined,
                            },
                          ]
                            .filter((row) => Boolean(row.value))
                            .map((row) => (
                              <div
                                key={row.term}
                                className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3 transition-colors hover:bg-slate-100"
                              >
                                <dt className="text-xs font-medium text-slate-500">
                                  {row.term}
                                </dt>

                                <dd className="mt-1.5 break-words text-sm font-semibold text-slate-900">
                                  {row.value}
                                </dd>
                              </div>
                            ))}
                        </dl>
                      </div>
                    )}

                  {/* Amenities */}
                  {property.tags && property.tags.length > 0 && (
                    <div>
                      <div className="mb-3">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Amenities & Facilities
                        </h4>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {property.tags.map((tag) => {
                          const Icon = amenityIcon(tag);

                          return (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-all hover:border-indigo-200 hover:bg-indigo-50"
                            >
                              <Icon
                                className="h-4 w-4 text-indigo-600"
                                aria-hidden="true"
                              />

                              {tag}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Location & Map (Free Embed + Get Directions) */}
                  {(property.mapEmbedUrl || property.location) && (() => {
                    const safeEmbedUrl =
                      extractMapEmbedUrl(property.mapEmbedUrl ?? "") ||
                      buildFallbackEmbedUrl(
                        property.location ?? "",
                        property.landmark,
                      );
                    const directionsUrl = buildDirectionsUrl(
                      property.location ?? "",
                      property.landmark,
                      property.mapDirectionUrl,
                    );
                    if (!safeEmbedUrl && !directionsUrl) return null;
                    return (
                      <div>
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                            <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                            Location & Map
                          </h4>

                          {directionsUrl && (
                            <a
                              href={directionsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              Get Directions
                              <ExternalLink className="h-3 w-3 opacity-80" />
                            </a>
                          )}
                        </div>

                        {safeEmbedUrl && (
                          <div className="h-64 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                            <iframe
                              title={`${property.name} location map`}
                              src={safeEmbedUrl}
                              className="h-full w-full border-0"
                              loading="lazy"
                              referrerPolicy="no-referrer-when-downgrade"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

          <div className="mt-8 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
            {/* Building card */}
            <aside className={`${CARD} p-4 lg:sticky lg:top-24 lg:self-start`}>
              <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                <Building2
                  className="h-4 w-4 text-indigo-600"
                  aria-hidden="true"
                />
                Building view
              </div>
              <div className="h-[360px] overflow-hidden rounded-lg bg-slate-100 lg:h-[460px]">
                {imageSrc ? (
                  <img
                    src={imageSrc}
                    alt={`${buildingName} building`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Tower
                    name={buildingName}
                    floors={floorCount}
                    perFloor={perFloor}
                    statusAt={statusAt}
                    selectedFloor={floor}
                    hoveredFloor={hoveredFloor}
                    onSelectFloor={setPickedFloor}
                    onHoverFloor={setHoveredFloor}
                  />
                )}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {imageSrc
                  ? `Photo of ${buildingName}.`
                  : "No photo added yet. Illustrated building shown. Click a floor to select it."}
              </p>
            </aside>

            {/* Main panel */}
            <div className="min-w-0">
              {unitsError && (
                <div
                  role="alert"
                  className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
                >
                  <p>We could not load availability for this property.</p>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className={`shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold ${FOCUS}`}
                  >
                    Reload
                  </button>
                </div>
              )}

              {showCompare && compareUnits.length > 1 && (
                <div className={`${CARD} mb-4 overflow-x-auto`}>
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <h3 className="text-sm font-semibold">Compare homes</h3>
                    <button
                      type="button"
                      onClick={() => setShowCompare(false)}
                      className={`text-sm font-medium text-slate-600 hover:text-slate-900 ${FOCUS}`}
                    >
                      Close
                    </button>
                  </div>
                  <table className="w-full min-w-[480px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="w-32 p-3" />
                        {compareUnits.map((u) => (
                          <th
                            key={u.id}
                            scope="col"
                            className="p-3 text-left font-semibold"
                          >
                            Home {u.id}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[
                        {
                          label: "Rent",
                          get: (u: Unit) =>
                            u.rent > 0
                              ? `${formatRent(u.rent)} / month`
                              : "On request",
                          best: true,
                        },
                        { label: "Type", get: (u: Unit) => u.type },
                        { label: "Floor", get: (u: Unit) => String(u.floor) },
                        { label: "Carpet area", get: areaText },
                        { label: "Facing", get: (u: Unit) => u.facing || "—" },
                        {
                          label: "Status",
                          get: (u: Unit) => STATUS[u.status].label,
                        },
                      ].map((row) => (
                        <tr key={row.label}>
                          <th
                            scope="row"
                            className="p-3 text-left font-normal text-slate-500"
                          >
                            {row.label}
                          </th>
                          {compareUnits.map((u) => (
                            <td
                              key={u.id}
                              className={`p-3 font-medium ${row.best && u.rent === minCompareRent ? "text-emerald-700" : ""}`}
                            >
                              {row.get(u)}
                              {row.best && u.rent === minCompareRent && (
                                <span className="ml-2 text-xs font-normal">
                                  Lowest
                                </span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr>
                        <td className="p-3" />
                        {compareUnits.map((u) => (
                          <td key={u.id} className="p-3">
                            <button
                              type="button"
                              disabled={u.status === "occupied"}
                              onClick={() => openUnit(u)}
                              className={`rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:border-indigo-600 hover:text-indigo-600 disabled:cursor-not-allowed disabled:text-slate-400 ${FOCUS}`}
                            >
                              View details
                            </button>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {compareIds.length > 0 && (
                <div className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full border border-slate-200 bg-white px-4 py-2 shadow-lg">
                  <span className="text-sm">
                    {compareIds.length} of 3 selected
                  </span>
                  <button
                    type="button"
                    disabled={compareIds.length < 2}
                    onClick={() => {
                      setShowCompare(true);
                      scrollToSection();
                    }}
                    className={`rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 ${FOCUS}`}
                  >
                    Compare
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareIds([]);
                      setShowCompare(false);
                    }}
                    className={`text-sm font-medium text-slate-600 hover:text-slate-900 ${FOCUS}`}
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Toolbar */}
              <div className={`${CARD} p-4`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    className="inline-flex rounded-lg bg-slate-100 p-1"
                    role="group"
                    aria-label="Availability filter"
                  >
                    <button
                      type="button"
                      onClick={() => setOnlyAvailable(false)}
                      aria-pressed={!onlyAvailable}
                      className={segment(!onlyAvailable)}
                    >
                      All homes
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyAvailable(true)}
                      aria-pressed={onlyAvailable}
                      className={segment(onlyAvailable)}
                    >
                      Available
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex rounded-lg bg-slate-100 p-1"
                      role="group"
                      aria-label="Home type filter"
                    >
                      <button
                        type="button"
                        onClick={() => setBhk("all")}
                        aria-pressed={bhk === "all"}
                        className={segment(bhk === "all")}
                      >
                        Any
                      </button>
                      {bhkOptions.map((o) => (
                        <button
                          key={o}
                          type="button"
                          onClick={() => setBhk(o)}
                          aria-pressed={bhk === o}
                          className={segment(bhk === o)}
                        >
                          {o}
                        </button>
                      ))}
                    </div>
                    <label className="sr-only" htmlFor="sort">
                      Sort homes
                    </label>
                    <select
                      id="sort"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as Sort)}
                      className={`rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 ${FOCUS}`}
                    >
                      <option value="unit">Sort: Home number</option>
                      <option value="rent-asc">Sort: Rent, low to high</option>
                      <option value="rent-desc">Sort: Rent, high to low</option>
                    </select>
                  </div>
                </div>

                {/* Floor tabs */}
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className="mb-2 text-xs font-medium text-slate-500">
                    Floor
                  </p>
                  <div
                    className="flex gap-2 overflow-x-auto pb-1"
                    role="group"
                    aria-label="Floors"
                  >
                    {floorsAsc.map((f) => {
                      const active = f === floor;
                      const free = freeOn(f);
                      return (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setPickedFloor(f)}
                          onMouseEnter={() => setHoveredFloor(f)}
                          onMouseLeave={() => setHoveredFloor(null)}
                          aria-pressed={active}
                          aria-label={`Floor ${f}, ${free} of ${unitsOn(f).length} available`}
                          className={`relative h-10 min-w-10 shrink-0 rounded-lg border px-3 text-sm font-medium transition ${FOCUS} ${active
                            ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                        >
                          {f}
                          {free > 0 && (
                            <span
                              className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-300" : "bg-emerald-500"}`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-baseline justify-between">
                <h3 className="text-lg font-semibold">Floor {floor}</h3>
                <p className="text-sm text-slate-500">
                  {freeOn(floor)} of {unitsOn(floor).length} available
                </p>
              </div>

              {/* Unit cards */}
              <ul
                className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2"
                aria-busy={unitsLoading}
              >
                {unitsLoading &&
                  [0, 1, 2, 3].map((i) => (
                    <li
                      key={`sk${i}`}
                      aria-hidden="true"
                      className={`${CARD} animate-pulse overflow-hidden motion-reduce:animate-none`}
                    >
                      <div className="aspect-[16/9] bg-slate-100" />
                      <div className="space-y-3 p-4">
                        <div className="h-4 w-1/2 rounded bg-slate-200" />
                        <div className="h-3 w-1/3 rounded bg-slate-100" />
                        <div className="h-9 rounded-lg bg-slate-100" />
                      </div>
                    </li>
                  ))}
                {floorUnits.map((unit) => {
                  const occupied = unit.status === "occupied";
                  return (
                    <li key={unit.id} className="unit-card">
                      <article
                        className={`${CARD} group overflow-hidden transition ${occupied ? "opacity-70" : "hover:-translate-y-0.5 hover:shadow-md"}`}
                      >
                        <div className="relative aspect-[16/9] bg-slate-100">
                          {cardImage && (
                            <img
                              src={cardImage}
                              alt=""
                              loading="lazy"
                              className={`h-full w-full object-cover ${occupied ? "grayscale" : ""}`}
                            />
                          )}
                          <div className="absolute left-3 top-3">
                            <Badge status={unit.status} />
                          </div>
                          {!occupied && (
                            <label className="absolute right-3 top-3 flex cursor-pointer items-center gap-1.5 rounded-md bg-white/90 px-2 py-1 text-xs font-medium shadow-sm">
                              <input
                                type="checkbox"
                                className="accent-indigo-600"
                                checked={compareIds.includes(unit.id)}
                                disabled={
                                  !compareIds.includes(unit.id) &&
                                  compareIds.length >= 3
                                }
                                onChange={() => toggleCompare(unit.id)}
                              />
                              Compare
                            </label>
                          )}
                        </div>
                        <div className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h4 className="text-base font-semibold">
                                Home {unit.id}
                              </h4>
                              <p className="text-sm text-slate-500">
                                {unit.type}
                              </p>
                            </div>
                            <p className="text-right">
                              <span className="block text-lg font-semibold">
                                {rentText(unit.rent)}
                              </span>
                              {unit.rent > 0 && (
                                <span className="block text-xs text-slate-500">
                                  per month
                                </span>
                              )}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center gap-4 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <Maximize2
                                className="h-4 w-4 text-slate-400"
                                aria-hidden="true"
                              />
                              {areaText(unit)}
                            </span>
                            {unit.facing && (
                              <span className="inline-flex items-center gap-1.5">
                                <Compass
                                  className="h-4 w-4 text-slate-400"
                                  aria-hidden="true"
                                />
                                {unit.facing}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={occupied}
                            onClick={() => openUnit(unit)}
                            className={`mt-4 flex w-full items-center justify-center gap-1 rounded-lg border px-4 py-2 text-sm font-semibold transition ${FOCUS} ${occupied
                              ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
                              : "border-slate-200 bg-white text-slate-900 hover:border-indigo-600 hover:text-indigo-600"
                              }`}
                          >
                            {occupied ? "Not available" : "View details"}
                            {!occupied && (
                              <ChevronRight
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>

              {!unitsLoading && !unitsError && allUnits.length === 0 && (
                <div className={`${CARD} mt-3 border-dashed p-8 text-center`}>
                  <p className="text-sm font-medium">
                    No homes have been added yet
                  </p>
                </div>
              )}

              {!unitsLoading &&
                allUnits.length > 0 &&
                floorUnits.length === 0 && (
                  <div className={`${CARD} mt-3 border-dashed p-8 text-center`}>
                    <p className="text-sm font-medium">
                      No homes match these filters on floor {floor}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Clear a filter or pick another floor.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyAvailable(false);
                        setBhk("all");
                      }}
                      className={`mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 ${FOCUS}`}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
            </div>
          </div>
        </div>
      ) : (
        /* ================= DETAIL VIEW ================= */
        <div className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8 lg:pb-0">
          <nav
            className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500"
            aria-label="Breadcrumb"
          >
            <button
              type="button"
              onClick={backToBuilding}
              className={`inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 ${FOCUS}`}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to homes
            </button>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
            <span>{buildingName}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
            <span>Floor {selectedUnit.floor}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
            <span className="font-medium text-slate-900">
              Home {selectedUnit.id}
            </span>
          </nav>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0 space-y-6">
              {activePhoto && (
                <>
                  <div className={`${CARD} unit-detail overflow-hidden`}>
                    <div className="relative aspect-[16/10] bg-slate-100">
                      <img
                        src={activePhoto.src}
                        alt={activePhoto.label}
                        className="h-full w-full object-cover"
                      />
                      <div
                        className="pointer-events-none absolute inset-0 transition-colors duration-300"
                        style={{ backgroundColor: lightFor(light) }}
                      />
                      <span className="absolute bottom-3 left-3 rounded-md bg-white/90 px-2.5 py-1 text-xs font-medium shadow-sm">
                        {activePhoto.label}
                      </span>
                    </div>
                    <div className="flex gap-2 overflow-x-auto p-3">
                      {rooms.list.map((item, i) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => setRoomPhoto(i)}
                          aria-label={`Show ${item.label}`}
                          aria-pressed={i === roomPhoto}
                          className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${FOCUS} ${i === roomPhoto ? "border-indigo-600" : "border-transparent opacity-70 hover:opacity-100"}`}
                        >
                          <img
                            src={item.src}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`${CARD} unit-detail p-5`}>
                    <div className="flex items-baseline justify-between gap-4">
                      <label
                        htmlFor="light-slider"
                        className="text-sm font-semibold"
                      >
                        Your day in this home
                      </label>
                      <span className="text-sm font-semibold text-indigo-600">
                        {timeFor(light)}
                      </span>
                    </div>
                    <input
                      id="light-slider"
                      type="range"
                      min={0}
                      max={100}
                      value={light}
                      onChange={(e) => setLight(Number(e.target.value))}
                      className="mt-3 w-full accent-indigo-600"
                    />
                    <div className="mt-1 flex justify-between text-xs text-slate-500">
                      <span>Morning</span>
                      <span>Noon</span>
                      <span>Evening</span>
                      <span>Night</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Simulated lighting for illustration only, not a daylight
                      study.
                    </p>
                  </div>
                </>
              )}

              {(selectedUnit.floorPlanImage || property.floorPlanImage) && (
                <div className={`${CARD} unit-detail p-5`}>
                  <h3 className="text-sm font-semibold">Floor plan</h3>
                  <img
                    src={
                      resolveImageUrl(
                        selectedUnit.floorPlanImage || property.floorPlanImage,
                      ) ?? undefined
                    }
                    alt={`${selectedUnit.id} floor plan`}
                    className="mt-3 w-full rounded-lg"
                  />
                </div>
              )}

              {(selectedUnit.description ||
                selectedUnit.furnishingStatus ||
                selectedUnit.facing ||
                selectedUnit.viewType ||
                selectedUnit.floorLabel ||
                selectedUnit.availableFrom ||
                (selectedUnit.carpet ?? 0) > 0 ||
                (selectedUnit.builtUpArea ?? 0) > 0 ||
                (selectedUnit.superBuiltUpArea ?? 0) > 0 ||
                (selectedUnit.balconyArea ?? 0) > 0 ||
                (selectedUnit.parkingSlots ?? 0) > 0 ||
                (selectedUnit.maintenance ?? 0) > 0 ||
                (selectedUnit.bedrooms ?? 0) > 0 ||
                (selectedUnit.bathrooms ?? 0) > 0 ||
                (selectedUnit.balconies ?? 0) > 0 ||
                (selectedUnit.furnishings &&
                  selectedUnit.furnishings.length > 0)) && (
                  <div className="unit-detail space-y-5 rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                    <div className="border-b border-slate-100 pb-3">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Unit details
                      </h3>
                    </div>

                    {selectedUnit.description && (
                      <p className="text-sm leading-relaxed text-slate-600">
                        {selectedUnit.description}
                      </p>
                    )}

                    {/* Area Details */}
                    {((selectedUnit.carpet ?? 0) > 0 ||
                      (selectedUnit.builtUpArea ?? 0) > 0 ||
                      (selectedUnit.superBuiltUpArea ?? 0) > 0 ||
                      (selectedUnit.balconyArea ?? 0) > 0) && (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Area Details
                          </p>
                          <dl className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                            {[
                              { term: "Carpet area", value: selectedUnit.carpet },
                              {
                                term: "Built-up area",
                                value: selectedUnit.builtUpArea,
                              },
                              {
                                term: "Super built-up",
                                value: selectedUnit.superBuiltUpArea,
                              },
                              {
                                term: "Balcony area",
                                value: selectedUnit.balconyArea,
                              },
                            ]
                              .filter((row) => (row.value ?? 0) > 0)
                              .map((row) => (
                                <div
                                  key={row.term}
                                  className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2.5"
                                >
                                  <dt className="text-slate-500">{row.term}</dt>
                                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                                    {row.value} sq ft
                                  </dd>
                                </div>
                              ))}
                          </dl>
                        </div>
                      )}

                    {/* Unit Specifications */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Specifications
                      </p>
                      <dl className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                        {[
                          { term: "Floor", value: selectedUnit.floorLabel },
                          { term: "Facing", value: selectedUnit.facing },
                          { term: "View", value: selectedUnit.viewType },
                          { term: "Bedrooms", value: selectedUnit.bedrooms },
                          { term: "Bathrooms", value: selectedUnit.bathrooms },
                          { term: "Balconies", value: selectedUnit.balconies },
                          {
                            term: "Maintenance",
                            value: selectedUnit.maintenance
                              ? `${formatRent(selectedUnit.maintenance)} / mo`
                              : undefined,
                          },
                          {
                            term: "Parking",
                            value: selectedUnit.parkingSlots
                              ? `${selectedUnit.parkingSlots}${selectedUnit.parkingType ? ` (${selectedUnit.parkingType})` : ""}`
                              : undefined,
                          },
                          {
                            term: "Available from",
                            value: selectedUnit.availableFrom
                              ? new Date(
                                selectedUnit.availableFrom,
                              ).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                              : undefined,
                          },
                        ]
                          .filter((row) => Boolean(row.value))
                          .map((row) => (
                            <div
                              key={row.term}
                              className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2.5"
                            >
                              <dt className="text-slate-500">{row.term}</dt>
                              <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                                {row.value}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    </div>

                    {selectedUnit.furnishings &&
                      selectedUnit.furnishings.length > 0 && (
                        <div className="space-y-2 border-t border-slate-100 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Furnishing Status :
                            </span>
                            {selectedUnit.furnishingStatus && (
                              <span className="text-xs font-bold text-slate-700">
                                {selectedUnit.furnishingStatus}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Furnishings :
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedUnit.furnishings.map((item) => (
                                <span
                                  key={item}
                                  className="rounded-md border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                  </div>
                )}

              {(() => {
                const combinedTags = Array.from(
                  new Set([
                    ...(selectedUnit.amenities ?? []),
                    ...(property.tags ?? []),
                  ]),
                );
                if (combinedTags.length === 0) return null;
                return (
                  <div className={`${CARD} unit-detail p-5`}>
                    <h3 className="text-sm font-semibold">Amenities</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {combinedTags.map((tag) => {
                        const Icon = amenityIcon(tag);
                        return (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700"
                          >
                            <Icon
                              className="h-3.5 w-3.5 text-indigo-600"
                              aria-hidden="true"
                            />
                            {tag}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Booking card */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className={`${CARD} unit-detail p-6`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-semibold tracking-tight">
                      Home {selectedUnit.id}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {selectedUnit.type} on floor {selectedUnit.floor}
                    </p>
                  </div>
                  <Badge status={selectedUnit.status} />
                </div>

                <p className="mt-5 text-3xl font-semibold">
                  {rentText(selectedUnit.rent)}
                  {selectedUnit.rent > 0 && (
                    <span className="text-base font-normal text-slate-500">
                      {" "}
                      / month
                    </span>
                  )}
                </p>

                <dl className="mt-5 divide-y divide-slate-100 border-y border-slate-100 text-sm">
                  {[
                    { term: "Carpet area", value: areaText(selectedUnit) },
                    { term: "Facing", value: selectedUnit.facing || "—" },
                    {
                      term: "Floor",
                      value:
                        selectedUnit.floorLabel || String(selectedUnit.floor),
                    },
                    {
                      term: "Security deposit",
                      value:
                        selectedUnit.deposit && selectedUnit.deposit > 0
                          ? formatRent(selectedUnit.deposit)
                          : "On request",
                    },
                    ...((selectedUnit.maintenance ?? 0) > 0
                      ? [
                        {
                          term: "Maintenance",
                          value: `${formatRent(selectedUnit.maintenance!)} / month`,
                        },
                      ]
                      : []),
                  ].map((row) => (
                    <div
                      key={row.term}
                      className="flex items-center justify-between py-3"
                    >
                      <dt className="text-slate-500">{row.term}</dt>
                      <dd className="font-medium">{row.value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-5 hidden lg:block">{registerButton}</div>
                {selectedUnit.status !== "available" && (
                  <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    This home is reserved and a registration request is already
                    pending. Pick another home on floor {selectedUnit.floor} or
                    a different floor.
                  </p>
                )}
                <p className="mt-3 text-xs text-slate-500">
                  Your registration goes to the property admin for approval.
                </p>
              </div>
            </aside>
          </div>

          {selectedUnit.status === "available" && isSectionVisible && (
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
              <div className="mx-auto flex max-w-7xl items-center gap-4">
                <div className="shrink-0">
                  <p className="text-lg font-semibold leading-tight">
                    {rentText(selectedUnit.rent)}
                  </p>
                  {selectedUnit.rent > 0 && (
                    <p className="text-xs text-slate-500">per month</p>
                  )}
                </div>
                {registerButton}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}