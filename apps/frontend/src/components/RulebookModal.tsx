import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  X,
  Search,
  ChevronDown,
  ChevronUp,
  Dice5,
  Landmark,
  Home,
  ArrowLeftRight,
  ShieldAlert,
  Sparkles,
  Scale,
  Coins,
} from 'lucide-react';
import { STANDARD_CHANCE_CARDS, STANDARD_COMMUNITY_CHEST_CARDS } from '@monopoly/shared';

interface RulebookModalProps {
  open: boolean;
  onClose: () => void;
}

interface RuleSection {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  title: string;
  keywords: string;
  points: string[];
  table?: { headers: string[]; rows: string[][] };
}

const RULE_SECTIONS: RuleSection[] = [
  {
    id: 'setup',
    icon: Coins,
    color: 'from-amber-400 to-orange-500',
    title: '1. Game Setup & Financial Constants',
    keywords: 'setup start cash 1500 go 200 bank 32 houses 12 hotels decks 16',
    points: [
      'Every player begins on GO with $1,500; all properties start unowned.',
      'The Bank holds 32 Houses and 12 Hotels (never exceeded), plus separate shuffled 16-card Chance and Community Chest decks.',
      'Play proceeds clockwise; bankrupt or eliminated players cannot take further turns.',
    ],
    table: {
      headers: ['Rule Item', 'Official Default Value'],
      rows: [
        ['Starting Cash', '$1,500 per player'],
        ['GO Salary (Land or Pass Forward)', '+$200 (never for Jail or backward move)'],
        ['Income Tax (Flat Official)', '$200 to Bank'],
        ['Luxury Tax', '$100 to Bank'],
        ['Jail Release Fee', '$50 to Bank'],
        ['Building Pool Limits', '32 Houses / 12 Hotels max'],
        ['Sell Houses / Hotels Refund', '50% of printed building cost'],
        ['Unmortgage Cost', 'Mortgage principal + 10% interest'],
      ],
    },
  },
  {
    id: 'dice',
    icon: Dice5,
    color: 'from-sky-400 to-blue-600',
    title: '2. Turn, Dice & GO Movement',
    keywords: 'dice roll doubles 3 consecutive go 200 forward backward jail',
    points: [
      'Roll two 6-sided dice and move clockwise by the total; resolve the destination immediately.',
      'Rolling doubles grants an extra roll after resolving the space. Three consecutive doubles in one turn send you directly to Jail without moving or collecting GO.',
      'Leaving Jail by rolling doubles moves you by the rolled total but does NOT grant an extra roll.',
      'Collecting $200 GO salary applies once per qualifying forward crossing (including forward Chance/Chest movement), never for moving backward or going directly to Jail.',
    ],
  },
  {
    id: 'rent',
    icon: Landmark,
    color: 'from-emerald-400 to-green-600',
    title: '3. Buying, Auctions & Property Rent',
    keywords: 'buy auction rent street railroad 25 50 100 200 utility 4x 10x mortgaged',
    points: [
      'When landing on an unowned property, buy it at printed price or decline — declined properties go to an immediate Bank auction where all active players (including you) may bid.',
      'Streets: Base rent normally; 2× base rent when you own the complete color group with no buildings; printed house/hotel rent once built.',
      'Railroads: $25 (1 owned), $50 (2), $100 (3), $200 (4). Utilities: 4× dice total (1 owned) or 10× dice total (both owned).',
      'Chance cards to Nearest Railroad charge 2× normal rent; Nearest Utility charges 10× a fresh roll.',
      'No rent is collected on mortgaged properties. Players in Jail may still collect rent.',
    ],
    table: {
      headers: ['Asset Type', 'Condition', 'Rent / Example'],
      rows: [
        ['Street', 'Unimproved (Partial Set)', 'Printed base rent (e.g. $50)'],
        ['Street', 'Unimproved (Full Color Set)', '2× base rent (e.g. $100)'],
        ['Street', '1–4 Houses / Hotel', 'Printed tier (e.g. $200–$2,000)'],
        ['Railroad', '1 / 2 / 3 / 4 Owned', '$25 / $50 / $100 / $200'],
        ['Utility', '1 Owned / Both Owned', '4× dice (roll 7 → $28) / 10× dice ($70)'],
      ],
    },
  },
  {
    id: 'building',
    icon: Home,
    color: 'from-teal-400 to-emerald-600',
    title: '4. Building, Selling & Mortgages',
    keywords: 'build even evenly hotel 4 houses sell 50% mortgage unmortgage 10% interest',
    points: [
      'You must own every property in a color group with zero mortgaged deeds before building.',
      'Build & sell evenly: a property cannot get a 2nd house until all others in that group have 1, and so on up to 4 houses → 1 Hotel (returning 4 houses to the Bank).',
      'Physical supply: maximum 32 Houses and 12 Hotels in the Bank. Breaking a Hotel down into 4 Houses requires 4 Houses available in the Bank.',
      'All buildings in a color group must be sold at 50% cost before any property in that group can be mortgaged.',
      'Unmortgaging costs the mortgage principal + 10% interest (rounded up).',
    ],
  },
  {
    id: 'jail',
    icon: ShieldAlert,
    color: 'from-rose-400 to-red-600',
    title: '5. Jail Mechanics',
    keywords: 'jail visiting bail 50 doubles 3 attempts get out of jail free',
    points: [
      'You enter Jail by landing on Go To Jail, drawing a Go To Jail card, or rolling 3 consecutive doubles. "Just Visiting" has no penalty.',
      '3 ways to leave Jail: (1) Pay $50 bail, (2) Use a Get Out of Jail Free card, or (3) Attempt to roll doubles (up to 3 turns).',
      'If you fail to roll doubles on your 3rd turn in Jail, you pay $50 bail and move forward by that 3rd roll.',
      'While in Jail, you may still collect rent, trade, buy/sell buildings, mortgage/unmortgage, and bid in auctions.',
    ],
  },
  {
    id: 'trading-bankruptcy',
    icon: ArrowLeftRight,
    color: 'from-violet-400 to-purple-600',
    title: '6. Trading, Raising Money & Bankruptcy',
    keywords: 'trade cash properties jail card raising money debt bankruptcy creditor bank',
    points: [
      'Players may trade properties, cash, and Get Out of Jail Free cards between turns (no loans or IOUs).',
      'Properties in a color group with buildings cannot be traded until all buildings in that group are sold.',
      'Raising Money: before declaring bankruptcy on a debt, sell houses/hotels (50%), mortgage unimproved deeds, or trade.',
      'Bankruptcy to Another Player: remaining cash, deeds (preserving mortgage state), and Get Out of Jail Free cards transfer to the creditor.',
      'Bankruptcy to the Bank: buildings return to Bank supply, deeds return unmortgaged/unowned, and Jail Free cards return to the deck. Last solvent player wins!',
    ],
  },
  {
    id: 'official-vs-house',
    icon: Scale,
    color: 'from-indigo-400 to-cyan-600',
    title: '7. Official Rules vs Optional House Rules',
    keywords: 'official house rules free parking jackpot auction decline income tax flat 10%',
    points: [
      'Official Rules (Enabled by Default): $1,500 starting cash, Free Parking awards $0 (no jackpot/taxes), unbought properties go to auction when declined, and Income Tax is $200 flat.',
      'Optional House Rules (Disabled by Default, configurable in Match Setup): Free Parking Jackpot pot, Taxes routed to Free Parking, Classic 10% Net Worth Income Tax, or skipping auctions.',
    ],
  },
];

export const RulebookModal: React.FC<RulebookModalProps> = ({ open, onClose }) => {
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    setup: true,
    dice: true,
    rent: false,
    building: false,
    jail: false,
    'trading-bankruptcy': false,
    'official-vs-house': false,
    cards: false,
  });

  const q = search.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!q) return RULE_SECTIONS;
    return RULE_SECTIONS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q) ||
        s.points.some((p) => p.toLowerCase().includes(q))
    );
  }, [q]);

  const filteredChance = useMemo(
    () =>
      q
        ? STANDARD_CHANCE_CARDS.filter((c) => c.text.toLowerCase().includes(q))
        : STANDARD_CHANCE_CARDS,
    [q]
  );

  const filteredChest = useMemo(
    () =>
      q
        ? STANDARD_COMMUNITY_CHEST_CARDS.filter((c) => c.text.toLowerCase().includes(q))
        : STANDARD_COMMUNITY_CHEST_CARDS,
    [q]
  );

  const toggleSection = (id: string) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const jumpToSection = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
    const el = document.getElementById(`rule-sec-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-3 sm:p-4 gs-modal-overlay-in"
      onClick={onClose}
    >
      <div
        className="gs-surface w-full max-w-3xl max-h-[88vh] overflow-y-auto bg-[#14192e] border-2 border-amber-300/60 rounded-[28px] p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] text-white space-y-4 gs-modal-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-white/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center border-2 border-slate-950 shadow">
                  <BookOpen className="w-5 h-5 text-slate-950" />
                </div>
                <div>
                  <h2 className="font-['Lilita_One',sans-serif] text-xl sm:text-2xl tracking-wide text-amber-300">
                    RULE BOOK / HOW TO PLAY
                  </h2>
                  <p className="text-[11px] text-slate-300 font-semibold">
                    Official GreedStreet Classic Rules &amp; Card Reference (16 Chance + 16 Chest)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center transition-colors"
                aria-label="Close rulebook"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rules, rents, Jail, auctions, or card text..."
                className="w-full pl-9 pr-4 py-2 rounded-full bg-black/35 border border-white/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-300"
              />
            </div>

            {/* Table of Contents */}
            <div className="flex flex-wrap gap-1.5">
              {RULE_SECTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => jumpToSection(s.id)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-amber-400/20 border border-white/15 text-[10px] font-bold text-amber-200 transition-colors"
                >
                  {s.title}
                </button>
              ))}
              <button
                type="button"
                onClick={() => jumpToSection('cards')}
                className="px-2.5 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-[10px] font-bold text-amber-200 transition-colors"
              >
                8. Chance &amp; Chest Cards (32)
              </button>
            </div>

            {/* Expandable Rule Sections */}
            <div className="space-y-2.5">
              {filteredSections.map((sec) => {
                const Icon = sec.icon;
                const isOpen = Boolean(q) || Boolean(expandedIds[sec.id]);
                return (
                  <div
                    key={sec.id}
                    id={`rule-sec-${sec.id}`}
                    className="rounded-2xl bg-white/5 border border-white/15 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(sec.id)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br ${sec.color} flex items-center justify-center border border-slate-950 shadow`}
                        >
                          <Icon className="w-4 h-4 text-white" />
                        </div>
                        <h3 className="font-['Fredoka',sans-serif] text-sm font-bold text-amber-200">
                          {sec.title}
                        </h3>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-300 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-300 shrink-0" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-3.5 pt-1 space-y-2.5 border-t border-white/10">
                        <ul className="space-y-1 text-xs text-slate-200 leading-relaxed list-disc pl-4">
                          {sec.points.map((pt) => (
                            <li key={pt}>{pt}</li>
                          ))}
                        </ul>
                        {sec.table && (
                          <div className="overflow-x-auto rounded-xl border border-white/15 bg-black/30">
                            <table className="w-full text-left text-[11px]">
                              <thead className="bg-white/10 text-amber-200 font-bold">
                                <tr>
                                  {sec.table.headers.map((h) => (
                                    <th key={h} className="px-3 py-1.5">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/10 text-slate-200">
                                {sec.table.rows.map((r, idx) => (
                                  <tr key={idx}>
                                    {r.map((cell, ci) => (
                                      <td key={ci} className="px-3 py-1.5">
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* 8. Official Card Reference (16 Chance + 16 Community Chest) */}
              {(filteredChance.length > 0 || filteredChest.length > 0) && (
                <div
                  id="rule-sec-cards"
                  className="rounded-2xl bg-white/5 border border-white/15 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection('cards')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 flex items-center justify-center border border-slate-950 shadow">
                        <Sparkles className="w-4 h-4 text-white" />
                      </div>
                      <h3 className="font-['Fredoka',sans-serif] text-sm font-bold text-amber-200">
                        8. Chance ({filteredChance.length}/16) &amp; Community Chest ({filteredChest.length}/16) Cards
                      </h3>
                    </div>
                    {q || expandedIds.cards ? (
                      <ChevronUp className="w-4 h-4 text-slate-300 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                  </button>

                  {(q || expandedIds.cards) && (
                    <div className="px-4 pb-3.5 pt-2 grid sm:grid-cols-2 gap-3 border-t border-white/10">
                      <div className="space-y-1.5">
                        <p className="text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                          Chance Deck (16 Cards)
                        </p>
                        <ol className="space-y-1 text-[11px] text-slate-200 list-decimal pl-4">
                          {filteredChance.map((c) => (
                            <li key={c.id}>{c.text}</li>
                          ))}
                        </ol>
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-extrabold text-sky-300 uppercase tracking-wider">
                          Community Chest Deck (16 Cards)
                        </p>
                        <ol className="space-y-1 text-[11px] text-slate-200 list-decimal pl-4">
                          {filteredChest.map((c) => (
                            <li key={c.id}>{c.text}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
  );
};
