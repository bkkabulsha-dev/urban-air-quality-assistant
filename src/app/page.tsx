import { AirQualityPanel } from "@/components/aqi/air-quality-panel";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          Urban Air Quality Assistant
        </h1>
        <p className="text-muted-foreground">
          Live air quality for where you live, and clear actions for your
          household today.
        </p>
      </header>

      <AirQualityPanel />

      <footer className="text-xs text-muted-foreground">
        Air quality numbers come only from live official monitoring data (CPCB,
        with OpenAQ as backup), never from AI.
      </footer>
    </main>
  );
}
