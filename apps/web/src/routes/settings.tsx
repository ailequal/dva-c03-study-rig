import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { PageTitle } from "@/components/page-title";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/format";
import { getSettings, updateSettings } from "@/server/functions/settings";
import { pageTitle, useKit } from "@/lib/kit";

type SettingsData = Awaited<ReturnType<typeof getSettings>>;

/** The bank choice that takes every question set. */
const ALL_BANKS = "all";
const THEMES = ["system", "light", "dark"] as const;

/** The number settings and their ranges, the same as on the server. */
const LIMITS = {
  dailyQuestionGoal: { label: "Daily question goal", min: 1, max: 100 },
  newCardsPerDay: { label: "New cards per day", min: 0, max: 50 },
  maxDueCards: { label: "Maximum due cards", min: 10, max: 500 },
  dayStartHour: { label: "A new day starts at (hour)", min: 0, max: 12 },
} as const;
type NumberSetting = keyof typeof LIMITS;
const NUMBER_SETTINGS: ReadonlyArray<NumberSetting> = [
  "dailyQuestionGoal",
  "newCardsPerDay",
  "maxDueCards",
  "dayStartHour",
];

export const Route = createFileRoute("/settings")({
  head: (context) => pageTitle(context, "Settings"),
  loader: () => getSettings(),
  component: SettingsPage,
});

function NumberField({
  id,
  label,
  hint,
  min,
  max,
  value,
  onChange,
}: Readonly<{
  id: string;
  label: string;
  hint: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}>) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[14rem_6rem_1fr] sm:items-center sm:gap-4">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={Number.isNaN(value) ? "" : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}

function SettingsPage() {
  const kit = useKit();
  const saved = Route.useLoaderData();
  const router = useRouter();
  const [draft, setDraft] = useState<SettingsData>(saved);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const set = <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setStatus(null);
  };

  const save = async () => {
    const invalid = NUMBER_SETTINGS.filter((key) => {
      const value = draft[key];
      return !Number.isInteger(value) || value < LIMITS[key].min || value > LIMITS[key].max;
    });
    if (invalid.length > 0) {
      setStatus({
        kind: "error",
        text: invalid
          .map(
            (key) =>
              `${LIMITS[key].label}: enter a whole number from ${LIMITS[key].min} to ${LIMITS[key].max}.`,
          )
          .join(" "),
      });
      return;
    }
    try {
      const { timeZone: _timeZone, activePath: _activePath, ...changes } = draft;
      setDraft(await updateSettings({ data: changes }));
      setStatus({ kind: "ok", text: "Settings saved." });
      await router.invalidate();
    } catch (reason) {
      setStatus({ kind: "error", text: errorMessage(reason) });
    }
  };

  return (
    <section>
      <PageTitle
        title="Settings"
        description="Stored with your progress on this machine. Nothing leaves it."
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Questions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* One question set leaves nothing to choose. */}
            {kit.banks.length < 2 ? null : (
              <div className="space-y-2">
                <p id="default-bank-label" className="text-sm font-medium">
                  Default question set
                </p>
                <RadioGroup
                  aria-labelledby="default-bank-label"
                  value={
                    kit.banks.some((bank) => bank.prefix === draft.defaultBank)
                      ? draft.defaultBank
                      : ALL_BANKS
                  }
                  onValueChange={(value) => set("defaultBank", value)}
                  className="flex flex-wrap gap-4"
                >
                  {[{ prefix: ALL_BANKS, title: "All sets" }, ...kit.banks].map((bank) => (
                    <Label key={bank.prefix} className="flex items-center gap-2 font-normal">
                      <RadioGroupItem value={bank.prefix} />
                      {bank.title}
                    </Label>
                  ))}
                </RadioGroup>
              </div>
            )}
            <Label className="flex items-start gap-3 font-normal">
              <Switch
                checked={draft.shuffleOptions}
                onCheckedChange={(value) => set("shuffleOptions", value)}
              />
              <span>
                Shuffle answer options
                <span className="block text-sm text-muted-foreground">
                  In quizzes and recaps, so you remember the reason and not the position. Each
                  option keeps its letter, so the explanations still match.
                </span>
              </span>
            </Label>
            <Label className="flex items-start gap-3 font-normal">
              <Switch
                checked={draft.includeBackground}
                onCheckedChange={(value) => set("includeBackground", value)}
              />
              <span>
                Include background questions in practice
                <span className="block text-sm text-muted-foreground">
                  Questions outside the outline.
                  {kit.exam.enabled ? " The exam simulation never uses them." : ""}
                </span>
              </span>
            </Label>
            <NumberField
              id="daily-goal"
              label={LIMITS.dailyQuestionGoal.label}
              hint="Questions to answer each day for the daily goal, 1 to 100."
              min={LIMITS.dailyQuestionGoal.min}
              max={LIMITS.dailyQuestionGoal.max}
              value={draft.dailyQuestionGoal}
              onChange={(value) => set("dailyQuestionGoal", value)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cards</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <NumberField
              id="new-cards"
              label={LIMITS.newCardsPerDay.label}
              hint="0 to 50."
              min={LIMITS.newCardsPerDay.min}
              max={LIMITS.newCardsPerDay.max}
              value={draft.newCardsPerDay}
              onChange={(value) => set("newCardsPerDay", value)}
            />
            <NumberField
              id="max-due"
              label={LIMITS.maxDueCards.label}
              hint="Cap of due cards in one day, 10 to 500."
              min={LIMITS.maxDueCards.min}
              max={LIMITS.maxDueCards.max}
              value={draft.maxDueCards}
              onChange={(value) => set("maxDueCards", value)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Display and days</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p id="theme-label" className="text-sm font-medium">
                Theme
              </p>
              <RadioGroup
                aria-labelledby="theme-label"
                value={draft.theme}
                onValueChange={(value) => {
                  const theme = THEMES.find((entry) => entry === value);
                  if (theme !== undefined) {
                    set("theme", theme);
                  }
                }}
                className="flex flex-wrap gap-4"
              >
                {(
                  [
                    ["system", "Follow the system"],
                    ["light", "Light"],
                    ["dark", "Dark"],
                  ] as const
                ).map(([value, label]) => (
                  <Label key={value} className="flex items-center gap-2 font-normal">
                    <RadioGroupItem value={value} />
                    {label}
                  </Label>
                ))}
              </RadioGroup>
            </div>
            <NumberField
              id="day-start"
              label={LIMITS.dayStartHour.label}
              hint="0 to 12. Answers before this hour count for the previous day."
              min={LIMITS.dayStartHour.min}
              max={LIMITS.dayStartHour.max}
              value={draft.dayStartHour}
              onChange={(value) => set("dayStartHour", value)}
            />
            <p className="text-sm text-muted-foreground">
              Time zone: {saved.timeZone}. It follows your browser.
            </p>
          </CardContent>
        </Card>

        <div className="flex items-center gap-4">
          <Button onClick={() => void save()}>Save settings</Button>
          {status === null ? null : status.kind === "ok" ? (
            <output className="text-sm text-muted-foreground">{status.text}</output>
          ) : (
            <Alert variant="destructive" className="w-auto">
              <AlertDescription>{status.text}</AlertDescription>
            </Alert>
          )}
        </div>
      </div>
    </section>
  );
}
