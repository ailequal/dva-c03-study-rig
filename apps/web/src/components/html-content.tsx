import { cn } from "@/lib/utils";

/**
 * HTML rendered on the server from the Markdown files of the repository.
 *
 * The HTML comes only from the study content of this repository, never from
 * user input, so it is inserted as it is.
 */
export function HtmlContent({
  html,
  className,
  inline = false,
}: Readonly<{ html: string; className?: string; inline?: boolean }>) {
  const Tag = inline ? "span" : "div";
  return (
    <Tag
      className={cn(
        !inline &&
          "prose prose-neutral max-w-none dark:prose-invert prose-pre:text-sm prose-code:before:content-none prose-code:after:content-none",
        className,
      )}
      // oxlint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
