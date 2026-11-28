import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          Urban Air Quality Assistant
        </h1>
        <p className="text-muted-foreground">
          Live air quality for where you live, and clear actions for your
          household today.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Getting ready</CardTitle>
          <CardDescription>
            Live AQI from official stations is coming in the next build step.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            Every reading will show its source, station and the time it was
            updated. Air quality numbers always come from live data, never from
            the AI.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
