import React, { useEffect, useState } from 'react';
import { Input, Modal } from '@monopoly/ui-components';
import {
  formatMoney,
  PropertyGroup,
  type Auction,
  type GameState,
  type Player,
  type UUID,
} from '@monopoly/shared';

const AUCTION_GROUP_COLORS: Record<PropertyGroup, string> = {
  [PropertyGroup.BROWN]: '#8B4513',
  [PropertyGroup.LIGHT_BLUE]: '#38BDF8',
  [PropertyGroup.PINK]: '#EC4899',
  [PropertyGroup.ORANGE]: '#F97316',
  [PropertyGroup.RED]: '#EF4444',
  [PropertyGroup.YELLOW]: '#FACC15',
  [PropertyGroup.GREEN]: '#16A34A',
  [PropertyGroup.DARK_BLUE]: '#1D4ED8',
  [PropertyGroup.RAILROAD]: '#334155',
  [PropertyGroup.UTILITY]: '#0EA5E9',
};

interface AuctionModalProps {
  open: boolean;
  gameState: GameState;
  currentPlayer: Player;
  localPlayerId?: UUID;
  activeAuction: Auction | null;
  auctionOpenBidding: boolean;
  auctionPassedPlayerIds: UUID[];
  isMyTurn: boolean;
  timerResetKey?: string;
  durationSeconds?: number;
  turnSecondsLeft?: number;
  timerMaxSeconds?: number;
  glassButtonClass: string;
  onMinimize: () => void;
  onBuyProperty: (propertyId: UUID) => void;
  onStartOpenAuction: () => void;
  onAuctionBid: (auctionId: UUID, amount: number, bidderId?: UUID) => void;
  onPassAuction: (forceFinalize?: boolean, passerId?: UUID) => void;
}

const AuctionCountdownBar: React.FC<{
  resetKey: string;
  durationSeconds: number;
  isOpenBidding: boolean;
}> = React.memo(({ resetKey, durationSeconds, isOpenBidding }) => {
  const [sec, setSec] = useState(durationSeconds);
  useEffect(() => {
    setSec(durationSeconds);
    const id = setInterval(() => {
      setSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resetKey, durationSeconds]);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-extrabold">
        <span className="text-slate-300 uppercase tracking-wider">
          {isOpenBidding ? 'Live Auction Active' : 'Purchase Decision'}
        </span>
        <span className={sec <= 7 ? 'text-rose-400 animate-pulse' : 'text-amber-300'}>
          {sec}s left
        </span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          key={resetKey}
          className="h-full w-full origin-left bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-500 gs-timer-drain"
          style={{ animationDuration: `${durationSeconds}s` }}
        />
      </div>
    </div>
  );
});

/**
 * Modular Buy Property & Live Human/AI Auction Modal with quick-pop leading bidder badge.
 */
export const AuctionModal: React.FC<AuctionModalProps> = ({
  open,
  gameState,
  currentPlayer,
  localPlayerId,
  activeAuction,
  auctionOpenBidding,
  auctionPassedPlayerIds,
  isMyTurn,
  timerResetKey,
  durationSeconds = 60,
  glassButtonClass,
  onMinimize,
  onBuyProperty,
  onStartOpenAuction,
  onAuctionBid,
  onPassAuction,
}) => {
  const [bidAmount, setBidAmount] = useState('');

  if (!open || !activeAuction) return null;

  const auctionProperty = gameState.board.find((p) => p.id === activeAuction.propertyId);
  const humanBidder =
    (localPlayerId
      ? gameState.players.find((p) => p.id === localPlayerId && !p.isAI && !p.isBankrupt)
      : undefined) ||
    (!currentPlayer.isAI ? currentPlayer : undefined) ||
    gameState.players.find((p) => !p.isAI && !p.isBankrupt);
  const highBidder = activeAuction.currentBidderId
    ? gameState.players.find((p) => p.id === activeAuction.currentBidderId)
    : undefined;
  const humanPassed = humanBidder ? auctionPassedPlayerIds.includes(humanBidder.id) : true;
  const canBuyOutright =
    !auctionOpenBidding &&
    isMyTurn &&
    Boolean(auctionProperty) &&
    currentPlayer.money >= (auctionProperty?.price ?? 0) &&
    activeAuction.currentBid === 0;
  const cashAfterBuy = auctionProperty
    ? currentPlayer.money - auctionProperty.price
    : currentPlayer.money;
  const minNextBid = activeAuction.currentBid === 0 ? 10 : activeAuction.currentBid + 10;
  const isOpenBiddingPhase = Boolean(auctionOpenBidding || activeAuction.isOpenBidding || activeAuction.currentBid > 0);
  const canSubmitCustomBid =
    Boolean(humanBidder && !humanPassed && isOpenBiddingPhase) &&
    Number(bidAmount) >= minNextBid &&
    (humanBidder?.money ?? 0) >= Number(bidAmount);

  // Only show modal for the deciding player unless Open Live Bidding has started
  if (!isOpenBiddingPhase && !isMyTurn) return null;

  return (
      <Modal
        isOpen={true}
        onClose={onMinimize}
        size="md"
        title={
          auctionOpenBidding
            ? `Live Auction: ${auctionProperty?.name ?? 'Property'}`
            : auctionProperty
              ? `Available: ${auctionProperty.name}`
              : 'Live Auction'
        }
      >
        <div className="space-y-4">
          <AuctionCountdownBar
            resetKey={timerResetKey ?? `${activeAuction.id}:${auctionOpenBidding ? 'open' : 'buy'}`}
            durationSeconds={durationSeconds}
            isOpenBidding={auctionOpenBidding}
          />

          {auctionProperty && (() => {
            const propColor = auctionProperty.group
              ? AUCTION_GROUP_COLORS[auctionProperty.group]
              : '#0ea5e9';
            const useDarkHeader =
              auctionProperty.group === PropertyGroup.YELLOW ||
              auctionProperty.group === PropertyGroup.LIGHT_BLUE;
            return (
              <div className="rounded-2xl overflow-hidden border border-white/30 bg-slate-950/65 shadow-lg">
                <div
                  style={{ backgroundColor: propColor }}
                  className="relative overflow-hidden px-4 py-3 border-b border-white/25 flex items-center justify-between"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                  <span
                    className={`relative z-10 font-['Lilita_One',sans-serif] text-lg tracking-wide ${useDarkHeader ? 'text-slate-950' : 'text-white drop-shadow'
                      }`}
                  >
                    {auctionProperty.name}
                  </span>
                  <span className="relative z-10 px-3 py-0.5 rounded-full bg-slate-950/75 text-amber-300 font-['Fredoka',sans-serif] text-xs font-bold border border-white/30">
                    {formatMoney(auctionProperty.price)}
                  </span>
                </div>
                <div className="p-3.5 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-black/25 p-2">
                    <p className="text-[10px] uppercase text-slate-300 font-bold">Price</p>
                    <p className="text-sm font-black text-white">{formatMoney(auctionProperty.price)}</p>
                  </div>
                  <div className="rounded-xl bg-black/25 p-2">
                    <p className="text-[10px] uppercase text-slate-300 font-bold">Base Rent</p>
                    <p className="text-sm font-black text-amber-300">
                      {auctionProperty.rent[0] > 0 ? formatMoney(auctionProperty.rent[0]) : 'Special'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-black/25 p-2">
                    <p className="text-[10px] uppercase text-slate-300 font-bold">Cash Left</p>
                    <p className={`text-sm font-black ${cashAfterBuy >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatMoney(cashAfterBuy)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}

          {canBuyOutright && auctionProperty && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onBuyProperty(auctionProperty.id)}
                className="w-full py-3 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-110 border border-white/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_8px_22px_rgba(16,185,129,0.4)] text-white font-['Fredoka',sans-serif] text-base font-bold tracking-wide transition-all"
              >
                BUY NOW FOR {formatMoney(auctionProperty.price)}
              </button>
              {gameState.rulesConfig.auctionOnDecline && (
                <button
                  type="button"
                  onClick={onStartOpenAuction}
                  className="w-full py-2 rounded-full bg-gradient-to-b from-amber-400/90 to-orange-500/90 hover:brightness-110 border border-white/40 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold tracking-wide transition-all"
                >
                  DECLINE &amp; PUT TO LIVE AUCTION (AI &amp; PLAYERS BID!)
                </button>
              )}
            </div>
          )}

          {isOpenBiddingPhase ? (
            <div className="rounded-2xl bg-white/5 border border-white/15 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-slate-300">Live Bid Status</span>
                {highBidder ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.3)]">
                    <span
                      className="inline-block w-3 h-3 rounded-full border-2 border-white"
                      style={{ backgroundColor: highBidder.color }}
                    />
                    <span className="font-black text-white">{highBidder.name}</span>
                    <span className="font-black text-amber-300">{formatMoney(activeAuction.currentBid)}</span>
                    <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-300 text-slate-950">
                      LEADING
                    </span>
                  </div>
                ) : (
                  <span className="font-black text-amber-300">No bids yet ($10 min)</span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {gameState.players
                  .filter((p) => !p.isBankrupt && activeAuction.bidders.includes(p.id))
                  .map((bp) => {
                    const isLeading = bp.id === activeAuction.currentBidderId;
                    const hasPassed = auctionPassedPlayerIds.includes(bp.id);
                    return (
                      <span
                        key={bp.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all ${isLeading
                          ? 'bg-amber-400/25 border-amber-300 text-amber-100 scale-105'
                          : hasPassed
                            ? 'bg-white/5 border-white/10 text-slate-500 line-through opacity-60'
                            : 'bg-white/10 border-white/20 text-slate-200'
                          }`}
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: bp.color }} />
                        {bp.name}
                      </span>
                    );
                  })}
              </div>

              {humanBidder && !humanPassed && (
                <div className="space-y-1.5">
                  {humanBidder.id === activeAuction.currentBidderId && (
                    <p className="text-[11px] font-bold text-emerald-300 text-center">
                      You hold the top bid! Wait for opponents or raise your bid:
                    </p>
                  )}
                  <div className="grid grid-cols-4 gap-2">
                    {[10, 20, 50, 100].map((inc) => {
                      const targetAmt = activeAuction.currentBid === 0 ? inc : activeAuction.currentBid + inc;
                      const isAlreadyLeading = humanBidder.id === activeAuction.currentBidderId;
                      return (
                        <button
                          key={inc}
                          type="button"
                          disabled={isAlreadyLeading || humanBidder.money < targetAmt}
                          onClick={() => onAuctionBid(activeAuction.id, targetAmt, humanBidder.id)}
                          className="py-2 px-1.5 rounded-2xl bg-gradient-to-b from-sky-400/35 to-blue-600/35 hover:from-sky-400/55 hover:to-blue-600/55 active:scale-95 disabled:opacity-40 border border-sky-300/60 text-white shadow-md transition-all"
                        >
                          <span className="block font-['Lilita_One',sans-serif] text-lg sm:text-xl leading-none text-amber-300 drop-shadow">
                            +{inc}
                          </span>
                          <span className="block text-[10px] text-sky-100/90 font-extrabold mt-0.5">
                            {formatMoney(targetAmt)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <Input
                  type="number"
                  placeholder={`Min ${formatMoney(minNextBid)}`}
                  value={bidAmount}
                  onChange={(e) => setBidAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const parsed = Math.floor(Number(bidAmount));
                      if (humanBidder && !humanPassed && parsed >= minNextBid && humanBidder.money >= parsed) {
                        onAuctionBid(activeAuction.id, parsed, humanBidder.id);
                        setBidAmount('');
                      }
                    }
                  }}
                  min={minNextBid}
                />
                <button
                  type="button"
                  disabled={!canSubmitCustomBid}
                  onClick={() => {
                    const parsed = Math.floor(Number(bidAmount));
                    if (humanBidder && parsed >= minNextBid && humanBidder.money >= parsed) {
                      onAuctionBid(activeAuction.id, parsed, humanBidder.id);
                      setBidAmount('');
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-gradient-to-b from-sky-400 to-blue-600 disabled:opacity-45 border border-white/40 text-white text-xs font-extrabold"
                >
                  Bid
                </button>
                <button
                  type="button"
                  onClick={() => onPassAuction(false, humanBidder?.id)}
                  className={`px-4 py-2 rounded-full text-white text-xs font-bold ${glassButtonClass}`}
                >
                  Pass
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => onPassAuction(true, humanBidder?.id)}
                className={`px-4 py-2 rounded-full text-white text-xs font-bold ${glassButtonClass}`}
              >
                {gameState.rulesConfig.auctionOnDecline ? 'Pass Without Auction' : 'Skip Property'}
              </button>
            </div>
          )}
        </div>
      </Modal>
  );
};
