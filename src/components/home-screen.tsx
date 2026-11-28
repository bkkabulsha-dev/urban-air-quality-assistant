"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { AdvicePanel } from "@/components/advice/advice-panel";
import { AirQualityPanel } from "@/components/aqi/air-quality-panel";
import { ProfileForm } from "@/components/profile/profile-form";
import { ProfileSummary } from "@/components/profile/profile-summary";
import { SampleProfiles } from "@/components/profile/sample-profiles";
import { Button } from "@/components/ui/button";
import { useAirQuality } from "@/hooks/use-air-quality";
import { useRecommendation } from "@/hooks/use-recommendation";
import { useSavedProfile } from "@/hooks/use-saved-profile";
import { findSample, type SampleProfile } from "@/lib/profile/samples";
import type { HouseholdProfile } from "@/lib/profile/schema";
import { deleteProfile, saveProfile } from "@/lib/profile/storage";

// The chat is loaded only when needed, to keep the first load fast.
const ChatPanel = dynamic(
  () => import("@/components/chat/chat-panel").then((m) => m.ChatPanel),
  {
    ssr: false,
    loading: () => (
      <p className="text-sm text-muted-foreground">Loading the assistant…</p>
    ),
  },
);

export function HomeScreen() {
  const air = useAirQuality();
  const saved = useSavedProfile();
  const [sampleId, setSampleId] = useState<SampleProfile["id"] | null>(null);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const householdRef = useRef<HTMLHeadingElement>(null);

  const sample = sampleId ? findSample(sampleId) : undefined;
  // Advice uses the sample household, or the saved one (not while editing).
  const activeProfile = sample?.profile ?? (editing ? null : saved.profile);
  const adviceLocation = air.view.kind === "ok" ? air.view.data.location : null;
  const advice = useRecommendation(adviceLocation, activeProfile);

  // Move keyboard / screen-reader focus to the banner when a sample opens.
  useEffect(() => {
    if (sampleId) bannerRef.current?.focus();
  }, [sampleId]);

  function chooseSample(next: SampleProfile) {
    setSampleId(next.id);
    setEditing(false);
    setNotice(null);
    void air.load(next.location, { remember: false });
  }

  function leaveSample() {
    setSampleId(null);
    air.restoreLastOrIdle();
    requestAnimationFrame(() => householdRef.current?.focus());
  }

  function save(profile: HouseholdProfile) {
    const ok = saveProfile(profile);
    setEditing(false);
    setNotice(
      ok
        ? "Profile saved on this device."
        : "Your browser blocked saving, so the profile will be forgotten when you close this page.",
    );
    requestAnimationFrame(() => householdRef.current?.focus());
  }

  function remove() {
    deleteProfile();
    setEditing(false);
    setNotice("Your saved profile was deleted from this device.");
  }

  let household: ReactNode = null;
  if (sample) {
    household = (
      <>
        <p className="text-sm text-muted-foreground">
          Sample profiles are not saved and do not replace your own profile.
        </p>
        <ProfileSummary profile={sample.profile} />
      </>
    );
  } else if (!saved.ready) {
    household = (
      <div
        className="h-40 animate-pulse rounded-xl bg-muted"
        aria-hidden="true"
      />
    );
  } else if (!saved.profile || editing) {
    household = (
      <ProfileForm
        key={saved.profile ? "edit" : "new"}
        initial={saved.profile}
        onSave={save}
        onCancel={saved.profile ? () => setEditing(false) : undefined}
      />
    );
  } else {
    household = (
      <ProfileSummary
        profile={saved.profile}
        onEdit={() => {
          setNotice(null);
          setEditing(true);
        }}
        onDelete={remove}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <SampleProfiles activeId={sampleId} onChoose={chooseSample} />

      {sample && (
        <div
          ref={bannerRef}
          tabIndex={-1}
          role="region"
          aria-label="Sample profile in use"
          className="flex flex-col gap-3 rounded-xl border-2 border-primary bg-primary/5 p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex-row sm:items-center sm:justify-between"
        >
          <p>
            You are viewing the sample <strong>{sample.title}</strong> with live
            air quality for {sample.location.label}.
          </p>
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0 px-4"
            onClick={leaveSample}
          >
            Use my own profile
          </Button>
        </div>
      )}

      <AirQualityPanel
        view={air.view}
        onLoad={(request) => void air.load(request)}
      />

      <AdvicePanel
        state={advice.state}
        hasProfile={activeProfile !== null}
        hasAirQuality={adviceLocation !== null}
        onRetry={advice.retry}
      />

      <ChatPanel
        key={JSON.stringify([adviceLocation, activeProfile])}
        location={adviceLocation}
        profile={activeProfile}
      />

      <section
        aria-labelledby="household-heading"
        className="flex flex-col gap-3"
      >
        <h2
          id="household-heading"
          ref={householdRef}
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          {sample ? `Household: ${sample.title}` : "Your household"}
        </h2>
        <p role="status" className={notice ? "text-sm" : "sr-only"}>
          {notice ?? ""}
        </p>
        {household}
      </section>
    </div>
  );
}
