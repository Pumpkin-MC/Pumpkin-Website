import { useEffect, useState } from "react";
import { HeartIcon } from "../../components/icons";
import { languageTag, useI18n } from "../../i18n";
import { formatCurrency, formatMessage } from "../../i18n/format";
import {
  fetchSponsors,
  hasSafeUrl,
  isCorporateTier,
  monthlySponsorTotal,
  SPONSOR_MONTHLY_GOAL_EUR,
  sponsorInitials,
  type SponsorItem,
} from "../../lib/sponsors";
import { withBase } from "../../lib/url";

const MAX_AVATARS = 18;

/** Homepage strip highlighting active sponsors and SignPath without showing an empty corporate wall. */
export function SponsorsStrip() {
  const { lang, t } = useI18n();
  const [current, setCurrent] = useState<SponsorItem[] | null>(null);
  const locale = languageTag(lang);
  const euros = (amount: number) => formatCurrency(amount, locale, "EUR");

  useEffect(() => {
    let cancelled = false;
    fetchSponsors()
      .then((data) => {
        if (!cancelled) setCurrent(data.current);
      })
      .catch(() => {
        if (!cancelled) setCurrent([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const corporate = (current ?? []).filter((sponsor) => isCorporateTier(sponsor.tier_slug));
  const community = (current ?? []).filter((sponsor) => !isCorporateTier(sponsor.tier_slug));
  const visibleCommunity = community.filter((sponsor) => !sponsor.is_private).slice(0, MAX_AVATARS);
  const extraCount = Math.max(0, (current?.length ?? 0) - visibleCommunity.length - corporate.length);
  const monthlyTotal = current ? monthlySponsorTotal(current) : null;
  const reached = monthlyTotal !== null && monthlyTotal >= SPONSOR_MONTHLY_GOAL_EUR;
  const percent =
    monthlyTotal !== null ? Math.min(100, Math.round((monthlyTotal / SPONSOR_MONTHLY_GOAL_EUR) * 100)) : 0;

  return (
    <section className="mx-auto max-w-325 px-5 py-12 md:px-8 md:py-16">
      <div className="border-2 border-white/15 bg-surface p-6 md:p-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs tracking-wider text-pumpkin uppercase">
              {t.homeSponsors.eyebrow}
            </p>
            <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">
              {t.homeSponsors.title}
            </h2>
            <p className="mt-2 text-muted">{t.homeSponsors.body}</p>
          </div>
          <a
            href={withBase("/sponsor/")}
            className="inline-flex items-center gap-2 border-3 border-pumpkin bg-pumpkin px-5 py-2.5 text-sm font-bold text-black transition duration-100 brutal-3 hover:-translate-0.5 hover:brutal-5"
          >
            <HeartIcon className="size-4" />
            {t.homeSponsors.cta}
          </a>
        </div>

        <div className="mt-7 border-t border-white/10 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 font-mono text-xs">
            <span className="text-muted">
              <span className="tracking-wider text-pumpkin uppercase">{t.sponsor.milestone.eyebrow}</span>
              {" · "}
              <span className="text-fg">{t.sponsor.milestone.items.dedicatedCi.title}</span>
            </span>
            <span className="font-bold text-fg">
              {monthlyTotal !== null
                ? formatMessage(t.sponsor.milestone.progress, {
                    current: euros(monthlyTotal),
                    goal: euros(SPONSOR_MONTHLY_GOAL_EUR),
                  })
                : formatMessage(t.sponsor.milestone.goalOnly, {
                    goal: euros(SPONSOR_MONTHLY_GOAL_EUR),
                  })}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={t.sponsor.milestone.items.dedicatedCi.title}
            aria-valuemin={0}
            aria-valuemax={SPONSOR_MONTHLY_GOAL_EUR}
            aria-valuenow={monthlyTotal !== null ? Math.min(monthlyTotal, SPONSOR_MONTHLY_GOAL_EUR) : 0}
            aria-valuetext={
              monthlyTotal !== null
                ? formatMessage(t.sponsor.milestone.progress, {
                    current: euros(monthlyTotal),
                    goal: euros(SPONSOR_MONTHLY_GOAL_EUR),
                  })
                : undefined
            }
            className="mt-2.5 h-2.5 w-full overflow-hidden border-2 border-white/15 bg-ink"
          >
            <div
              className={`h-full transition-[width] duration-500 ${reached ? "bg-success" : "bg-pumpkin"}`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {corporate.length > 0 && (
          <div className="mt-8 border-t border-white/10 pt-6">
            <p className="mb-3 font-mono text-xs tracking-wider text-muted uppercase">
              {t.sponsor.corporate.title}
            </p>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {corporate.map((sponsor, index) => {
                const inner = (
                  <>
                    {hasSafeUrl(sponsor.avatar_url) ? (
                      <img src={sponsor.avatar_url} alt="" width={48} height={48} className="size-12 shrink-0 bg-surface" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="grid size-12 shrink-0 place-items-center bg-pumpkin/15 font-mono text-base font-bold text-pumpkin"
                      >
                        {sponsorInitials(sponsor.name)}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-lg font-extrabold">{sponsor.name}</span>
                      {sponsor.tier && <span className="block text-xs text-muted">{sponsor.tier}</span>}
                    </span>
                  </>
                );
                const cls = "flex items-center gap-4 border-2 border-pumpkin/40 bg-ink px-5 py-4";
                return (
                  <li key={`${sponsor.name}-${index}`}>
                    {hasSafeUrl(sponsor.url) ? (
                      <a href={sponsor.url} target="_blank" rel="noopener" className={`${cls} transition-colors hover:border-pumpkin`}>
                        {inner}
                      </a>
                    ) : (
                      <div className={cls}>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-white/10 pt-6">
          <div className="flex flex-wrap items-center gap-2">
            {visibleCommunity.map((sponsor, index) => {
              const avatar = hasSafeUrl(sponsor.avatar_url) ? (
                <img
                  src={sponsor.avatar_url}
                  alt={sponsor.name}
                  width={36}
                  height={36}
                  className="size-9 border-2 border-white/15 bg-ink"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="grid size-9 place-items-center border-2 border-white/15 bg-ink font-mono text-xs font-bold text-pumpkin"
                >
                  {sponsorInitials(sponsor.name)}
                </span>
              );
              return hasSafeUrl(sponsor.url) ? (
                <a
                  key={`${sponsor.name}-${index}`}
                  href={sponsor.url}
                  target="_blank"
                  rel="noopener"
                  title={sponsor.name}
                  className="transition-transform hover:-translate-y-0.5"
                >
                  {avatar}
                </a>
              ) : (
                <span key={`${sponsor.name}-${index}`} title={sponsor.name}>
                  {avatar}
                </span>
              );
            })}
            {extraCount > 0 && (
              <a
                href={withBase("/sponsor/")}
                className="inline-flex h-9 items-center border-2 border-dashed border-white/20 px-3 font-mono text-xs text-muted hover:border-pumpkin hover:text-fg"
              >
                {formatMessage(t.homeSponsors.more, { count: String(extraCount) })}
              </a>
            )}
            {current && current.length > 0 && (
              <span className="ml-1 font-mono text-xs text-muted">
                {formatMessage(t.homeSponsors.count, { count: String(current.length) })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="font-mono uppercase">{t.homeSponsors.infraLabel}:</span>
            <a
              href="https://signpath.io/"
              target="_blank"
              rel="noopener"
              className="font-semibold text-fg underline underline-offset-3 hover:text-pumpkin"
            >
              SignPath.io
            </a>
            <span>·</span>
            <a
              href={withBase("/sponsor/#corporate")}
              className="font-semibold text-pumpkin underline underline-offset-3 hover:text-fg"
            >
              {t.homeSponsors.becomeCorporate}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
