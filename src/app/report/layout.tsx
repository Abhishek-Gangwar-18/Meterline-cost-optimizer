import type { Metadata } from "next";

/**
 * A static description for the report segment.
 *
 * The page itself builds its title and description from the workload, which
 * Next streams into the body because the page is dynamic. A static segment
 * description guarantees the document always has one in the head, for search
 * engines and link scrapers that do not run the streaming script.
 */
export const metadata: Metadata = {
  description:
    "What this LLM workload costs today, which cheaper models would do the same job, and what each pricing lever is worth. Free, no login.",
};

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
