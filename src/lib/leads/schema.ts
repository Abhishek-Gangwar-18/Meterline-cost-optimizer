import { z } from "zod";

/**
 * Lead capture schema. Every field is bounded, because this endpoint is public
 * and unauthenticated: a lead row is written for anyone who posts, so the input
 * has to be small and predictable before it reaches the store.
 */

export const SPEND_BANDS = [
  "under_500",
  "500_2000",
  "2000_10000",
  "over_10000",
  "not_sure",
] as const;

export const SPEND_BAND_LABELS: Record<(typeof SPEND_BANDS)[number], string> = {
  under_500: "Under $500 / month",
  "500_2000": "$500 – $2,000 / month",
  "2000_10000": "$2,000 – $10,000 / month",
  over_10000: "Over $10,000 / month",
  not_sure: "Not sure",
};

export const leadInputSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  company: z.string().trim().max(120).optional().default(""),
  role: z.string().trim().max(80).optional().default(""),
  spendBand: z.enum(SPEND_BANDS).optional().default("not_sure"),
  wantsCall: z.boolean().optional().default(false),
  /** What the visitor was saving: the report itself, or a price-drop alert. */
  source: z.enum(["report", "price_alerts"]).optional().default("report"),
  /** The report payload the email links back to. */
  payload: z.string().min(1).max(4000),
  /**
   * Honeypot. Real users never see this field; a filled value is treated as a
   * bot and gets a success response with nothing stored.
   */
  website: z.string().max(200).optional().default(""),
});

export type LeadInput = z.input<typeof leadInputSchema>;

export interface Lead extends Omit<z.output<typeof leadInputSchema>, "payload" | "website"> {
  id: string;
  createdAt: string;
  payloadHash: string;
  monthlySaving: number;
  annualSaving: number;
}
