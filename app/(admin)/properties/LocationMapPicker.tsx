"use client";
// ही Frontend (Next.js) मधील सहाय्यक/कॉन्फिगरेशन फाइल आहे.

import { useState } from "react";
import {
  ExternalLink,
  Link2,
  MapPin,
  Navigation,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  buildDirectionsUrl,
  buildFallbackEmbedUrl,
} from "./map-utils";

interface LocationMapPickerProps {
  locationValue: string;
  landmarkValue?: string;
  mapEmbedUrl?: string;
  mapDirectionUrl?: string;
  onLocationSelect: (location: string, landmark?: string) => void;
  onMapChange?: (embedUrl: string, directionUrl: string) => void;
}

export default function LocationMapPicker({
  locationValue,
  landmarkValue = "",
  mapEmbedUrl = "",
  mapDirectionUrl = "",
  onLocationSelect,
  onMapChange,
}: LocationMapPickerProps) {
  const [directionInput, setDirectionInput] = useState(mapDirectionUrl || "");
  const [isLoading, setIsLoading] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [markerLabel, setMarkerLabel] = useState(
    locationValue || "Paste a Google Maps link to preview the location",
  );

  const previewEmbedUrl =
    mapEmbedUrl || buildFallbackEmbedUrl(locationValue, landmarkValue);
  const directionsHref = buildDirectionsUrl(
    locationValue,
    landmarkValue,
    mapDirectionUrl,
  );

  // Clear saved Google Maps link and preview
  const handleClear = () => {
    setDirectionInput("");
    setStatusError("");
    onMapChange?.("", "");
    setMarkerLabel(
      locationValue || "Paste a Google Maps link to preview the location",
    );
  };

  // Apply a Google Maps share link (supports short links via /api/resolve-map-link)
  const handleApplyLink = async () => {
    let rawLink = directionInput.trim();
    if (!rawLink) {
      handleClear();
      return;
    }

    if (!/^https?:\/\//i.test(rawLink)) {
      setStatusError("Google Maps link must start with https:// or http://");
      return;
    }

    setIsLoading(true);
    setStatusError("");

    if (rawLink.includes("goo.gl") || rawLink.includes("maps.app")) {
      try {
        const res = await fetch("/api/resolve-map-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: rawLink }),
        });
        const data = await res.json();
        if (data?.resolvedUrl) {
          rawLink = data.resolvedUrl;
        }
      } catch {
        // Keep the original short link for "Get Directions"
      }
    }

    let autoEmbed = "";
    const proto3d4d = rawLink.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    const atCoords = rawLink.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const queryCoords = rawLink.match(/[?&](?:q|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/);
    const matchCoords = proto3d4d || atCoords || queryCoords;

    // Extract the exact place name Google puts in the URL (/place/... or ?q=...)
    const placeMatch = rawLink.match(/\/place\/([^/@?]+)/);
    let googlePlaceName = placeMatch?.[1]
      ? decodeURIComponent(placeMatch[1].replace(/\+/g, " ")).trim()
      : "";

    if (!googlePlaceName) {
      try {
        const parsed = new URL(rawLink);
        const q = (
          parsed.searchParams.get("q") ||
          parsed.searchParams.get("query") ||
          ""
        ).trim();
        if (q && !/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(q)) {
          googlePlaceName = q;
        }
      } catch {
        // Not a full URL
      }
    }

    if (matchCoords) {
      const lat = parseFloat(matchCoords[1]);
      const lng = parseFloat(matchCoords[2]);
      autoEmbed = `https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`;

      if (googlePlaceName) {
        onLocationSelect(googlePlaceName, landmarkValue);
        setMarkerLabel(googlePlaceName);
      } else {
        setMarkerLabel(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      }
    } else if (googlePlaceName) {
      onLocationSelect(googlePlaceName, landmarkValue);
      autoEmbed = buildFallbackEmbedUrl(googlePlaceName);
      setMarkerLabel(googlePlaceName);
    } else {
      autoEmbed = buildFallbackEmbedUrl(locationValue, landmarkValue);
      setMarkerLabel(locationValue || "Google Maps link saved");
    }

    setDirectionInput(rawLink);
    onMapChange?.(autoEmbed, rawLink);
    setIsLoading(false);
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-indigo-100 bg-indigo-50/30 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-indigo-700">
          <MapPin className="h-3.5 w-3.5" /> Property Location Map
        </span>

        {directionsHref && (
          <a
            href={directionsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-7 items-center gap-1 rounded-md bg-indigo-600 px-2.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-indigo-700"
          >
            <Navigation className="h-3 w-3" /> Get Directions
            <ExternalLink className="h-2.5 w-2.5 opacity-80" />
          </a>
        )}
      </div>

      {/* Google Maps Link Only */}
      <div className="space-y-1.5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="url"
              value={directionInput}
              onChange={(e) => setDirectionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleApplyLink();
                }
              }}
              placeholder="Paste Google Maps link (e.g. https://maps.app.goo.gl/...)"
              className="h-9 w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-xs font-semibold text-slate-800 placeholder:text-slate-400 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          {(mapDirectionUrl || mapEmbedUrl) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleClear}
              className="h-9 gap-1 border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => void handleApplyLink()}
            disabled={isLoading}
            className="h-9 bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700"
          >
            {isLoading ? "Loading..." : "Apply Link"}
          </Button>
        </div>
        <p className="text-[11px] text-slate-500">
          Paste the link copied from Google Maps → Share → Copy link here. The map and <b>Get Directions</b> will be generated automatically.
        </p>
      </div>

      {/* Error Message */}
      {statusError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-semibold text-amber-700">
          ⚠️ {statusError}
        </p>
      )}

      {/* Live Map Preview */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-100 shadow-inner">
        <div className="h-72 w-full">
          {previewEmbedUrl ? (
            <iframe
              title="Property Location Map"
              src={previewEmbedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center text-slate-500">
              <MapPin className="h-7 w-7 text-slate-300" />
              <p className="text-xs font-semibold">
                Paste a Google Maps link or enter a location above.
              </p>
            </div>
          )}
        </div>
        {previewEmbedUrl && (
          <div className="truncate border-t border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600">
            📍 {markerLabel}
          </div>
        )}
      </div>
    </div>
  );
}
