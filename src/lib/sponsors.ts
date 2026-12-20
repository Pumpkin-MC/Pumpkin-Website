import { MARKET_API_URL } from "./marketApi";

export interface SponsorItem {
  name: string;
  tier?: string | null;
  tier_slug?: string | null;
  url?: string | null;
  avatar_url?: string | null;
  is_private?: boolean;
}

export interface SponsorList {
  current?: SponsorItem[];
  past?: SponsorItem[];
}

export function hasSafeUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

export function namedSponsors(sponsors: SponsorItem[] | undefined): SponsorItem[] {
  return (sponsors ?? []).filter((sponsor) => sponsor.is_private || sponsor.name?.trim());
}

export function sponsorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.trim().slice(0, 2);
  return letters.toUpperCase();
}

export const SPONSOR_MONTHLY_GOAL_EUR = 300;

export const TIER_MONTHLY_EUR: Record<string, number> = {
  "tier-bronze": 5,
  "tier-silver": 10,
  "tier-gold": 20,
  "tier-platinum": 50,
  "tier-titanium": 100,
  "tier-diamond": 250,
  "tier-corp-bronze": 500,
  "tier-corp-silver": 1000,
  "tier-corp-gold": 2000,
  "tier-corp-platinum": 4000,
};

export function isCorporateTier(slug: string | null | undefined): boolean {
  return Boolean(slug?.startsWith("tier-corp-"));
}

export function monthlySponsorTotal(sponsors: SponsorItem[]): number {
  return sponsors.reduce((sum, sponsor) => sum + (TIER_MONTHLY_EUR[sponsor.tier_slug || "tier-bronze"] ?? 0), 0);
}

export async function fetchSponsors(): Promise<{ current: SponsorItem[]; past: SponsorItem[] }> {
  const response = await fetch(`${MARKET_API_URL}/donators`);
  if (!response.ok) throw new Error("Failed to fetch sponsors");
  const data = (await response.json()) as SponsorList;
  return {
    current: namedSponsors(data.current),
    past: namedSponsors(data.past),
  };
}
