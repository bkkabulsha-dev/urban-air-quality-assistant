"use client";

import { LocateFixed, Search } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchPlaces } from "@/lib/api/client";
import type { GeoPoint, ResolvedLocation } from "@/lib/aqi/types";

const GEO_ERRORS: Record<number, string> = {
  1: "Location permission was denied. Search for your city instead.",
  2: "Your location could not be found. Search for your city instead.",
  3: "Finding your location took too long. Search for your city instead.",
};

export interface LocationPickerProps {
  onLocate: (point: GeoPoint) => void;
  onSelectPlace: (place: ResolvedLocation) => void;
  busy?: boolean;
}

export function LocationPicker({
  onLocate,
  onSelectPlace,
  busy = false,
}: LocationPickerProps) {
  const inputId = useId();
  const statusId = useId();
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<ResolvedLocation[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);

  function locateMe() {
    setMessage(null);
    if (!("geolocation" in navigator)) {
      setMessage(
        "Your browser cannot share location. Search for your city instead.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setPlaces(null);
        onLocate({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error) => {
        setLocating(false);
        setMessage(GEO_ERRORS[error.code] ?? GEO_ERRORS[2]);
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setMessage("Type at least 2 letters of a city or area.");
      return;
    }
    setMessage(null);
    setSearching(true);
    const result = await fetchPlaces(q);
    setSearching(false);

    if ("places" in result) {
      if (result.places.length === 0) {
        setPlaces(null);
        setMessage(`No places in India matched “${q}”. Try another spelling.`);
      } else if (result.places.length === 1) {
        setPlaces(null);
        onSelectPlace(result.places[0]);
      } else {
        setPlaces(result.places);
      }
    } else {
      setMessage(result.message);
    }
  }

  return (
    <section aria-labelledby="location-heading" className="flex flex-col gap-4">
      <h2 id="location-heading" className="text-lg font-semibold">
        Where are you?
      </h2>

      <Button
        type="button"
        className="h-11 w-full text-base sm:w-auto sm:self-start"
        onClick={locateMe}
        disabled={locating || busy}
      >
        <LocateFixed aria-hidden="true" />
        {locating ? "Finding your location…" : "Use my location"}
      </Button>

      <form role="search" onSubmit={search} className="flex flex-col gap-2">
        <Label htmlFor={inputId}>Or search for a city or area in India</Label>
        <div className="flex gap-2">
          <Input
            id={inputId}
            type="search"
            name="q"
            autoComplete="address-level2"
            placeholder="e.g. Noida, Salt Lake Kolkata"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            aria-describedby={message ? statusId : undefined}
            className="h-11 text-base"
          />
          <Button
            type="submit"
            variant="outline"
            className="h-11 px-4"
            disabled={searching || busy}
          >
            <Search aria-hidden="true" />
            {searching ? "Searching…" : "Search"}
          </Button>
        </div>
      </form>

      <p
        id={statusId}
        role="status"
        className={
          message ? "text-sm text-red-700 dark:text-red-400" : "sr-only"
        }
      >
        {message ?? ""}
      </p>

      {places && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium" id="places-heading">
            Choose your place
          </h3>
          <ul aria-labelledby="places-heading" className="flex flex-col gap-2">
            {places.map((place) => (
              <li key={`${place.latitude},${place.longitude}`}>
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal"
                  onClick={() => {
                    setPlaces(null);
                    onSelectPlace(place);
                  }}
                >
                  {place.label}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
