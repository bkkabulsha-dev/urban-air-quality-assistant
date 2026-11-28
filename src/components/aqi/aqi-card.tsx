import { Clock, MapPin, Database, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { categoryByKey, POLLUTANT_LABELS } from "@/lib/aqi/naqi";
import type { AqiSuccess, PollutantReading } from "@/lib/aqi/types";
import { formatAge, formatConcentration, formatIst } from "@/lib/format";

function PollutantValue({
  reading,
  large = false,
}: {
  reading: PollutantReading;
  large?: boolean;
}) {
  return (
    <div className="rounded-lg bg-muted/60 p-3">
      <dt className="text-sm font-medium text-muted-foreground">
        {POLLUTANT_LABELS[reading.id]}
      </dt>
      <dd
        className={large ? "text-2xl font-semibold" : "text-lg font-semibold"}
      >
        {formatConcentration(reading.concentration)}{" "}
        <span className="text-sm font-normal text-muted-foreground">
          {reading.unit}
        </span>
      </dd>
      <dd className="text-xs text-muted-foreground">
        Pollutant index {Math.round(reading.subIndex)}
      </dd>
    </div>
  );
}

export function AqiCard({ data }: { data: AqiSuccess }) {
  const category = categoryByKey(data.category);
  const pm = data.pollutants.filter((p) => p.id === "pm25" || p.id === "pm10");
  const others = data.pollutants.filter(
    (p) => p.id !== "pm25" && p.id !== "pm10",
  );
  const stationPlace = [data.station.city, data.station.state]
    .filter(Boolean)
    .join(", ");

  return (
    <Card aria-labelledby="aqi-card-title">
      <CardHeader>
        <CardDescription>Air quality near</CardDescription>
        <CardTitle id="aqi-card-title" className="text-xl">
          {data.location.label}
        </CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <div
            className="flex size-24 shrink-0 flex-col items-center justify-center rounded-xl"
            style={{
              backgroundColor: category.color,
              color: category.textColor,
            }}
            aria-hidden="true"
          >
            <span className="text-4xl leading-none font-bold">{data.aqi}</span>
            <span className="text-xs font-semibold tracking-wide">AQI</span>
          </div>
          <div className="flex flex-col gap-1">
            <p className="sr-only">
              Air Quality Index {data.aqi}, category {category.label}.
            </p>
            <p className="text-2xl font-semibold" aria-hidden="true">
              {category.label}
            </p>
            <p className="text-sm">
              Main pollutant:{" "}
              <strong>{POLLUTANT_LABELS[data.dominantPollutant]}</strong>
            </p>
            <p className="text-xs text-muted-foreground">
              Indian NAQI scale (0–500)
            </p>
          </div>
        </div>

        <p className="text-base">{category.advice}</p>

        {pm.length > 0 && (
          <dl
            className="grid grid-cols-2 gap-3"
            aria-label="Particulate matter"
          >
            {pm.map((reading) => (
              <PollutantValue key={reading.id} reading={reading} large />
            ))}
          </dl>
        )}

        {others.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Other pollutants</h3>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {others.map((reading) => (
                <PollutantValue key={reading.id} reading={reading} />
              ))}
            </dl>
          </div>
        )}

        {data.notices.length > 0 && (
          <ul
            className="flex flex-col gap-2"
            aria-label="Notes about this reading"
          >
            {data.notices.map((notice) => (
              <li
                key={notice}
                className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-50"
              >
                <TriangleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{notice}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-0 p-0">
        <dl className="grid w-full gap-3 p-4 text-sm">
          <div className="flex items-start gap-2">
            <Database className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <dt className="text-muted-foreground">Source</dt>
              <dd className="flex flex-wrap items-center gap-2">
                <a
                  href={data.source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="underline underline-offset-4"
                >
                  {data.source.name}
                </a>
                {data.source.isFallback && (
                  <Badge variant="outline">Backup source</Badge>
                )}
              </dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <dt className="text-muted-foreground">Station</dt>
              <dd>
                {data.station.name}
                {stationPlace && !data.station.name.includes(stationPlace)
                  ? `, ${stationPlace}`
                  : ""}{" "}
                <span className="text-muted-foreground">
                  ({data.station.distanceKm} km away)
                </span>
              </dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <dt className="text-muted-foreground">Updated at</dt>
              <dd className="flex flex-wrap items-center gap-2">
                <time dateTime={data.updatedAt}>
                  {formatIst(data.updatedAt)}
                </time>
                <span className="text-muted-foreground">
                  ({formatAge(data.ageMinutes)})
                </span>
                {data.isStale && (
                  <Badge variant="destructive">Stale data</Badge>
                )}
              </dd>
            </div>
          </div>
        </dl>
      </CardFooter>
    </Card>
  );
}
