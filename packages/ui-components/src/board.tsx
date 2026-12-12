// GREEDSTREET - Exact 1990s Painted 2.5D Board Components

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ShieldAlert,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { Property, Player, GameState, PropertyGroup, UUID } from '@monopoly/shared';
import {
  PropertyType as PropertyTypeEnum,
  PropertyGroup as PropertyGroupEnum,
  WORLD_EDITIONS,
  formatMoney,
} from '@monopoly/shared';
import {
  CubeDice3D,
  MiniHouse3D,
  MiniHotel3D,
  TreasureChestSVG,
  SteamTrainSVG,
  ElectricBulbSVG,
  WaterFaucetSVG,
  ChanceQuestionSVG,
  IncomeTaxDiamondSVG,
  JailCartoonSVG,
  GoToJailOfficerSVG,
  FreeParkingCarSVG,
  LuxuryTaxRingSVG,
} from './greedstreet-art';
import './board.css';

export type FlippedBoardCardType = 'chance' | 'communityChest' | 'incomeTax' | 'luxuryTax';

export type BoardThemeId =
  | 'mint-classic'
  | 'mint-glass'
  | 'frost-glass'
  | 'midnight-glass'
  | 'sapphire-glass'
  | 'royal-emerald'
  | 'sunset-vertical'
  | 'sakura-pastel'
  | 'obsidian-gold';

export const BOARD_THEMES: Array<{
  id: BoardThemeId;
  name: string;
  tag: string;
  description: string;
  swatch: string;
}> = [
    {
      id: 'mint-classic',
      name: 'Mint Classic',
      tag: 'Classic',
      description: 'Warm mint-cream felt & ivory tiles',
      swatch: 'linear-gradient(135deg, #eefaf4 0%, #6ee7b7 100%)',
    },
    {
      id: 'mint-glass',
      name: 'Mint Frost Glass',
      tag: 'Glass',
      description: 'Translucent mint-emerald frosted glass cards',
      swatch: 'linear-gradient(135deg, #d1fae5 0%, #34d399 100%)',
    },
    {
      id: 'frost-glass',
      name: 'iPhone Frost Glass',
      tag: 'Glass',
      description: 'Translucent icy frosted glass tiles',
      swatch: 'linear-gradient(135deg, #f0f9ff 0%, #7dd3fc 100%)',
    },
    {
      id: 'midnight-glass',
      name: 'Midnight Neon Glass',
      tag: 'Glass',
      description: 'Smoked indigo glass with cyan highlights',
      swatch: 'linear-gradient(135deg, #0f172a 0%, #0284c7 100%)',
    },
    {
      id: 'sapphire-glass',
      name: 'Sapphire Ocean Glass',
      tag: 'Glass',
      description: 'Cool ocean-blue frosted glass tiles & center',
      swatch: 'linear-gradient(135deg, #1d4ed8 0%, #38bdf8 100%)',
    },
    {
      id: 'royal-emerald',
      name: 'Royal Emerald',
      tag: 'Luxury',
      description: 'Deep velvet emerald center & warm gold trim',
      swatch: 'linear-gradient(135deg, #065f46 0%, #facc15 100%)',
    },
    {
      id: 'sunset-vertical',
      name: 'Sunset Aurora',
      tag: 'Animated',
      description: 'Vertical animated warm rose-gold shimmer',
      swatch: 'linear-gradient(180deg, #fb923c 0%, #f43f5e 50%, #fbbf24 100%)',
    },
    {
      id: 'sakura-pastel',
      name: 'Sakura Blossom',
      tag: 'Pastel',
      description: 'Soft rose-petal cream tiles & spring felt',
      swatch: 'linear-gradient(135deg, #fff1f2 0%, #f9a8d4 100%)',
    },
    {
      id: 'obsidian-gold',
      name: 'Obsidian Gold',
      tag: 'Luxury',
      description: 'Sleek dark charcoal tiles with brushed gold trim',
      swatch: 'linear-gradient(135deg, #18181b 0%, #eab308 100%)',
    },
  ];

interface BoardProps {
  gameState: GameState;
  currentPlayer: Player;
  onPropertyClick?: (property: Property) => void;
  onActionClick?: (action: string, data?: unknown) => void;
  highlightedProperties?: UUID[];
  showAnimations?: boolean;
  diceRolling?: boolean;
  floatingCashEvents?: { id: string; text: string }[];
  externalFlippedDeck?: FlippedBoardCardType | null;
  onFlippedDeckChange?: (deck: FlippedBoardCardType | null) => void;
  animatedPositions?: Record<string, number>;
  canRollDice?: boolean;
  canEndTurn?: boolean;
  canInspectProperty?: boolean;
  inspectPropertyLabel?: string;
  isMyTurn?: boolean;
  boardNotification?: { id: string; text: string; tone: 'chance' | 'chest' | 'tax' } | null;
  activeRentAlert?: {
    id: string;
    propertyId: UUID;
    boardPosition: number;
    visitorName: string;
    ownerName: string;
    amount: number;
    isExpiring?: boolean;
  } | null;
  canCollectRent?: boolean;
  onDismissRentAlert?: () => void;
  boardTheme?: BoardThemeId;
  activeEmotes?: Record<string, { emoji: string; ts: number }>;
}

const GROUP_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroupEnum.BROWN]: '#7C3F1D',
  [PropertyGroupEnum.LIGHT_BLUE]: '#38BDF8',
  [PropertyGroupEnum.PINK]: '#EC4899',
  [PropertyGroupEnum.ORANGE]: '#F97316',
  [PropertyGroupEnum.RED]: '#EF4444',
  [PropertyGroupEnum.YELLOW]: '#FACC15',
  [PropertyGroupEnum.GREEN]: '#22C55E',
  [PropertyGroupEnum.DARK_BLUE]: '#1D6FB8',
  [PropertyGroupEnum.RAILROAD]: '#0F172A',
  [PropertyGroupEnum.UTILITY]: '#0EA5E9',
};

const GROUP_TEXT_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroupEnum.BROWN]: '#FFFFFF',
  [PropertyGroupEnum.LIGHT_BLUE]: '#0F172A',
  [PropertyGroupEnum.PINK]: '#FFFFFF',
  [PropertyGroupEnum.ORANGE]: '#FFFFFF',
  [PropertyGroupEnum.RED]: '#FFFFFF',
  [PropertyGroupEnum.YELLOW]: '#0F172A',
  [PropertyGroupEnum.GREEN]: '#FFFFFF',
  [PropertyGroupEnum.DARK_BLUE]: '#FFFFFF',
  [PropertyGroupEnum.RAILROAD]: '#FFFFFF',
  [PropertyGroupEnum.UTILITY]: '#FFFFFF',
};

function getContrastTextColor(hex: string): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return '#ffffff';
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68 ? '#0f172a' : '#ffffff';
}

/**
 * Exact (x%, y%) center coordinates inside the 1.55fr + 9*1fr + 1.55fr grid (total 12.1 units)
 * so persistent overlay pawns glide smoothly from space to space without DOM unmounting.
 */
function getTokenBoardPercent(
  pos: number,
  inJail: boolean,
  stackIndex: number,
  stackTotal: number
): { xPct: number; yPct: number } {
  const TOTAL = 12.1;
  const CORNER_CENTER = 0.775;
  const cornerLow = (CORNER_CENTER / TOTAL) * 100; // ~6.40%
  const cornerHigh = 100 - cornerLow; // ~93.60%
  const slotPct = (slot: number) => ((1.55 + (slot - 0.5)) / TOTAL) * 100;

  let xPct = cornerHigh;
  let yPct = cornerHigh;

  if (pos === 0) {
    xPct = cornerHigh;
    yPct = cornerHigh;
  } else if (pos > 0 && pos < 10) {
    xPct = slotPct(10 - pos);
    yPct = cornerHigh;
  } else if (pos === 10) {
    xPct = inJail ? cornerLow + 1.65 : cornerLow - 1.7;
    yPct = inJail ? cornerHigh - 2.0 : cornerHigh + 1.85;
  } else if (pos > 10 && pos < 20) {
    xPct = cornerLow;
    yPct = slotPct(20 - pos);
  } else if (pos === 20) {
    xPct = cornerLow;
    yPct = cornerLow;
  } else if (pos > 20 && pos < 30) {
    xPct = slotPct(pos - 20);
    yPct = cornerLow;
  } else if (pos === 30) {
    xPct = cornerHigh;
    yPct = cornerLow;
  } else {
    xPct = cornerHigh;
    yPct = slotPct(pos - 30);
  }

  if (stackTotal > 1) {
    const angle = (stackIndex / stackTotal) * Math.PI * 2 - Math.PI / 4;
    const radius = stackTotal > 3 ? 1.55 : 1.2;
    xPct += Math.cos(angle) * radius;
    yPct += Math.sin(angle) * radius;
  }

  return { xPct, yPct };
}

type BoardEdge = 'bottom' | 'left' | 'top' | 'right' | 'corner';

function getGridPlacement(pos: number): {
  gridColumn: number;
  gridRow: number;
  edge: BoardEdge;
} {
  if (pos === 0) return { gridColumn: 11, gridRow: 11, edge: 'corner' };
  if (pos > 0 && pos < 10) return { gridColumn: 11 - pos, gridRow: 11, edge: 'bottom' };
  if (pos === 10) return { gridColumn: 1, gridRow: 11, edge: 'corner' };
  if (pos > 10 && pos < 20) return { gridColumn: 1, gridRow: 11 - (pos - 10), edge: 'left' };
  if (pos === 20) return { gridColumn: 1, gridRow: 1, edge: 'corner' };
  if (pos > 20 && pos < 30) return { gridColumn: 1 + (pos - 20), gridRow: 1, edge: 'top' };
  if (pos === 30) return { gridColumn: 11, gridRow: 1, edge: 'corner' };
  return { gridColumn: 11, gridRow: 1 + (pos - 30), edge: 'right' };
}

function getSpecialIcon(property: Property, edge: BoardEdge) {
  const name = property.name.toLowerCase();
  if (property.type === PropertyTypeEnum.RAILROAD) {
    return <SteamTrainSVG className="tile-fluid-icon" />;
  }
  if (property.type === PropertyTypeEnum.UTILITY) {
    return name.includes('power') || name.includes('electric') ? (
      <ElectricBulbSVG className="tile-fluid-icon" />
    ) : (
      <WaterFaucetSVG className="tile-fluid-icon" />
    );
  }
  if (name.includes('chance')) {
    const chanceColor =
      edge === 'bottom'
        ? '#ec4899'
        : edge === 'top'
          ? '#0284c7'
          : '#f97316';
    return <ChanceQuestionSVG color={chanceColor} className="tile-fluid-icon" />;
  }
  if (name.includes('community')) {
    return <TreasureChestSVG className="tile-fluid-icon" />;
  }
  if (name.includes('luxury')) {
    return <LuxuryTaxRingSVG className="tile-fluid-icon" />;
  }
  if (name.includes('income')) {
    return <IncomeTaxDiamondSVG className="tile-fluid-icon" />;
  }
  return null;
}

/**
 * Off-centered vertical animated landmark silhouette matched to each property's original place name,
 * rendered cleanly in the bottom-right corner across all board editions without cluttering text.
 */
const PlaceCornerGraphic: React.FC<{ property: Property }> = React.memo(({ property }) => {
  const key = `${property.name} ${property.landmark ?? ''}`.toLowerCase();

  if (key.includes('taj') || key.includes('agra') || key.includes('lucknow')) {
    return (
      <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <path d="M18 4 C22 10, 26 14, 26 20 L10 20 C10 14, 14 10, 18 4 Z" />
        <rect x="6" y="20" width="24" height="24" rx="2" />
        <rect x="2" y="15" width="2.5" height="29" rx="1" />
        <rect x="31.5" y="15" width="2.5" height="29" rx="1" />
        <path d="M14 44 L14 31 C14 27, 22 27, 22 31 L22 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (
    key.includes('gate') ||
    key.includes('delhi') ||
    key.includes('mumbai') ||
    key.includes('connaught') ||
    key.includes('marine')
  ) {
    return (
      <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <rect x="5" y="10" width="26" height="34" rx="2" />
        <rect x="9" y="5" width="18" height="6" rx="1.5" />
        <path d="M13 44 L13 27 C13 21, 23 21, 23 27 L23 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (
    key.includes('jaipur') ||
    key.includes('hawa') ||
    key.includes('udaipur') ||
    key.includes('amritsar') ||
    key.includes('golden') ||
    key.includes('palace')
  ) {
    return (
      <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <polygon points="18,4 30,15 6,15" />
        <rect x="5" y="15" width="26" height="29" rx="2" />
        <circle cx="12" cy="23" r="2" fill="#ffffff" opacity="0.55" />
        <circle cx="18" cy="23" r="2" fill="#ffffff" opacity="0.55" />
        <circle cx="24" cy="23" r="2" fill="#ffffff" opacity="0.55" />
        <path d="M14 44 L14 33 C14 29, 22 29, 22 33 L22 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (
    key.includes('srinagar') ||
    key.includes('dal') ||
    key.includes('harbor') ||
    key.includes('sunset') ||
    key.includes('beach') ||
    key.includes('goa') ||
    key.includes('kerala')
  ) {
    return (
      <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <circle cx="24" cy="14" r="6" />
        <path d="M3 32 Q10 28 18 32 T33 32 L33 44 L3 44 Z" />
        <path d="M7 28 L27 28 L23 23 L11 23 Z" opacity="0.85" />
      </svg>
    );
  }

  if (key.includes('shimla') || key.includes('rishikesh') || key.includes('manali') || key.includes('bridge')) {
    return (
      <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <polygon points="12,12 24,42 2,42" />
        <polygon points="24,18 35,42 13,42" opacity="0.85" />
      </svg>
    );
  }

  if (
    key.includes('eiffel') ||
    key.includes('paris') ||
    key.includes('tokyo') ||
    key.includes('burj') ||
    key.includes('dubai') ||
    key.includes('champs')
  ) {
    return (
      <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <path d="M18 3 L22 20 L29 44 L7 44 L14 20 Z" />
        <rect x="12" y="25" width="12" height="3.5" rx="1" fill="#ffffff" opacity="0.55" />
        <path d="M14 44 L18 33 L22 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (key.includes('london') || key.includes('ben') || key.includes('piccadilly') || key.includes('oxford')) {
    return (
      <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <polygon points="18,3 24,14 12,14" />
        <rect x="11" y="14" width="14" height="30" rx="1.5" />
        <circle cx="18" cy="22" r="4" fill="#ffffff" opacity="0.6" />
      </svg>
    );
  }

  return (
    <svg className="tile-corner-place-art" viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
      <rect x="12" y="8" width="13" height="36" rx="1.5" />
      <rect x="16" y="3" width="5" height="6" rx="1" />
      <rect x="4" y="22" width="6" height="22" rx="1" />
      <rect x="27" y="18" width="6" height="26" rx="1" />
    </svg>
  );
});

interface BoardTileProps {
  property: Property;
  edge: BoardEdge;
  ownerColor?: string;
  ownerName?: string;
  freeParkingJackpot: number;
  highlighted: boolean;
  isStanding: boolean;
  boardTheme: BoardThemeId;
  onSelect: (property: Property) => void;
}

const BoardTile: React.FC<BoardTileProps> = React.memo(({
  property,
  edge,
  ownerColor,
  ownerName,
  freeParkingJackpot,
  highlighted,
  isStanding,
  boardTheme: _boardTheme,
  onSelect,
}) => {
  const groupColor = property.group ? GROUP_COLORS[property.group] : undefined;

  // Corner spaces
  if (edge === 'corner') {
    const pos = property.boardPosition;
    return (
      <button
        type="button"
        onClick={() => onSelect(property)}
        className={`monopoly-tile is-corner corner-${pos} ${highlighted ? 'is-highlighted' : ''} ${isStanding ? 'is-standing' : ''
          }`}
      >
        {pos === 0 && (
          <div className="corner-content corner-go">
            <span className="corner-sub">COLLECT $200</span>
            <span className="corner-go-title">GO</span>
            <ArrowLeft className="corner-go-arrow corner-fluid-svg" strokeWidth={3} />
          </div>
        )}
        {pos === 10 && (
          <div className="corner-content corner-jail">
            <span className="jail-side-label">JUST</span>
            <div className="jail-box">
              <JailCartoonSVG className="corner-jail-svg" />
            </div>
            <span className="jail-visiting">VISITING</span>
          </div>
        )}
        {pos === 20 && (
          <div className="corner-content corner-parking">
            <span className="corner-sub">FREE</span>
            <FreeParkingCarSVG className="corner-fluid-svg" />
            <span className="corner-sub">PARKING</span>
            {freeParkingJackpot > 0 && (
              <span className="jackpot-pill">{formatMoney(freeParkingJackpot)}</span>
            )}
          </div>
        )}
        {pos === 30 && (
          <div className="corner-content corner-gotojail">
            <span className="corner-sub">GO TO</span>
            <GoToJailOfficerSVG className="corner-fluid-svg" />
            <span className="corner-sub">JAIL</span>
          </div>
        )}
      </button>
    );
  }

  const isStreet = property.type === PropertyTypeEnum.STREET;

  return (
    <button
      type="button"
      onClick={() => onSelect(property)}
      className={`monopoly-tile edge-${edge} ${property.isMortgaged ? 'is-mortgaged' : ''} ${highlighted ? 'is-highlighted' : ''
        } ${isStanding ? 'is-standing' : ''}`}
    >
      {/* Bold Color Header with Crisp Wobble 2.5D Mini Houses / Hotel */}
      {isStreet && groupColor && (
        <div className="tile-color-bar" style={{ backgroundColor: groupColor }}>
          {property.houses > 0 && (
            <div
              className="tile-buildings"
              title={property.houses === 5 ? 'Hotel / Motel' : `${property.houses} House(s)`}
            >
              {property.houses === 5 ? (
                <span className="inline-flex items-center justify-center">
                  <MiniHotel3D className="tile-hotel-svg" />
                </span>
              ) : (
                <span className="tile-house-row">
                  {Array.from({ length: property.houses }, (_, idx) => (
                    <MiniHouse3D
                      key={idx}
                      className={`tile-house-svg ${property.houses >= 4 ? 'is-compact' : ''}`}
                    />
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner Indicator Strip */}
      {ownerColor && (
        <div
          className="tile-owner-strip"
          style={{ backgroundColor: ownerColor }}
          title={ownerName ? `Owned by ${ownerName}` : 'Owned'}
        />
      )}

      {isStreet && <PlaceCornerGraphic property={property} />}

      <div className="tile-inner">
        <span className="tile-name">{property.name}</span>

        {!isStreet && <div className="tile-icon-wrap">{getSpecialIcon(property, edge)}</div>}

        {property.price > 0 ? (
          <span className="tile-price">{formatMoney(property.price)}</span>
        ) : (
          property.landmark &&
          (property.name.includes('TAX') ? (
            <span className="tile-tax-amount">{property.landmark}</span>
          ) : null)
        )}

        {property.isMortgaged && <span className="tile-mortgaged-tag">MORTGAGED</span>}
      </div>
    </button>
  );
});

export const Board: React.FC<BoardProps> = React.memo(({
  gameState,
  currentPlayer,
  onPropertyClick,
  onActionClick,
  highlightedProperties = [],
  diceRolling = false,
  floatingCashEvents = [],
  externalFlippedDeck,
  onFlippedDeckChange,
  animatedPositions,
  canRollDice = false,
  canEndTurn = false,
  canInspectProperty = false,
  inspectPropertyLabel = 'VIEW DEED',
  isMyTurn = true,
  boardNotification = null,
  activeRentAlert = null,
  canCollectRent = true,
  onDismissRentAlert,
  boardTheme = 'mint-classic',
  activeEmotes,
}) => {
  const [internalFlippedDeck, setInternalFlippedDeck] =
    useState<FlippedBoardCardType | null>(null);

  const flippedDeck =
    externalFlippedDeck !== undefined ? externalFlippedDeck : internalFlippedDeck;

  const setFlippedDeck = (deck: FlippedBoardCardType | null) => {
    if (onFlippedDeckChange) {
      onFlippedDeckChange(deck);
    } else {
      setInternalFlippedDeck(deck);
    }
  };

  const placedSpaces = useMemo(
    () =>
      gameState.board.map((property) => ({
        property,
        ...getGridPlacement(property.boardPosition),
      })),
    [gameState.board]
  );

  const tileClickRef = React.useRef<(property: Property) => void>(() => {});
  tileClickRef.current = (property: Property) => {
    const lower = property.name.toLowerCase();
    if (lower.includes('community chest')) {
      setFlippedDeck(flippedDeck === 'communityChest' ? null : 'communityChest');
      return;
    }
    if (lower.includes('chance')) {
      setFlippedDeck(flippedDeck === 'chance' ? null : 'chance');
      return;
    }
    if (lower.includes('income tax')) {
      setFlippedDeck(flippedDeck === 'incomeTax' ? null : 'incomeTax');
      return;
    }
    if (lower.includes('luxury tax')) {
      setFlippedDeck(flippedDeck === 'luxuryTax' ? null : 'luxuryTax');
      return;
    }
    onPropertyClick?.(property);
  };
  const stableTileSelect = React.useCallback((property: Property) => {
    tileClickRef.current(property);
  }, []);

  const activeDeckCard =
    flippedDeck === 'chance'
      ? (gameState.chanceDiscard[gameState.chanceDiscard.length - 1] ?? gameState.chanceDeck[0])
      : flippedDeck === 'communityChest'
        ? (gameState.communityChestDiscard[gameState.communityChestDiscard.length - 1] ??
          gameState.communityChestDeck[0])
        : null;

  const die1 = gameState.diceRoll?.die1 ?? 5;
  const die2 = gameState.diceRoll?.die2 ?? 4;

  return (
    <div className={`monopoly-board-frame theme-${boardTheme}`}>
      <div className="monopoly-board-grid">
        {/* Center Mint-Cream Felt matching Reference Screenshot */}
        <div className="monopoly-center">
          {/* Top-Left Tilted Blue Community Chest Card (Logo + Name) */}
          <button
            type="button"
            onClick={() =>
              setFlippedDeck(flippedDeck === 'communityChest' ? null : 'communityChest')
            }
            className="center-deck center-deck-chest"
            title="Tap to flip Community Chest card"
          >
            <div className="center-deck-inner-chest">
              <TreasureChestSVG size={22} />
              <span className="center-deck-label">COMMUNITY CHEST</span>
            </div>
          </button>

          {/* Restored Earlier GREEDSTREET Logo with Skyline & 4 Stars */}
          <div className="center-brand-wrap">
            <div className="relative flex items-end justify-center gap-1 -mb-3 pointer-events-none">
              <div className="w-3 h-7 bg-pink-500 border-2 border-slate-950 rounded-t-sm" />
              <div className="w-3.5 h-10 bg-sky-500 border-2 border-slate-950 rounded-t-sm" />
              <div className="w-3 h-8 bg-amber-400 border-2 border-slate-950 rounded-t-sm" />
              <div className="w-3.5 h-9 bg-violet-500 border-2 border-slate-950 rounded-t-sm" />
            </div>

            <div className="relative flex items-center justify-center">
              <span className="absolute -left-5 -top-3 text-amber-400 text-xl drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
              <span className="absolute -right-5 -top-2 text-amber-400 text-xl drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
              <div className="center-brand-banner">
                <span className="center-brand-text">
                  {WORLD_EDITIONS.find((e) => e.id === gameState.rulesConfig.boardEdition)
                    ?.centerTitle ?? 'GREEDSTREET'}
                </span>
              </div>
              <span className="absolute -left-4 -bottom-3 text-amber-400 text-lg drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
              <span className="absolute -right-4 -bottom-3 text-amber-400 text-lg drop-shadow-[0_1px_0_#0f172a] pointer-events-none">
                ★
              </span>
            </div>

            {/* Real 6-Faced Shiny Dropping 3D Cube Dice */}
            <div className="flex items-center justify-center gap-5 my-2">
              <CubeDice3D
                value={die1}
                rolling={diceRolling}
                size={46}
                scatterX={-10}
                rollKey={`${gameState.turn}-${gameState.diceRoll?.die1 ?? 0}-${gameState.diceRoll?.die2 ?? 0}`}
              />
              <CubeDice3D
                value={die2}
                rolling={diceRolling}
                size={46}
                scatterX={10}
                rollKey={`${gameState.turn}-${gameState.diceRoll?.die2 ?? 0}-${gameState.diceRoll?.die1 ?? 0}`}
              />
            </div>

            {/* Center Board Turn Button: ROLL DICE -> CHECK / CHECK BID / END TURN */}
            {(isMyTurn && (canRollDice || canEndTurn)) || canInspectProperty ? (
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {(!isMyTurn || !canRollDice) && canInspectProperty && (
                  <button
                    type="button"
                    disabled={diceRolling}
                    onClick={() => onActionClick?.('inspectCurrentProperty')}
                    className="center-turn-btn is-check disabled:opacity-60"
                    title="Reopen property card to buy or inspect"
                  >
                    {inspectPropertyLabel}
                  </button>
                )}
                {(canRollDice || canEndTurn) && (
                  <button
                    type="button"
                    disabled={diceRolling}
                    onClick={() =>
                      onActionClick?.(canRollDice ? 'rollDice' : 'endTurn')
                    }
                    className={`center-turn-btn ${canRollDice ? 'is-roll' : 'is-end'
                      } disabled:opacity-60`}
                  >
                    {diceRolling
                      ? 'ROLLING...'
                      : canRollDice
                        ? currentPlayer.inJail
                          ? 'ROLL DOUBLES (JAIL)'
                          : 'ROLL DICE'
                        : 'END TURN'}
                  </button>
                )}
              </div>
            ) : (
              <div className="center-turn-status">
                {currentPlayer.isAI
                  ? `${currentPlayer.name} thinking...`
                  : `${currentPlayer.name}'s Turn`}
              </div>
            )}

            {/* Floating Cash Effects (lightweight CSS pill) */}
            {floatingCashEvents.map((ev) => (
              <div key={ev.id} className="floating-cash-burst">
                <Sparkles size={13} />
                <span>{ev.text}</span>
              </div>
            ))}
          </div>

          {/* Bottom-Right Tilted Orange Chance Card (Logo + Name) */}
          <button
            type="button"
            onClick={() => setFlippedDeck(flippedDeck === 'chance' ? null : 'chance')}
            className="center-deck center-deck-chance"
            title="Tap to flip Chance card"
          >
            <div className="center-deck-inner-chance">
              <span className="font-['Lilita_One',sans-serif] text-2xl leading-none text-white drop-shadow-[0_2px_0_#0f172a]">
                ?
              </span>
              <span className="center-deck-label">CHANCE</span>
            </div>
          </button>

          {/* Non-Blocking Event Notification Pill for All Players */}
          {boardNotification && (
            <div key={boardNotification.id} className={`board-event-toast is-${boardNotification.tone}`}>
              <span>{boardNotification.text}</span>
            </div>
          )}

          {/* In-Place Overturning Card (at Chest top-left, Chance bottom-right, or Tax top-right) */}
          {flippedDeck && (
            <div
              key={flippedDeck}
              className={`flipped-card-inplace ${flippedDeck === 'chance'
                ? 'is-chance'
                : flippedDeck === 'communityChest'
                  ? 'is-chest'
                  : 'is-tax'
                }`}
            >
              <div className="flipped-card-header">
                <span className="flipped-card-badge">
                  {flippedDeck === 'chance'
                    ? 'CHANCE'
                    : flippedDeck === 'communityChest'
                      ? 'COMMUNITY CHEST'
                      : flippedDeck === 'incomeTax'
                        ? 'INCOME TAX'
                        : 'LUXURY TAX'}
                </span>
                <button
                  type="button"
                  className="flipped-card-close"
                  onClick={() => setFlippedDeck(null)}
                  aria-label="Flip card back"
                >
                  <RotateCcw size={12} />
                </button>
              </div>

              <p className="flipped-card-rule-lead">
                {flippedDeck === 'incomeTax'
                  ? `Paid ${formatMoney(gameState.lastTaxPaid?.taxName === 'Income Tax' ? gameState.lastTaxPaid.amount : gameState.rulesConfig.incomeTaxAmount)} Income Tax to ${gameState.lastTaxPaid?.toFreeParking ? 'Free Parking Pot' : 'Bank'}`
                  : flippedDeck === 'luxuryTax'
                    ? `Paid ${formatMoney(gameState.lastTaxPaid?.taxName === 'Luxury Tax' ? gameState.lastTaxPaid.amount : gameState.rulesConfig.luxuryTaxAmount)} Luxury Tax to ${gameState.lastTaxPaid?.toFreeParking ? 'Free Parking Pot' : 'Bank'}`
                    : activeDeckCard?.text ??
                    (flippedDeck === 'chance'
                      ? 'Bank pays you dividend of $50'
                      : 'Advance to GO (Collect $200)')}
              </p>

              <div className="flipped-card-meta">
                <span>
                  <strong>Player:</strong> {currentPlayer.name}
                </span>
                <span>
                  {flippedDeck === 'incomeTax' || flippedDeck === 'luxuryTax'
                    ? 'Auto-deducted'
                    : 'Resolved automatically'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 40 Board Spaces */}
        {placedSpaces.map(({ property, gridColumn, gridRow, edge }) => {
          const activePos = animatedPositions?.[currentPlayer.id] ?? currentPlayer.position;
          const isStanding =
            property.boardPosition === activePos ||
            gameState.activeAuction?.propertyId === property.id;
          const tileOwner = property.ownerId
            ? gameState.players.find((pl) => pl.id === property.ownerId)
            : undefined;
          return (
            <div
              key={property.id}
              className="monopoly-grid-cell"
              style={{ gridColumn, gridRow }}
            >
              <BoardTile
                property={property}
                edge={edge}
                ownerColor={tileOwner?.color}
                ownerName={tileOwner?.name}
                freeParkingJackpot={property.boardPosition === 20 ? gameState.freeParkingJackpot : 0}
                highlighted={highlightedProperties.includes(property.id)}
                isStanding={isStanding}
                boardTheme={boardTheme}
                onSelect={stableTileSelect}
              />
            </div>
          );
        })}

        {/* Persistent High-Contrast Smooth-Gliding Pawn Overlay (Zero unmount jitter!) */}
        <div className="board-tokens-overlay" aria-label="Player pawns">
          {gameState.players
            .filter((p) => !p.isBankrupt)
            .map((player) => {
              const pos = animatedPositions?.[player.id] ?? player.position;
              const sameSpot = gameState.players.filter((other) => {
                if (other.isBankrupt) return false;
                const otherPos = animatedPositions?.[other.id] ?? other.position;
                return otherPos === pos && other.inJail === player.inJail;
              });
              const stackIdx = Math.max(0, sameSpot.findIndex((o) => o.id === player.id));
              const { xPct, yPct } = getTokenBoardPercent(
                pos,
                player.inJail,
                stackIdx,
                sameSpot.length
              );
              const isActive = player.id === currentPlayer.id;
              const textColor = getContrastTextColor(player.color);

              return (
                <div
                  key={player.id}
                  className={`board-pawn-marker ${isActive ? 'is-active' : ''} ${
                    player.inJail ? 'is-in-jail' : ''
                  }`}
                  style={{
                    left: `${xPct}%`,
                    top: `${yPct}%`,
                    transform: isActive ? 'scale(1.14)' : 'scale(1)',
                    backgroundColor: player.color,
                    color: textColor,
                  }}
                  title={`${player.name} • ${formatMoney(player.money)}${player.inJail ? ' (In Jail)' : ''}`}
                >
                  <span className="board-pawn-gloss" />
                  {player.avatarUrl ? (
                    <img
                      src={player.avatarUrl}
                      alt={player.name}
                      className="w-full h-full rounded-full object-cover relative z-[1]"
                    />
                  ) : (
                    <span className="board-pawn-initial">
                      {player.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  {activeEmotes?.[player.id] && (
                    <span
                      key={activeEmotes[player.id].ts}
                      className="absolute -top-4 left-1/2 -translate-x-1/2 z-30 px-1.5 py-0.5 rounded-full bg-white text-sm shadow-lg border border-slate-900 pointer-events-none"
                    >
                      {activeEmotes[player.id].emoji}
                    </span>
                  )}
                </div>
              );
            })}
          {gameState.players.some((p) => !p.isBankrupt && p.inJail) && (
            <div className="board-jail-bars-front" aria-hidden="true" />
          )}
        </div>

        {/* 15s Yellow "COLLECT RENT" Popup Beside the Visited Property */}
        {activeRentAlert && (() => {
          const pos = activeRentAlert.boardPosition;
          const { xPct, yPct } = getTokenBoardPercent(pos, false, 0, 1);
          const pointerDir =
            pos >= 0 && pos <= 10
              ? 'bottom'
              : pos > 10 && pos < 20
                ? 'left'
                : pos >= 20 && pos <= 30
                  ? 'top'
                  : 'right';

          const inwardX =
            pointerDir === 'left'
              ? 20.5
              : pointerDir === 'right'
                ? 79.5
                : Math.min(82, Math.max(18, xPct));
          const inwardY =
            pointerDir === 'bottom'
              ? 81.5
              : pointerDir === 'top'
                ? 18.5
                : Math.min(85, Math.max(15, yPct));

          return (
            <button
              key={activeRentAlert.id}
              type="button"
              disabled={!canCollectRent}
              onClick={() => {
                if (canCollectRent) onDismissRentAlert?.();
              }}
              style={{ left: `${inwardX}%`, top: `${inwardY}%` }}
              className={`board-rent-popup is-dir-${pointerDir} ${
                activeRentAlert.isExpiring ? 'is-expiring' : ''
              } ${!canCollectRent ? 'is-locked' : ''}`}
              title={
                canCollectRent
                  ? 'Click to collect rent'
                  : `Only ${activeRentAlert.ownerName} can collect this rent`
              }
            >
              <span className="board-rent-popup-tag">
                {canCollectRent ? 'COLLECT RENT' : `PAID ${activeRentAlert.ownerName.toUpperCase()}`}
              </span>
              <span className="board-rent-popup-detail">
                {canCollectRent ? '+' : '-'}
                {formatMoney(activeRentAlert.amount)} • {activeRentAlert.visitorName}
              </span>
            </button>
          );
        })()}
      </div>
    </div>
  );
});

// ============================================
// Dice Display Component
// ============================================

interface DiceDisplayProps {
  diceRoll: { die1: number; die2: number; isDouble: boolean; total: number };
  rolling?: boolean;
}

export const DiceDisplay: React.FC<DiceDisplayProps> = ({ diceRoll, rolling = false }) => (
  <div className="dice-display">
    <div className="dice-pair">
      <CubeDice3D value={diceRoll.die1} rolling={rolling} size={28} />
      <CubeDice3D value={diceRoll.die2} rolling={rolling} size={28} />
    </div>
    <div className="dice-total">Total: {diceRoll.total}</div>
    {diceRoll.isDouble && <div className="double-badge">DOUBLES!</div>}
  </div>
);

// ============================================
// Property Detail Title Deed Card
// ============================================

interface PropertyDetailProps {
  property: Property;
  gameState: GameState;
  currentPlayer: Player;
  onClose: () => void;
  onAction: (action: string, data?: unknown) => void;
}

export const PropertyDetail: React.FC<PropertyDetailProps> = ({
  property,
  gameState,
  currentPlayer,
  onClose,
  onAction,
}) => {
  const owner = gameState.players.find((p) => p.id === property.ownerId);
  const isOwner = owner?.id === currentPlayer.id;
  const canBuy = !property.ownerId && currentPlayer.money >= property.price && property.price > 0;
  const headerBg = property.group ? GROUP_COLORS[property.group] : '#1D6FB8';
  const headerText = property.group ? GROUP_TEXT_COLORS[property.group] : '#FFFFFF';
  const groupProps = property.group
    ? gameState.board.filter((p) => p.group === property.group)
    : [];
  const ownerGroupCount = owner
    ? groupProps.filter((p) => p.ownerId === owner.id).length
    : 0;
  const hasMonopolySet =
    owner !== undefined &&
    groupProps.length > 0 &&
    ownerGroupCount === groupProps.length;

  return (
    <div className="title-deed-card">
      <div
        className="title-deed-header relative overflow-hidden"
        style={{ backgroundColor: headerBg, color: headerText }}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Title Deed"
          className="absolute right-2 top-2 z-30 w-6 h-6 rounded-full bg-black/45 hover:bg-black/70 text-white text-xs font-black flex items-center justify-center cursor-pointer"
        >
          ✕
        </button>
        <span className="title-deed-subtitle relative z-10">TITLE DEED:</span>
        <h3 className="title-deed-name relative z-10">{property.name}</h3>
        {property.landmark && (
          <span className="block text-[10px] font-bold opacity-85 relative z-10 mt-0.5">
            {property.landmark}
          </span>
        )}
      </div>

      <div className="title-deed-body">
        {(() => {
          const visitorsHere = gameState.players.filter(
            (p) =>
              !p.isBankrupt &&
              p.id !== property.ownerId &&
              p.position === property.boardPosition
          );
          const recentRent =
            gameState.lastRentEvent?.propertyId === property.id
              ? gameState.lastRentEvent
              : undefined;
          if (visitorsHere.length === 0 && !recentRent) return null;
          return (
            <div className="rounded-lg bg-amber-300/90 border-2 border-slate-950 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 flex items-center justify-between gap-2 shadow">
              <span>
                Visitor:{' '}
                {visitorsHere.length > 0
                  ? visitorsHere.map((v) => v.name).join(', ')
                  : recentRent?.visitorName}
              </span>
              {recentRent && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-950 text-amber-300 text-[10px]">
                  {isOwner
                    ? `COLLECT RENT +${formatMoney(recentRent.amount)}`
                    : `PAID RENT -${formatMoney(recentRent.amount)}`}
                </span>
              )}
            </div>
          );
        })()}

        {groupProps.length > 0 && (
          <div className="flex items-center justify-between text-[10px] font-extrabold px-2 py-1 rounded-lg bg-amber-100/75 border border-amber-300/70 text-amber-950">
            <span>
              Set Progress: {owner ? `${ownerGroupCount}/${groupProps.length} Owned` : `0/${groupProps.length} Unowned`}
            </span>
            {hasMonopolySet && property.type === PropertyTypeEnum.STREET && (
              <span className="text-emerald-700 font-black">2× MONOPOLY!</span>
            )}
          </div>
        )}

        {property.type === PropertyTypeEnum.STREET ? (
          <div className="deed-rent-table">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-0.5">
              Official Rent Schedule
            </span>
            <div
              className={`deed-rent-row ${owner && property.houses === 0 && !property.isMortgaged ? 'is-current-tier' : ''
                }`}
            >
              <span>Base Rent (Unimproved)</span>
              <span>{formatMoney(property.rent[0])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 1 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1.5">
                With 1 House <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[1])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 2 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With 2 Houses <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[2])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 3 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With 3 Houses <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[3])}</span>
            </div>
            <div className={`deed-rent-row ${property.houses === 4 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With 4 Houses <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
                <MiniHouse3D size={11} />
              </span>
              <span>{formatMoney(property.rent[4])}</span>
            </div>
            <div className={`deed-rent-row is-hotel ${property.houses === 5 ? 'is-current-tier' : ''}`}>
              <span className="flex items-center gap-1">
                With HOTEL <MiniHotel3D size={13} />
              </span>
              <span>{formatMoney(property.rent[5])}</span>
            </div>
          </div>
        ) : property.type === PropertyTypeEnum.RAILROAD ? (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>1 Railroad</span><span>$25</span></div>
            <div className="deed-rent-row"><span>2 Railroads</span><span>$50</span></div>
            <div className="deed-rent-row"><span>3 Railroads</span><span>$100</span></div>
            <div className="deed-rent-row"><span>4 Railroads</span><span>$200</span></div>
          </div>
        ) : property.type === PropertyTypeEnum.UTILITY ? (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>1 Utility</span><span>4× Dice Roll</span></div>
            <div className="deed-rent-row"><span>2 Utilities</span><span>10× Dice Roll</span></div>
          </div>
        ) : (
          <div className="deed-rent-table">
            <div className="deed-rent-row"><span>Space Type</span><span>Special</span></div>
          </div>
        )}

        <div className="deed-stats-grid">
          <div className="deed-stat">
            <span>Price</span>
            <strong>{formatMoney(property.price)}</strong>
          </div>
          <div className="deed-stat">
            <span>Mortgage</span>
            <strong>{formatMoney(property.mortgageValue)}</strong>
          </div>
          {property.houseCost > 0 && (
            <div className="deed-stat">
              <span>House Cost</span>
              <strong>{formatMoney(property.houseCost)}</strong>
            </div>
          )}
          <div className="deed-stat">
            <span>Owner</span>
            <strong className="inline-flex items-center gap-1">
              {owner && (
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full border border-slate-900"
                  style={{ backgroundColor: owner.color }}
                />
              )}
              {owner ? owner.name : 'Bank'}
            </strong>
          </div>
        </div>

        {property.isMortgaged && (
          <div className="deed-mortgaged-banner">
            Mortgaged — no rent collected
          </div>
        )}
      </div>

      <div className="title-deed-actions">
        <button
          type="button"
          className="deed-btn deed-btn-primary disabled:opacity-45"
          disabled={!canBuy || gameState.phase !== 'auction'}
          onClick={() => {
            onAction('buyProperty', { propertyId: property.id });
            onClose();
          }}
        >
          BUY
        </button>

        {isOwner && property.type === PropertyTypeEnum.STREET && !property.isMortgaged && property.houses < 5 && (() => {
          const groupProps = gameState.board.filter((p) => p.group === property.group);
          const ownedInGroup = groupProps.filter((p) => p.ownerId === property.ownerId).length;
          const ownsFullGroup =
            groupProps.length > 0 &&
            groupProps.every((p) => p.ownerId === property.ownerId && !p.isMortgaged);
          return (
            <button
              type="button"
              disabled={!ownsFullGroup}
              title={
                ownsFullGroup
                  ? 'Build house/hotel'
                  : `Need full color set (${ownedInGroup}/${groupProps.length}) to build`
              }
              className={`deed-btn deed-btn-success ${
                !ownsFullGroup ? 'opacity-40 grayscale cursor-not-allowed' : ''
              }`}
              onClick={() => onAction('buildHouse', { propertyId: property.id })}
            >
              {ownsFullGroup ? 'BUILD' : `BUILD (${ownedInGroup}/${groupProps.length})`}
            </button>
          );
        })()}

        <button
          type="button"
          className="deed-btn deed-btn-warning disabled:opacity-45"
          disabled={!isOwner || property.houses > 0}
          onClick={() =>
            onAction(property.isMortgaged ? 'unmortgageProperty' : 'mortgageProperty', {
              propertyId: property.id,
            })
          }
        >
          {property.isMortgaged ? 'UNMORTGAGE' : 'MORTGAGE'}
        </button>
      </div>
    </div>
  );
};
