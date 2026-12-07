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

export function isCorporateTier(slug: string | null | undefined): boolean {
  return Boolean(slug?.startsWith("tier-corp-"));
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
