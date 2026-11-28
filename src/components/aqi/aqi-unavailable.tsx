import { CloudOff } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SourceAttempt } from "@/lib/aqi/types";

const SOURCE_NAMES: Record<SourceAttempt["source"], string> = {
  cpcb: "CPCB",
  openaq: "OpenAQ",
};

export function AqiUnavailable({
  message,
  attempts = [],
  onRetry,
}: {
  message: string;
  attempts?: SourceAttempt[];
  onRetry?: () => void;
}) {
  return (
    <Alert variant="destructive">
      <CloudOff aria-hidden="true" />
      <AlertTitle>Live data unavailable</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{message}</p>
        <p>We never show a guessed or sample AQI number.</p>
        {attempts.length > 0 && (
          <ul className="list-disc pl-5 text-xs" aria-label="What we tried">
            {attempts.map((attempt) => (
              <li key={attempt.source}>
                {SOURCE_NAMES[attempt.source]}: {attempt.reason}
              </li>
            ))}
          </ul>
        )}
        {onRetry && (
          <Button variant="outline" className="h-11 px-4" onClick={onRetry}>
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
