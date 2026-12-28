/**
 * The starting files of a kit. The scaffolding commands fill the files of the
 * `templates/` folder with these functions: `init` copies the starting files,
 * `new-topic` writes a theory file, and `new-bank` writes a question bank and
 * adds it to the certification file.
 */
import { isSeq, parseDocument, stringify } from "yaml";

import { DEFAULT_SECTIONS, FACTS_SECTION, FIXED_SECTIONS } from "./certification.ts";
import type { Certification } from "./certification.ts";
import { layout } from "./layout.ts";

/**
 * The files that `init` creates when they are missing. Each one is copied from
 * the same path below the templates folder.
 */
export const STARTING_FILES: ReadonlyArray<string> = [
  layout.certification,
  layout.outline,
  "content/exam/README.md",
  layout.theoryIndex,
  "content/study/resources.md",
  "content/SOURCES.md",
  "content/README.md",
];

/** The template of a theory file, below the templates folder. */
export const TOPIC_TEMPLATE = "topic.md";

/** The template of a question bank, below the templates folder. */
export const BANK_TEMPLATE = "bank.md";

const PLACEHOLDER = /"\{\{(\w+)\}\}"|\{\{(\w+)\}\}/g;

/** A string as a YAML value on one line, quoted only when YAML needs it. */
const yamlValue = (value: string): string => stringify(value, { lineWidth: 0 }).trimEnd();

/**
 * Fills the placeholders of a template. `{{name}}` becomes the value as it is.
 * `"{{name}}"`, with the quotes, is the form for YAML: it becomes the value as
 * a YAML string, so a title with a colon stays valid. A placeholder without a
 * value is left alone.
 */
export const renderTemplate = (text: string, values: Readonly<Record<string, string>>): string =>
  text.replace(PLACEHOLDER, (whole: string, quoted?: string, plain?: string) => {
    const value = values[quoted ?? plain ?? ""];
    if (value === undefined) {
      return whole;
    }
    return quoted === undefined ? value : yamlValue(value);
  });

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const TOPIC_KEY = new RegExp(`^(${SLUG})/(${SLUG})$`);

/**
 * Splits `<category>/<name>` into its parts. A `.md` at the end is accepted.
 * Returns `undefined` when the key has another form.
 */
export const parseTopicKey = (
  key: string,
): { readonly category: string; readonly name: string } | undefined => {
  const match = TOPIC_KEY.exec(key.replace(/\.md$/, ""));
  const [, category, name] = match ?? [];
  return category === undefined || name === undefined ? undefined : { category, name };
};

/** A title from a file name: `merge-and-rebase` gives `Merge and rebase`. */
export const titleFromSlug = (slug: string): string => {
  const words = slug.replace(/\.md$/, "").split("-").join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const sameList = (left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index]);

/**
 * The text of a new theory file. The template holds the default sections. When
 * the certification names its own, they replace the ones of the template, and
 * the fixed sections stay.
 */
export const topicText = (
  template: string,
  topic: { readonly title: string; readonly category: string; readonly date: string },
  certification: Pick<Certification, "sections" | "versions">,
): string => {
  let text = renderTemplate(template, topic);
  const free = certification.sections.filter(
    (section) => !(FIXED_SECTIONS as ReadonlyArray<string>).includes(section),
  );
  if (!sameList(free, DEFAULT_SECTIONS)) {
    const start = text.indexOf("\n## ");
    const end = text.indexOf(`\n## ${FACTS_SECTION}`);
    if (start !== -1 && end !== -1) {
      const sections = free
        .map(
          (section) =>
            `## ${section}\n\n<!-- A section of your certification. It gives no flashcards, so its form is free. -->\n`,
        )
        .join("\n");
      text = `${text.slice(0, start)}\n${sections}${text.slice(end)}`;
    }
  }
  if (certification.versions.length > 0) {
    const versions = certification.versions.map(yamlValue).join(", ");
    text = text.replace(/^subjects:.*$/m, (line) => `${line}\nexam_versions: [${versions}]`);
  }
  return text;
};

/** The text of a new question bank without questions. */
export const bankText = (
  template: string,
  bank: { readonly title: string; readonly prefix: string },
): string => renderTemplate(template, bank);

/**
 * Adds a question bank to the text of the certification file, after the banks
 * it lists. Comments and the other keys stay as they are. Returns `undefined`
 * when the file has no list of banks.
 */
export const addBank = (
  certificationText: string,
  bank: { readonly prefix: string; readonly file: string; readonly title: string },
): string | undefined => {
  const document = parseDocument(certificationText);
  const banks = document.get("banks");
  if (!isSeq(banks)) {
    return undefined;
  }
  banks.add(
    document.createNode(
      { prefix: bank.prefix, file: bank.file, title: bank.title },
      { flow: true },
    ),
  );
  return document.toString({ lineWidth: 0 });
};
