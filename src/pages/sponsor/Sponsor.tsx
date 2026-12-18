import { useEffect, useState } from "react";
import { HeartIcon } from "../../components/icons";
import { languageTag, useI18n, type Messages } from "../../i18n";
import { formatCurrency, formatMessage } from "../../i18n/format";
import { rich } from "../../i18n/rich";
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
import { MATRIX_URL, SPONSOR_URL } from "../../links";

interface SponsorState {
  current: SponsorItem[];
  past: SponsorItem[];
}

type Tab = "current" | "past";
type TierId = keyof Messages["sponsor"]["tiers"];
type MonthlyTierId = keyof Messages["sponsor"]["monthlyPerks"];
type CorporateTierId = keyof Messages["sponsor"]["corporatePerks"];
type MilestoneId = keyof Messages["sponsor"]["milestone"]["items"];
type CardSize = "lg" | "md" | "sm";

const tierOrder: { slug: string; id: TierId; size: CardSize }[] = [
  { slug: "tier-corp-platinum", id: "corporatePlatinum", size: "lg" },
  { slug: "tier-corp-gold", id: "corporateGold", size: "lg" },
  { slug: "tier-corp-silver", id: "corporateSilver", size: "lg" },
  { slug: "tier-corp-bronze", id: "corporateBronze", size: "lg" },
  { slug: "tier-diamond", id: "diamond", size: "md" },
  { slug: "tier-titanium", id: "titanium", size: "md" },
  { slug: "tier-platinum", id: "platinum", size: "md" },
  { slug: "tier-gold", id: "gold", size: "sm" },
  { slug: "tier-silver", id: "silver", size: "sm" },
  { slug: "tier-bronze", id: "bronze", size: "sm" },
];

const CUSTOMER_PORTAL_URL = "https://billing.stripe.com/p/login/8x23cueJM7jfaK14XB5os00";

const monthlyTiers: { id: MonthlyTierId; amount: number; href: string; popular?: boolean }[] = [
  { id: "bronze", amount: 5, href: "https://buy.stripe.com/8x23cueJM7jfaK14XB5os00" },
  { id: "silver", amount: 10, href: "https://buy.stripe.com/9B600i31432ZcS93Tx5os01", popular: true },
  { id: "gold", amount: 20, href: "https://buy.stripe.com/bJe8wOgRU7jf3hzblZ5os02" },
  { id: "platinum", amount: 50, href: "https://buy.stripe.com/4gMaEW6dg9rndWd9dR5os03" },
  { id: "titanium", amount: 100, href: "https://buy.stripe.com/8x29AS0SWavr5pH89N5os04" },
  { id: "diamond", amount: 250, href: "https://buy.stripe.com/00w4gygRU473bO50Hl5os05" },
];

const corporateTiers: { id: CorporateTierId; amount: number; href: string }[] = [
  { id: "corporateBronze", amount: 500, href: "https://buy.stripe.com/5kQbJ00SWgTP9FX89N5os06" },
  { id: "corporateSilver", amount: 1000, href: "https://buy.stripe.com/7sY6oGeJM6fb2dvfCf5os07" },
  { id: "corporateGold", amount: 2000, href: "https://buy.stripe.com/28EfZggRU9rn3hzfCf5os08" },
  { id: "corporatePlatinum", amount: 4000, href: "https://buy.stripe.com/4gMeVc59cavrdWdfCf5os09" },
];

const sponsorshipMilestones: { id: MilestoneId; goal: number }[] = [
  { id: "dedicatedCi", goal: SPONSOR_MONTHLY_GOAL_EUR },
];

const cryptoWallets: { id: string; name: string; symbol: string; address: string; qr: string }[] = [
  {
    id: "btc",
    name: "Bitcoin",
    symbol: "BTC",
    address: "bc1qgjn7adzlpm2c3u2dfqw9rz7p4rqu64a659a2fk",
    qr: "/assets/qr/btc.svg",
  },
  {
    id: "eth",
    name: "Ethereum",
    symbol: "ETH",
    address: "0xC6a433aE2F156F22367208036CBA56A8d3e688FD",
    qr: "/assets/qr/eth.svg",
  },
  {
    id: "ltc",
    name: "Litecoin",
    symbol: "LTC",
    address: "ltc1q05xw2ecvjmw2p9wqrzkylzncefq9aq396avsc0",
    qr: "/assets/qr/ltc.svg",
  },
  {
    id: "xmr",
    name: "Monero",
    symbol: "XMR",
    address: "4984P99uBgq8hvwTwEBdjWESi1uhrAQwENDqyaL3VGjLASFc4q2u9MEG4CaiXFp4cjhFndLsjoWkX6QZkihLMTcCRa6cnwr",
    qr: "/assets/qr/xmr.svg",
  },
];

const inlineLink = "font-semibold text-pumpkin underline underline-offset-3 hover:text-fg";

function SponsorCard({
  sponsor,
  showTier,
  size = "sm",
}: {
  sponsor: SponsorItem;
  showTier: boolean;
  size?: CardSize;
}) {
  const { t } = useI18n();
  const avatarSize = size === "lg" ? "size-14 text-base" : size === "md" ? "size-12 text-sm" : "size-10 text-sm";
  const avatarPx = size === "lg" ? 56 : size === "md" ? 48 : 40;
  const padding = size === "lg" ? "gap-4 px-5 py-4" : size === "md" ? "gap-3.5 px-4 py-3.5" : "gap-3 px-4 py-3";
  const nameSize = size === "lg" ? "text-lg font-extrabold" : "font-bold";

  if (sponsor.is_private) {
    return (
      <div className={`flex items-center border-2 border-dashed border-white/15 ${padding}`}>
        <span
          aria-hidden="true"
          className={`grid shrink-0 place-items-center bg-white/5 font-mono text-muted ${avatarSize}`}
        >
          ?
        </span>
        <span className="text-muted">{t.sponsor.partners.private}</span>
      </div>
    );
  }

  const body = (
    <>
      {hasSafeUrl(sponsor.avatar_url) ? (
        <img
          src={sponsor.avatar_url}
          alt=""
          width={avatarPx}
          height={avatarPx}
          className={`shrink-0 bg-surface ${avatarSize}`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`grid shrink-0 place-items-center bg-pumpkin/15 font-mono font-bold text-pumpkin ${avatarSize}`}
        >
          {sponsorInitials(sponsor.name)}
        </span>
      )}
      <span className="min-w-0">
        <span className={`block truncate ${nameSize}`}>{sponsor.name}</span>
        {showTier && sponsor.tier && <span className="block text-xs text-muted">{sponsor.tier}</span>}
      </span>
    </>
  );

  const border = size === "lg" ? "border-2 border-pumpkin/40" : "border-2 border-white/15";
  const shape = `flex items-center bg-ink ${border} ${padding}`;

  return hasSafeUrl(sponsor.url) ? (
    <a href={sponsor.url} target="_blank" rel="noopener" className={`${shape} transition-colors hover:border-pumpkin`}>
      {body}
    </a>
  ) : (
    <div className={shape}>{body}</div>
  );
}

function SponsorGrid({
  sponsors,
  showTier,
  size = "sm",
}: {
  sponsors: SponsorItem[];
  showTier: boolean;
  size?: CardSize;
}) {
  const gridCols =
    size === "lg"
      ? "grid gap-4 sm:grid-cols-2"
      : size === "md"
        ? "grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
        : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <ul className={gridCols}>
      {sponsors.map((sponsor, index) => (
        <li key={`${sponsor.name}-${index}`}>
          <SponsorCard sponsor={sponsor} showTier={showTier} size={size} />
        </li>
      ))}
    </ul>
  );
}

export default function Sponsor() {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<Tab>("current");
  const [sponsors, setSponsors] = useState<SponsorState | null>(null);
  const [failed, setFailed] = useState(false);
  const [copiedWallet, setCopiedWallet] = useState<string | null>(null);
  const locale = languageTag(lang);
  const euros = (amount: number) => formatCurrency(amount, locale, "EUR");

  const copyAddress = (id: string, address: string) => {
    navigator.clipboard?.writeText(address).then(() => {
      setCopiedWallet(id);
      window.setTimeout(() => {
        setCopiedWallet((prev) => (prev === id ? null : prev));
      }, 2000);
    });
  };

  useEffect(() => {
    let cancelled = false;
    fetchSponsors()
      .then((data) => {
        if (!cancelled) setSponsors(data);
      })
      .catch((error: unknown) => {
        console.error("Error loading sponsors from API:", error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const current = sponsors?.current ?? [];
  const past = sponsors?.past ?? [];
  const hasCorporate = current.some((sponsor) => isCorporateTier(sponsor.tier_slug));
  const groups = tierOrder
    .map((tier) => ({
      ...tier,
      sponsors: current.filter((sponsor) => (sponsor.tier_slug || "tier-bronze") === tier.slug),
    }))
    .filter((group) => group.sponsors.length > 0);

  return (
    <>
      <section className="mx-auto max-w-325 px-5 pt-14 md:px-8 md:pt-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="text-[clamp(2.6rem,6vw,5rem)] leading-[0.98] font-extrabold tracking-[-0.015em]">
              {t.sponsor.title}
              <span className="text-pumpkin">.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-muted md:text-xl">{t.sponsor.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {sponsors && current.length > 0 && (
              <span className="inline-flex items-center gap-2 border-2 border-white/15 bg-ink px-4 py-2.5 font-mono text-xs text-muted">
                <HeartIcon className="size-3.5 text-pumpkin" />
                {formatMessage(t.sponsor.activeCount, { count: String(current.length) })}
              </span>
            )}
            <a
              href={CUSTOMER_PORTAL_URL}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center border-2 border-white/20 bg-surface px-4 py-2.5 text-sm font-bold text-fg transition-colors hover:border-pumpkin hover:text-pumpkin"
            >
              {t.sponsor.manage}
            </a>
          </div>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {t.sponsor.impact.map((item, index) => (
            <div key={item.title} className="border-2 border-white/15 bg-surface p-5">
              <p className="font-mono text-xs tracking-wider text-pumpkin uppercase">0{index + 1}</p>
              <h2 className="mt-2 text-lg font-extrabold">{item.title}</h2>
              <p className="mt-2 text-sm text-muted">
                {rich(item.body, {
                  tracker: (text) => (
                    <a href={withBase("/tracker/")} className={inlineLink}>
                      {text}
                    </a>
                  ),
                })}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-4">
          {sponsorshipMilestones.map((milestone) => {
            const copy = t.sponsor.milestone.items[milestone.id];
            const monthlyTotal = sponsors ? monthlySponsorTotal(current) : null;
            const reached = monthlyTotal !== null && monthlyTotal >= milestone.goal;
            const remaining = monthlyTotal !== null ? Math.max(0, milestone.goal - monthlyTotal) : null;
            const percent = monthlyTotal !== null ? Math.min(100, Math.round((monthlyTotal / milestone.goal) * 100)) : 0;

            return (
              <div
                key={milestone.id}
                className={`border-2 bg-surface p-6 ${reached ? "border-success/60" : "border-pumpkin/50"}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="font-mono text-xs tracking-wider text-pumpkin uppercase">
                        {t.sponsor.milestone.eyebrow}
                      </p>
                      {reached && (
                        <span className="bg-success px-1.5 py-0.5 font-mono text-[0.65rem] font-bold tracking-wider text-black uppercase">
                          {t.sponsor.milestone.reached}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-xl font-extrabold md:text-2xl">{copy.title}</h2>
                    <p className="mt-1 max-w-2xl text-sm text-muted">{copy.description}</p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="font-mono text-lg font-extrabold tracking-tight text-fg">
                      {monthlyTotal !== null
                        ? formatMessage(t.sponsor.milestone.progress, {
                            current: euros(monthlyTotal),
                            goal: euros(milestone.goal),
                          })
                        : formatMessage(t.sponsor.milestone.goalOnly, {
                            goal: euros(milestone.goal),
                          })}
                    </p>
                    {monthlyTotal !== null && remaining !== null && (
                      <p className={`mt-0.5 font-mono text-xs ${reached ? "text-success" : "text-muted"}`}>
                        {reached
                          ? t.sponsor.milestone.reached
                          : formatMessage(t.sponsor.milestone.remaining, {
                              amount: euros(remaining),
                            })}
                      </p>
                    )}
                  </div>
                </div>

                <div
                  role="progressbar"
                  aria-label={copy.title}
                  aria-valuemin={0}
                  aria-valuemax={milestone.goal}
                  aria-valuenow={monthlyTotal !== null ? Math.min(monthlyTotal, milestone.goal) : 0}
                  aria-valuetext={
                    monthlyTotal !== null
                      ? formatMessage(t.sponsor.milestone.progress, {
                          current: euros(monthlyTotal),
                          goal: euros(milestone.goal),
                        })
                      : undefined
                  }
                  className="mt-4 h-3 w-full overflow-hidden border-2 border-white/15 bg-ink"
                >
                  <div
                    className={`h-full transition-[width] duration-500 ${reached ? "bg-success" : "bg-pumpkin"}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-325 px-5 pt-12 md:px-8 md:pt-16">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h2 className="text-3xl font-extrabold md:text-4xl">{t.sponsor.community.title}</h2>
          <p className="text-muted">{t.sponsor.community.description}</p>
        </div>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {monthlyTiers.map((tier) => (
            <li key={tier.id}>
              <a
                href={tier.href}
                aria-label={formatMessage(t.sponsor.selectTierLabel, {
                  tier: t.sponsor.tiers[tier.id],
                  amount: euros(tier.amount),
                })}
                className={`group flex h-full flex-col border-2 bg-surface p-5 transition-colors hover:border-pumpkin hover:bg-pumpkin hover:text-black focus-visible:border-pumpkin focus-visible:outline-none ${
                  tier.popular ? "border-pumpkin" : "border-white/15"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs tracking-wider text-muted uppercase group-hover:text-black/70">
                    {t.sponsor.tiers[tier.id]}
                  </span>
                  {tier.popular && (
                    <span className="bg-pumpkin px-1.5 py-0.5 font-mono text-[0.65rem] font-bold tracking-wider text-black uppercase group-hover:bg-black group-hover:text-pumpkin">
                      {t.sponsor.popular}
                    </span>
                  )}
                </div>
                <span className="mt-3 text-4xl font-extrabold tracking-[-0.02em]">{euros(tier.amount)}</span>
                <span className="text-sm text-muted group-hover:text-black/70">{t.sponsor.perMonth}</span>
                <span className="mt-3 text-xs text-muted group-hover:text-black/80">{t.sponsor.monthlyPerks[tier.id]}</span>
                <span className="mt-auto pt-5 text-sm font-bold text-pumpkin group-hover:text-black">
                  {t.sponsor.selectTier}
                </span>
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-2 border-white/15 bg-ink px-5 py-4 md:px-6">
          <div>
            <h3 className="font-extrabold text-fg">{t.sponsor.oneTime.title}</h3>
            <p className="mt-0.5 text-sm text-muted">{t.sponsor.oneTime.description}</p>
          </div>
          <a
            href={SPONSOR_URL}
            target="_blank"
            rel="noopener"
            className="inline-flex shrink-0 items-center border-2 border-pumpkin bg-surface px-4 py-2 text-sm font-bold text-pumpkin transition-colors hover:bg-pumpkin hover:text-black"
          >
            {t.sponsor.oneTime.cta}
          </a>
        </div>

        <div className="mt-8 border-2 border-white/15 bg-ink p-5 md:p-6">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
            <h3 className="text-xl font-extrabold text-fg md:text-2xl">{t.sponsor.crypto.title}</h3>
            <p className="text-sm text-muted">{t.sponsor.crypto.description}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cryptoWallets.map((wallet) => {
              const isCopied = copiedWallet === wallet.id;
              return (
                <div key={wallet.id} className="flex flex-col border-2 border-white/15 bg-surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-fg">{wallet.name}</span>
                    <span className="bg-pumpkin/15 px-2 py-0.5 font-mono text-xs font-bold text-pumpkin">
                      {wallet.symbol}
                    </span>
                  </div>
                  <div className="my-4 flex justify-center">
                    <img
                      src={withBase(wallet.qr)}
                      alt={formatMessage(t.sponsor.crypto.qrAlt, { coin: wallet.name })}
                      width={160}
                      height={160}
                      loading="lazy"
                      className="size-40 bg-white p-1.5"
                    />
                  </div>
                  <code className="mb-3 block break-all border border-white/10 bg-ink px-2.5 py-2 font-mono text-xs text-muted select-all">
                    {wallet.address}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyAddress(wallet.id, wallet.address)}
                    className={`mt-auto cursor-pointer border-2 px-3 py-2 text-xs font-bold transition-colors ${
                      isCopied
                        ? "border-success bg-success/15 text-success"
                        : "border-pumpkin/60 bg-ink text-pumpkin hover:border-pumpkin hover:bg-pumpkin hover:text-black"
                    }`}
                  >
                    {isCopied ? t.sponsor.crypto.copied : t.sponsor.crypto.copy}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="corporate" className="mx-auto max-w-325 px-5 py-12 md:px-8 md:py-16">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h2 className="text-3xl font-extrabold md:text-4xl">{t.sponsor.corporate.title}</h2>
          <p className="max-w-xl text-muted">{t.sponsor.corporate.description}</p>
        </div>
        <ul className="border-t-3 border-pumpkin">
          {corporateTiers.map((tier) => (
            <li
              key={tier.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-b border-white/10 py-4 md:grid-cols-[14rem_minmax(0,1fr)_10rem_8rem]"
            >
              <span className="font-extrabold">{t.sponsor.tiers[tier.id]}</span>
              <span className="col-start-1 text-sm text-muted md:col-start-auto md:text-base">
                {t.sponsor.corporatePerks[tier.id]}
              </span>
              <span className="col-start-1 font-mono text-sm text-muted md:col-start-auto">
                {formatMessage(t.sponsor.monthlyPrice, { amount: euros(tier.amount) })}
              </span>
              <a
                href={tier.href}
                aria-label={formatMessage(t.sponsor.corporate.selectLabel, {
                  tier: t.sponsor.tiers[tier.id],
                  amount: euros(tier.amount),
                })}
                className="col-start-2 row-span-3 row-start-1 font-bold text-pumpkin hover:text-fg md:col-start-auto md:row-span-1 md:row-start-auto md:text-right"
              >
                {t.sponsor.corporate.select}
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-2 border-dashed border-white/15 bg-surface/60 px-5 py-4 text-sm text-muted">
          <p>{t.sponsor.corporate.invoiceNote}</p>
          <a href={MATRIX_URL} target="_blank" rel="noopener" className={inlineLink}>
            {t.sponsor.corporate.contact}
          </a>
        </div>
      </section>

      <section className="border-t-3 border-pumpkin bg-surface">
        <div className="mx-auto max-w-325 px-5 py-12 md:px-8 md:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div>
              <h2 className="text-3xl font-extrabold md:text-4xl">{t.sponsor.partners.title}</h2>
              <p className="mt-2 text-muted">
                {tab === "current" ? t.sponsor.partners.description : t.sponsor.partners.pastDescription}
              </p>
            </div>
            <div
              role="tablist"
              aria-label={t.sponsor.partners.list}
              className="inline-grid grid-cols-2 border-2 border-white/20 font-mono text-sm"
            >
              {(["current", "past"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`sponsors-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={`sponsors-panel-${id}`}
                  onClick={() => setTab(id)}
                  className={`cursor-pointer px-4 py-2 transition-colors ${tab === id ? "bg-fg text-black" : "text-muted hover:text-fg"}`}
                >
                  {id === "current"
                    ? `${t.sponsor.partners.active}${sponsors ? ` · ${current.length}` : ""}`
                    : `${t.sponsor.partners.past}${sponsors ? ` · ${past.length}` : ""}`}
                </button>
              ))}
            </div>
          </div>

          {failed ? (
            <p className="border-l-3 border-danger bg-danger/10 px-4 py-3 text-danger">
              {t.sponsor.partners.loadError}
            </p>
          ) : !sponsors ? (
            <p className="text-muted">{t.sponsor.partners.loading}</p>
          ) : (
            <>
              <div id="sponsors-panel-current" role="tabpanel" aria-labelledby="sponsors-tab-current" hidden={tab !== "current"}>
                {!hasCorporate && (
                  <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-2 border-dashed border-pumpkin/50 bg-ink px-5 py-4">
                    <div>
                      <p className="font-mono text-xs tracking-wider text-pumpkin uppercase">
                        {t.sponsor.founding.eyebrow}
                      </p>
                      <p className="mt-1 font-bold text-fg">{t.sponsor.founding.title}</p>
                      <p className="mt-0.5 text-sm text-muted">{t.sponsor.founding.body}</p>
                    </div>
                    <a
                      href="#corporate"
                      className="inline-flex shrink-0 items-center border-2 border-pumpkin bg-pumpkin px-4 py-2 text-sm font-bold text-black transition-colors hover:bg-fg"
                    >
                      {t.sponsor.founding.cta}
                    </a>
                  </div>
                )}

                {groups.length === 0 ? (
                  <p className="text-muted">{t.sponsor.partners.noCurrent}</p>
                ) : (
                  <div className="grid gap-8">
                    {groups.map((group) => (
                      <div key={group.slug}>
                        <h3 className="mb-3 flex items-baseline gap-3 text-lg font-extrabold">
                          {t.sponsor.tiers[group.id]}
                          <span className="font-mono text-sm font-normal text-muted">{group.sponsors.length}</span>
                        </h3>
                        <SponsorGrid sponsors={group.sponsors} showTier={false} size={group.size} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div id="sponsors-panel-past" role="tabpanel" aria-labelledby="sponsors-tab-past" hidden={tab !== "past"}>
                {past.length === 0 ? (
                  <p className="text-muted">{t.sponsor.partners.noPast}</p>
                ) : (
                  <SponsorGrid sponsors={past} showTier />
                )}
              </div>
            </>
          )}

          <div className="mt-10 border-t border-white/10 pt-8">
            <h3 className="mb-3 text-lg font-extrabold">{t.sponsor.infra.title}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <a
                href="https://signpath.io/"
                target="_blank"
                rel="noopener"
                className="flex items-center gap-4 border-2 border-white/15 bg-ink px-5 py-4 transition-colors hover:border-pumpkin"
              >
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center bg-pumpkin/15 font-mono text-sm font-bold text-pumpkin"
                >
                  SP
                </span>
                <span className="min-w-0">
                  <span className="block font-extrabold">SignPath.io &amp; SignPath Foundation</span>
                  <span className="block text-xs text-muted">{t.sponsor.infra.signpath}</span>
                </span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-325 gap-6 px-5 py-12 text-sm text-muted md:px-8">
        <div className="grid max-w-4xl gap-4 border-t border-white/10 pt-8">
          <h3 className="text-lg font-bold text-fg">{t.sponsor.terms.title}</h3>
          {([t.sponsor.terms.digital, t.sponsor.terms.corporate, t.sponsor.terms.billing, t.sponsor.terms.refund, t.sponsor.terms.signing]).map(
            (paragraph) => (
              <p key={paragraph}>
                {rich(paragraph, {
                  b: (text) => <span className="font-bold text-fg">{text}</span>,
                  portal: (text) => (
                    <a href={CUSTOMER_PORTAL_URL} target="_blank" rel="noopener" className={inlineLink}>
                      {text}
                    </a>
                  ),
                  signpath: (text) => (
                    <a href="https://signpath.io/" target="_blank" rel="noopener" className={inlineLink}>
                      {text}
                    </a>
                  ),
                  foundation: (text) => (
                    <a href="https://signpath.org/" target="_blank" rel="noopener" className={inlineLink}>
                      {text}
                    </a>
                  ),
                })}
              </p>
            ),
          )}
        </div>
      </section>
    </>
  );
}
