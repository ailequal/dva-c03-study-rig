import { Link } from "@tanstack/react-router";
import { BookOpen, ExternalLink } from "lucide-react";

import { HtmlContent } from "@/components/html-content";

export interface ExplanationData {
  readonly explanationHtml: string;
  readonly noteHtml: string | null;
  readonly topic: { readonly title: string; readonly key: string } | null;
  readonly reference: { readonly title: string; readonly url: string } | null;
}

/** Splits a theory key such as "branching/merge" into its route parameters. */
export const theoryParams = (key: string): { category: string; topic: string } => {
  const [category = "", topic = ""] = key.split("/");
  return { category, topic };
};

export function Explanation({ data }: Readonly<{ data: ExplanationData }>) {
  return (
    <div className="space-y-4">
      <HtmlContent html={data.explanationHtml} />
      {data.noteHtml === null ? null : (
        <div className="rounded-lg border border-dashed p-3 text-sm">
          <p className="mb-1 font-medium">Note</p>
          <HtmlContent html={data.noteHtml} />
        </div>
      )}
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {data.topic === null ? null : (
          <Link
            to="/theory/$category/$topic"
            params={theoryParams(data.topic.key)}
            className="inline-flex items-center gap-1.5 underline underline-offset-4"
          >
            <BookOpen className="size-4" aria-hidden="true" />
            Theory: {data.topic.title}
          </Link>
        )}
        {data.reference === null ? null : (
          <a
            href={data.reference.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 underline underline-offset-4"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            {data.reference.title}
          </a>
        )}
      </div>
    </div>
  );
}
