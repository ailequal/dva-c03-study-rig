import { Bookmark, BookmarkCheck } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/format";
import { saveNote } from "@/server/functions/questions";

export function BookmarkButton({
  bookmarked,
  onToggle,
}: Readonly<{ bookmarked: boolean; onToggle: () => void }>) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={bookmarked}
      onClick={onToggle}
      title="Bookmark (Shift+B)"
    >
      {bookmarked ? (
        <BookmarkCheck className="size-4" aria-hidden="true" />
      ) : (
        <Bookmark className="size-4" aria-hidden="true" />
      )}
      {bookmarked ? "Bookmarked" : "Bookmark"}
    </Button>
  );
}

/** A personal note on a question, saved on demand. Give it a `key` per question. */
export function NoteEditor({
  questionId,
  initial,
  onSaved,
}: Readonly<{ questionId: string; initial: string; onSaved?: (note: string) => void }>) {
  const [note, setNote] = useState(initial);
  const [status, setStatus] = useState<string | null>(null);

  const save = async () => {
    try {
      await saveNote({ data: { questionId, note } });
      setStatus("Saved");
      onSaved?.(note);
    } catch (reason) {
      setStatus(errorMessage(reason));
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={`note-${questionId}`}>Your note</Label>
      <Textarea
        id={`note-${questionId}`}
        value={note}
        maxLength={4000}
        rows={3}
        onChange={(event) => {
          setNote(event.target.value);
          setStatus(null);
        }}
        placeholder="Only you see this note. It stays on this machine."
      />
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void save()}
          disabled={note === initial && status === null}
        >
          Save note
        </Button>
        {status === null ? null : (
          <output className="text-sm text-muted-foreground">{status}</output>
        )}
      </div>
    </div>
  );
}
