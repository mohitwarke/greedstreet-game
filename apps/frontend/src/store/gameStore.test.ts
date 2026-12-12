import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AIDifficulty, GamePhase, PlayerAction, PropertyGroup, WORLD_EDITIONS, calculateRent } from '@monopoly/shared';
import { GameEngine, createRollDiceMove, createEndTurnMove } from '@monopoly/game-engine';
import { Board, PropertyDetail } from '@monopoly/ui-components';
import { useGameStore } from './gameStore';
import { useAuthStore } from './authStore';
import { saveRoomMeta, loadRoomMeta, verifyRoomPassword } from '../services/friendLobby';
import {
  decideAIMove,
  evaluateAIAuctionBid,
  evaluateAITradeOffer,
  findBestLiquidationMove,
} from '../services/localAI';

// Use real lucide-react icons instead of partial test setup mock
vi.unmock('lucide-react');

// Mock IndexedDB storage calls in jsdom
vi.mock('../services/storage', () => ({
  saveGameOffline: vi.fn().mockResolvedValue(undefined),
  getGameOffline: vi.fn().mockResolvedValue(null),
}));

describe('Local Browser Monopoly GameStore & Board', () => {
  beforeEach(() => {
    useGameStore.getState().leaveGame();
  });

  it('starts a local game with 40 spaces and transitions through roll, buy/pass, and endTurn', async () => {
    const store = useGameStore.getState();
    const gameId = await store.startLocalGame([
      { name: 'Alice', isAI: false },
      { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);

    expect(gameId).toBeTruthy();
    let state = useGameStore.getState().gameState!;
    expect(state.board).toHaveLength(40);
    expect(state.players).toHaveLength(2);
    expect(state.phase).toBe(GamePhase.PLAYING);
    expect(state.turn).toBe(1);

    // Roll dice
    await useGameStore.getState().rollDice();
    state = useGameStore.getState().gameState!;
    expect(state.diceRoll).toBeDefined();

    // If landed on unowned property, buy or pass
    if (state.phase === GamePhase.AUCTION && state.activeAuction) {
      await useGameStore.getState().passAuction();
      state = useGameStore.getState().gameState!;
      expect(state.phase).toBe(GamePhase.PLAYING);
    }

    // End turn (if not in jail decision / game over)
    if (state.phase === GamePhase.PLAYING || state.phase === GamePhase.TURN_END) {
      await useGameStore.getState().endTurn();
      state = useGameStore.getState().gameState!;
      // Unless doubles gave another roll, currentPlayerIndex advances or stays valid
      expect(state.currentPlayerIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it('computes valid AI decisions via decideAIMove', async () => {
    const gameId = await useGameStore.getState().startLocalGame([
      { name: 'Bot 1', isAI: true, aiDifficulty: AIDifficulty.EASY },
      { name: 'Bot 2', isAI: true, aiDifficulty: AIDifficulty.HARD },
    ]);
    expect(gameId).toBeTruthy();

    const state = useGameStore.getState().gameState!;
    const aiPlayer = state.players[0];
    const decision = decideAIMove(state, aiPlayer);
    expect(decision).toEqual({ type: 'rollDice' });
  });

  it('renders the GREEDSTREET 40-space Board and flips Community Chest / Chance cards', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const state = useGameStore.getState().gameState!;
    const currentPlayer = state.players[0];

    const { container, rerender } = render(
      React.createElement(Board, {
        gameState: state,
        currentPlayer,
        canRollDice: true,
        canEndTurn: false,
        isMyTurn: true,
      })
    );

    expect(screen.getAllByText('GREEDSTREET').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('SUNSET AVE')).toBeInTheDocument();
    expect(screen.getByText('HARBOR RAIL')).toBeInTheDocument();
    expect(screen.getByText('GOLD TOWER')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ROLL DICE' })).toBeInTheDocument();
    expect(container.querySelectorAll('.monopoly-tile')).toHaveLength(40);
    expect(container.querySelector('.board-tokens-overlay')).toBeInTheDocument();
    expect(container.querySelectorAll('.board-pawn-marker')).toHaveLength(2);
    expect(container.querySelectorAll('.monopoly-tile.is-standing').length).toBeGreaterThanOrEqual(1);

    rerender(
      React.createElement(Board, {
        gameState: state,
        currentPlayer,
        canRollDice: false,
        canEndTurn: true,
        isMyTurn: true,
      })
    );
    expect(screen.getByRole('button', { name: 'END TURN' })).toBeInTheDocument();
  });

  it('renders the TITLE DEED: GREEDSTREET card with rent tiers and BUY/MORTGAGE buttons', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const state = useGameStore.getState().gameState!;
    const currentPlayer = state.players[0];
    const greedStreetProp = state.board.find((p) => p.boardPosition === 39)!;

    render(
      React.createElement(PropertyDetail, {
        property: greedStreetProp,
        gameState: state,
        currentPlayer,
        onClose: vi.fn(),
        onAction: vi.fn(),
      })
    );

    expect(screen.getByText('TITLE DEED:')).toBeInTheDocument();
    expect(screen.getByText('GREEDSTREET')).toBeInTheDocument();
    expect(screen.getByText('$50')).toBeInTheDocument();
    expect(screen.getAllByText('$200')).toHaveLength(3);
    expect(screen.getByText('$600')).toBeInTheDocument();
    expect(screen.getByText('$1,200')).toBeInTheDocument();
    expect(screen.getByText('$2,000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BUY' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MORTGAGE' })).toBeInTheDocument();
  });

  it('supports switching to all 7 World Editions', async () => {
    for (const ed of WORLD_EDITIONS) {
      await useGameStore.getState().startLocalGame(
        [
          { name: 'Player 1', isAI: false },
          { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
        ],
        { boardEdition: ed.id }
      );
      const state = useGameStore.getState().gameState!;
      expect(state.board).toHaveLength(40);
      expect(state.rulesConfig.boardEdition).toBe(ed.id);
    }
    // Spot check London & Tokyo iconic properties
    await useGameStore.getState().startLocalGame(
      [
        { name: 'Player 1', isAI: false },
        { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
      ],
      { boardEdition: 'london' }
    );
    expect(useGameStore.getState().gameState!.board.some((p) => p.name === 'MAYFAIR')).toBe(true);
  });

  it('automatically deducts Income Tax & Luxury Tax and resolves Chance / Community Chest cards', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const baseState = useGameStore.getState().gameState!;
    const playerId = baseState.players[0].id;

    // Roll 1 + 2 = 3 using Math.random mock
    const rngSpy = vi.spyOn(Math, 'random');

    // 1. Official Flat Income Tax at position 4 ($200 to Bank)
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineTax = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 1, money: 1500 } : p
      ),
    });
    const moveTax = createRollDiceMove(playerId);
    moveTax.turn = baseState.turn;
    const taxState = engineTax.applyMove(moveTax);
    expect(taxState.players[0].position).toBe(4);
    expect(taxState.players[0].money).toBe(1300);
    expect(taxState.lastTaxPaid?.amount).toBe(200);

    // 1b. Classic 10% Worth Income Tax ($1,500 worth -> $150)
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineClassicTax = new GameEngine({
      ...baseState,
      rulesConfig: { ...baseState.rulesConfig, incomeTaxMode: 'classic10Percent' },
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 1, money: 1500 } : p
      ),
    });
    const moveClassicTax = createRollDiceMove(playerId);
    moveClassicTax.turn = baseState.turn;
    const classicTaxState = engineClassicTax.applyMove(moveClassicTax);
    expect(classicTaxState.players[0].money).toBe(1350);

    // 2. Luxury Tax at position 38 ($100)
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineLux = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 35, money: 1500 } : p
      ),
    });
    const moveLux = createRollDiceMove(playerId);
    moveLux.turn = baseState.turn;
    const luxState = engineLux.applyMove(moveLux);
    expect(luxState.players[0].position).toBe(38);
    expect(luxState.players[0].money).toBe(1400);

    // 3. Chance at position 7 draws & resolves a card into chanceDiscard
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engineChance = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 4, money: 1500 } : p
      ),
    });
    const moveChance = createRollDiceMove(playerId);
    moveChance.turn = baseState.turn;
    const chanceState = engineChance.applyMove(moveChance);
    expect(chanceState.chanceDiscard.length).toBe(1);

    rngSpy.mockRestore();
  });

  it('enforces official Go To Jail, 3-turn Jail exit, no extra roll on jail doubles, and unmortgaged set building', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const baseState = useGameStore.getState().gameState!;
    const playerId = baseState.players[0].id;
    const rngSpy = vi.spyOn(Math, 'random');

    // A. Landing on Go To Jail (30) sends straight to Jail (10) with NO $200 GO salary & TURN_END
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2); // roll 1+2=3 from pos 27 -> 30
    const engineGoToJail = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 27, money: 1500 } : p
      ),
    });
    const gtjMove = createRollDiceMove(playerId);
    gtjMove.turn = baseState.turn;
    const gtjState = engineGoToJail.applyMove(gtjMove);
    expect(gtjState.players[0].inJail).toBe(true);
    expect(gtjState.players[0].position).toBe(10);
    expect(gtjState.players[0].money).toBe(1500); // NO $200 collected!
    expect(gtjState.phase).toBe(GamePhase.TURN_END);

    // B. Rolling doubles while in Jail frees player, moves forward, and does NOT grant extra turn
    rngSpy.mockReturnValueOnce(0.35).mockReturnValueOnce(0.35); // roll 3+3=6 double
    const engineJailDouble = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 10, inJail: true, jailTurns: 0, money: 1500 } : p
      ),
    });
    const jdMove = createRollDiceMove(playerId);
    jdMove.turn = baseState.turn;
    engineJailDouble.applyMove(jdMove);
    expect(engineJailDouble.getState().players[0].inJail).toBe(false);
    expect(engineJailDouble.getState().players[0].position).toBe(16);
    // Buy landed unowned property (space 16), then verify END_TURN passes to Player 2 (no extra roll!)
    const landed16 = engineJailDouble.getState().board.find((p) => p.boardPosition === 16)!;
    engineJailDouble.applyMove({
      playerId,
      turn: baseState.turn,
      phase: GamePhase.AUCTION,
      action: PlayerAction.BUY_PROPERTY,
      data: { propertyId: landed16.id },
    });
    const endMove = createEndTurnMove(playerId);
    endMove.turn = baseState.turn;
    const afterEnd = engineJailDouble.applyMove(endMove);
    expect(afterEnd.currentPlayerIndex).toBe(1); // Advances to Player 2 — no extra roll!

    // C. 3rd failed roll in Jail automatically pays $50 bail and moves by that roll
    rngSpy.mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 (non-double)
    const engineJail3 = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 10, inJail: true, jailTurns: 2, money: 1500 } : p
      ),
    });
    const j3Move = createRollDiceMove(playerId);
    j3Move.turn = baseState.turn;
    const j3State = engineJail3.applyMove(j3Move);
    expect(j3State.players[0].inJail).toBe(false);
    expect(j3State.players[0].money).toBe(1450); // $50 bail paid
    expect(j3State.players[0].position).toBe(13); // Moved forward by 3

    // D. Paying $50 bail while inJail during PLAYING phase works cleanly
    const enginePayBail = new GameEngine({
      ...baseState,
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, position: 10, inJail: true, jailTurns: 1, money: 1500 } : p
      ),
    });
    const bailState = enginePayBail.applyMove({
      playerId,
      turn: baseState.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.PAY_JAIL_BAIL,
      data: {},
    });
    expect(bailState.players[0].inJail).toBe(false);
    expect(bailState.players[0].money).toBe(1450);
    expect(enginePayBail.getPossibleActions()).toContain(PlayerAction.ROLL_DICE);

    // E. Cannot build houses on a color group if another property in that set is mortgaged
    const brownProps = baseState.board.filter((p) => p.group === 'brown');
    const engineBuild = new GameEngine({
      ...baseState,
      board: baseState.board.map((p) =>
        p.group === 'brown'
          ? {
              ...p,
              ownerId: playerId,
              isMortgaged: p.boardPosition === 3,
            }
          : p
      ),
      players: baseState.players.map((p, idx) =>
        idx === 0 ? { ...p, properties: brownProps.map((bp) => bp.id), money: 1500 } : p
      ),
    });
    expect(() =>
      engineBuild.applyMove({
        playerId,
        turn: baseState.turn,
        phase: GamePhase.PLAYING,
        action: PlayerAction.BUILD_HOUSE,
        data: { propertyId: brownProps[0].id },
      })
    ).toThrow();

    rngSpy.mockRestore();
  });

  it('supports unpredictable AI auction bidding, AI trade counter-offers, and AI self-management', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
      { name: 'Bot 3', isAI: true, aiDifficulty: AIDifficulty.HARD, color: '#2563EB' },
    ]);
    const state = useGameStore.getState().gameState!;
    const p1 = state.players[0];
    const bot1 = state.players[1];
    const bot2 = state.players[2];
    const neonPlaza = state.board.find((p) => p.boardPosition === 11)!; // Pink $140

    // 1. AI Auction Bidding: returns a valid bid above currentBid or passes if unaffordable
    const mockAuction = {
      id: 'auc-1',
      propertyId: neonPlaza.id,
      currentBid: 50,
      currentBidderId: bot2.id,
      bidders: [p1.id, bot1.id, bot2.id],
      startedAt: Date.now(),
      endsAt: Date.now() + 30000,
      status: 'active' as const,
    };
    const bidRes = evaluateAIAuctionBid(state, bot1, neonPlaza, mockAuction, () => 0.5);
    expect(bidRes.action).toBe('bid');
    if (bidRes.action === 'bid') {
      expect(bidRes.amount).toBeGreaterThan(50);
    }
    const brokeBot = { ...bot1, money: 20 };
    expect(evaluateAIAuctionBid(state, brokeBot, neonPlaza, mockAuction).action).toBe('pass');

    // 2. AI Trade Evaluation & Counter-Offer executed inside GameEngine
    const sunset = state.board.find((p) => p.boardPosition === 1)!; // Brown $60 owned by bot1
    const oldHarbor = state.board.find((p) => p.boardPosition === 3)!; // Brown $60 owned by p1
    const boardWithOwners = state.board.map((p) =>
      p.id === sunset.id
        ? { ...p, ownerId: bot1.id }
        : p.id === oldHarbor.id
          ? { ...p, ownerId: p1.id }
          : p
    );
    const engine = new GameEngine({
      ...state,
      board: boardWithOwners,
      players: state.players.map((p) =>
        p.id === bot1.id
          ? { ...p, properties: [sunset.id] }
          : p.id === p1.id
            ? { ...p, properties: [oldHarbor.id] }
            : p
      ),
    });

    // Propose a realistic-but-low trade ($160 for Sunset when p1 needs it for monopoly) so AI counters
    const s1 = engine.applyMove({
      playerId: p1.id,
      turn: state.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.PROPOSE_TRADE,
      data: {
        fromPlayerId: p1.id,
        toPlayerId: bot1.id,
        offeredMoney: 160,
        requestedMoney: 0,
        offeredProperties: [],
        requestedProperties: [sunset.id],
        offeredGetOutOfJailFree: 0,
        requestedGetOutOfJailFree: 0,
      },
    });
    expect(s1.phase).toBe(GamePhase.TRADING);

    // Deterministic random -> triggers counter-offer in evaluateAITradeOffer
    const tradeEval = evaluateAITradeOffer(s1, s1.players[1], s1.activeTrade!, () => 0.25);
    expect(tradeEval.decision).toBe('counter');
    if (tradeEval.decision === 'counter') {
      const sCounter = engine.applyMove({
        playerId: bot1.id,
        turn: s1.turn,
        phase: GamePhase.TRADING,
        action: PlayerAction.PROPOSE_TRADE,
        data: tradeEval.counterOffer,
      });
      expect(sCounter.phase).toBe(GamePhase.TRADING);
      expect(sCounter.activeTrade!.fromPlayerId).toBe(bot1.id);
      expect(sCounter.activeTrade!.toPlayerId).toBe(p1.id);
    }

    // 3. Low-cash AI mortgages unimproved property automatically during its turn
    const lowCashState = {
      ...s1,
      phase: GamePhase.PLAYING,
      activeTrade: undefined,
      currentPlayerIndex: 1,
      diceRoll: { die1: 1, die2: 2, total: 3, isDouble: false },
      players: s1.players.map((p, idx) => (idx === 1 ? { ...p, money: 15 } : p)),
    };
    const lowCashDecision = decideAIMove(lowCashState, lowCashState.players[1]);
    expect(lowCashDecision?.type).toBe('mortgageProperty');
  });

  it('continues game seamlessly with remaining AI or Human players when a human declares bankruptcy', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
      { name: 'Bot 3', isAI: true, aiDifficulty: AIDifficulty.HARD, color: '#2563EB' },
    ]);
    const state = useGameStore.getState().gameState!;
    const p1 = state.players[0];

    // Human declares bankruptcy -> Bots take over cleanly without stopping the game
    const engine = new GameEngine(state);
    const afterBankrupt = engine.applyMove({
      playerId: p1.id,
      turn: state.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.DECLARE_BANKRUPTCY,
      data: {},
    });
    expect(afterBankrupt.players[0].isBankrupt).toBe(true);
    expect(afterBankrupt.phase).toBe(GamePhase.PLAYING);
    expect(afterBankrupt.currentPlayerIndex).toBe(1); // Mr. Bot's turn!

    // Second player declares bankruptcy -> only Bot 3 remains -> GAME_OVER
    const afterSecond = engine.applyMove({
      playerId: afterBankrupt.players[1].id,
      turn: afterBankrupt.turn,
      phase: GamePhase.PLAYING,
      action: PlayerAction.DECLARE_BANKRUPTCY,
      data: {},
    });
    expect(afterSecond.phase).toBe(GamePhase.GAME_OVER);
    expect(afterSecond.winnerId).toBe(afterBankrupt.players[2].id);
  });

  it('records lastRentEvent on visitor landing, renders COLLECT RENT board popup, and supports Guest & Google login', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const state = useGameStore.getState().gameState!;
    const p1 = state.players[0];
    const bot = state.players[1];
    const oldHarbor = state.board.find((p) => p.boardPosition === 3)!; // Rent $4

    // Bot owns Old Harbor; Player 1 rolls 1+2=3 from pos 0 -> lands on 3 and pays $4 rent
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const engine = new GameEngine({
      ...state,
      board: state.board.map((p) =>
        p.id === oldHarbor.id ? { ...p, ownerId: bot.id } : p
      ),
      players: state.players.map((p) =>
        p.id === bot.id ? { ...p, properties: [oldHarbor.id] } : p
      ),
    });
    const roll = createRollDiceMove(p1.id);
    roll.turn = state.turn;
    const nextState = engine.applyMove(roll);
    rngSpy.mockRestore();

    expect(nextState.lastRentEvent).toBeDefined();
    expect(nextState.lastRentEvent?.visitorName).toBe('Player 1');
    expect(nextState.lastRentEvent?.amount).toBe(4);
    expect(nextState.players[1].money).toBe(1504);

    render(
      React.createElement(Board, {
        gameState: nextState,
        currentPlayer: nextState.players[0],
        activeRentAlert: {
          id: nextState.lastRentEvent!.id,
          propertyId: oldHarbor.id,
          boardPosition: 3,
          visitorName: 'Player 1',
          ownerName: 'Mr. Bot',
          amount: 4,
        },
      })
    );
    expect(screen.getByText('COLLECT RENT')).toBeInTheDocument();

    // Guest (Name Only) & Google Login in authStore
    await useAuthStore.getState().guestLogin('Aarav');
    expect(useAuthStore.getState().user?.username).toBe('Aarav');
    expect(useAuthStore.getState().isGuest).toBe(true);

    await useAuthStore.getState().googleLogin('Priya', 'priya@gmail.com');
    expect(useAuthStore.getState().user?.username).toBe('Priya');
    expect(useAuthStore.getState().user?.email).toBe('priya@gmail.com');
    expect(useAuthStore.getState().isGuest).toBe(false);

    // Public vs Private room metadata & password verification
    const storeMap: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storeMap[k] ?? null,
      setItem: (k: string, v: string) => {
        storeMap[k] = v;
      },
      removeItem: (k: string) => {
        delete storeMap[k];
      },
    });
    saveRoomMeta({
      code: 'GR-PVT1',
      name: 'Secret Table',
      visibility: 'private',
      password: 'monopoly99',
      hostName: 'Priya',
      createdAt: Date.now(),
    });
    expect(loadRoomMeta('GR-PVT1')?.name).toBe('Secret Table');
    expect(verifyRoomPassword('GR-PVT1', 'wrong')).toBe(false);
    expect(verifyRoomPassword('GR-PVT1', 'monopoly99')).toBe(true);
    vi.unstubAllGlobals();
  });

  it('prevents AI bankruptcy softlocks via smart liquidation and renders stacked house badges', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false, color: '#10B981' },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const state = useGameStore.getState().gameState!;
    const bot = state.players[1];
    const sunset = state.board.find((p) => p.boardPosition === 1)!;
    const oldHarbor = state.board.find((p) => p.boardPosition === 3)!;

    // 1. AI in debt (-$30) with houses on Brown monopoly -> sells house evenly (not mortgage!)
    const debtWithHousesState = {
      ...state,
      phase: GamePhase.TURN_END,
      currentPlayerIndex: 1,
      board: state.board.map((p) =>
        p.id === sunset.id || p.id === oldHarbor.id
          ? { ...p, ownerId: bot.id, houses: 3 }
          : p
      ),
      players: state.players.map((p) =>
        p.id === bot.id
          ? { ...p, money: -30, properties: [sunset.id, oldHarbor.id] }
          : p
      ),
    };
    const liqDecision = decideAIMove(debtWithHousesState, debtWithHousesState.players[1]);
    expect(liqDecision?.type).toBe('sellHouse');

    // 2. AI with unrecoverable debt (-$900 > recoverable) -> declares bankruptcy immediately
    const unrecoverable = findBestLiquidationMove(
      debtWithHousesState,
      { ...debtWithHousesState.players[1], money: -900 },
      0
    );
    expect(unrecoverable.type).toBe('declareBankruptcy');

    // 3. Board renders distinct 2.5D house icons cleanly for 3-house properties
    const { container } = render(
      React.createElement(Board, {
        gameState: debtWithHousesState,
        currentPlayer: debtWithHousesState.players[0],
      })
    );
    expect(screen.getAllByTitle('3 House(s)').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('.tile-house-row svg').length).toBeGreaterThanOrEqual(6);
  });

  it('prevents stale STATE_SYNC from reducing bids or wallet spend, records auction winner, and protects buy-only privacy', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Player 2', isAI: false },
    ]);
    const base = useGameStore.getState().gameState!;
    const p1 = base.players[0];
    const p2 = base.players[1];
    const targetProp = base.board.find((p) => p.boardPosition === 1)!;

    // 1. Buy decision (!isOpenBidding) should NOT open Buy popup for non-active remote viewer
    useGameStore.setState({ activeRoomCode: 'GR-SYNC1' });
    const decisionState = {
      ...base,
      phase: GamePhase.AUCTION,
      currentPlayerIndex: 1,
      players: [
        { ...p1, clientId: 'other-device' },
        { ...p2, clientId: 'remote-friend' },
      ],
      activeAuction: {
        id: 'auc-1',
        propertyId: targetProp.id,
        currentBid: 0,
        currentBidderId: null,
        bidders: [p1.id, p2.id],
        isOpenBidding: false,
        startedAt: Date.now(),
        endsAt: Date.now() + 25000,
        status: 'active' as const,
      },
    };
    useGameStore.getState().applyRemoteGameState(decisionState);
    expect(useGameStore.getState().showAuctionModal).toBe(false);

    // 2. Open bidding syncs modal, rejects stale lower bid packets, and announces winner in lastAuctionResult
    const openBidState = {
      ...decisionState,
      activeAuction: {
        ...decisionState.activeAuction,
        isOpenBidding: true,
        currentBid: 80,
        currentBidderId: p1.id,
      },
    };
    useGameStore.getState().applyRemoteGameState(openBidState);
    expect(useGameStore.getState().showAuctionModal).toBe(true);
    expect(useGameStore.getState().activeAuction?.currentBid).toBe(80);

    // Attempt stale rollback to bid $30 -> must be ignored!
    const staleBidState = {
      ...openBidState,
      activeAuction: { ...openBidState.activeAuction, currentBid: 30, currentBidderId: p2.id },
    };
    useGameStore.getState().applyRemoteGameState(staleBidState);
    expect(useGameStore.getState().activeAuction?.currentBid).toBe(80);

    // Minimizing an active auction keeps it closed across subsequent bids until manually reopened
    useGameStore.getState().setShowAuctionModal(false, openBidState.activeAuction);
    expect(useGameStore.getState().showAuctionModal).toBe(false);
    const higherBidState = {
      ...openBidState,
      activeAuction: { ...openBidState.activeAuction, currentBid: 95, currentBidderId: p2.id },
    };
    useGameStore.getState().applyRemoteGameState(higherBidState);
    expect(useGameStore.getState().activeAuction?.currentBid).toBe(95);
    expect(useGameStore.getState().showAuctionModal).toBe(false);
    useGameStore.getState().setShowAuctionModal(true, higherBidState.activeAuction);
    expect(useGameStore.getState().showAuctionModal).toBe(true);

    // Finalize auction -> winner recorded cleanly and money deducted
    await useGameStore.getState().passAuction(true);
    const afterWin = useGameStore.getState().gameState!;
    expect(afterWin.lastAuctionResult?.winnerName).toBe(p2.name);
    expect(afterWin.lastAuctionResult?.amount).toBe(95);
    expect(afterWin.players[1].money).toBe(1405);
  });

  it('enforces Rulebook §10 (no trading groups with buildings) and §15 (no ending turn with negative cash)', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Alice', isAI: false },
      { name: 'Bob', isAI: false },
    ]);
    // Direct engine validation using fresh state
    const brown1Pos = 1;
    const brown2Pos = 3;
    const p1Id = 'p-1';
    const p2Id = 'p-2';
    const dummyEngineState = {
      ...useGameStore.getState().gameState!,
      phase: GamePhase.PLAYING,
      turn: 5,
      currentPlayerIndex: 0,
      players: [
        {
          id: p1Id,
          name: 'Alice',
          color: '#10B981',
          money: -50,
          netWorth: 100,
          properties: [] as string[],
          position: 0,
          inJail: false,
          jailTurns: 0,
          getOutOfJailFreeCards: 0,
          isAI: false,
          isBankrupt: false,
          isConnected: true,
          playerIndex: 0,
        },
        {
          id: p2Id,
          name: 'Bob',
          color: '#F59E0B',
          money: 500,
          netWorth: 500,
          properties: [] as string[],
          position: 0,
          inJail: false,
          jailTurns: 0,
          getOutOfJailFreeCards: 0,
          isAI: false,
          isBankrupt: false,
          isConnected: true,
          playerIndex: 1,
        },
      ],
    };
    const b1 = dummyEngineState.board.find((p) => p.boardPosition === brown1Pos)!;
    const b2 = dummyEngineState.board.find((p) => p.boardPosition === brown2Pos)!;
    dummyEngineState.board = dummyEngineState.board.map((p) =>
      p.id === b1.id ? { ...p, ownerId: p1Id, houses: 1 } : p.id === b2.id ? { ...p, ownerId: p1Id, houses: 0 } : p
    );
    dummyEngineState.players[0].properties = [b1.id, b2.id];

    const engine = new GameEngine(dummyEngineState);
    // 1. Trading b2 while b1 in same group has a house must throw InvalidTradeError
    expect(() =>
      engine.applyMove({
        playerId: p1Id,
        turn: 5,
        phase: GamePhase.PLAYING,
        action: PlayerAction.PROPOSE_TRADE,
        data: {
          fromPlayerId: p1Id,
          toPlayerId: p2Id,
          offeredMoney: 0,
          requestedMoney: 50,
          offeredProperties: [b2.id],
          requestedProperties: [],
          offeredGetOutOfJailFree: 0,
          requestedGetOutOfJailFree: 0,
        },
      })
    ).toThrow(/buildings/i);

    // 2. Ending turn while money < 0 must throw InsufficientFundsError
    expect(() => engine.applyMove(createEndTurnMove(p1Id))).toThrow();
  });

  it('deducts rent from human visitor (pays AI) and AI visitor (pays human), and renders PAID vs COLLECT RENT on Board', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Human', isAI: false, color: '#10B981' },
      { name: 'Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM, color: '#F59E0B' },
    ]);
    const base = useGameStore.getState().gameState!;
    const human = base.players[0];
    const bot = base.players[1];
    const prop = base.board.find((p) => p.boardPosition === 3)!; // Rent $4

    // Case A: Human lands on Bot's property -> Human loses $4, Bot gains $4
    const botOwnerState = {
      ...base,
      currentPlayerIndex: 0,
      board: base.board.map((p) => (p.id === prop.id ? { ...p, ownerId: bot.id } : p)),
      players: base.players.map((p) => (p.id === bot.id ? { ...p, properties: [prop.id] } : p)),
    };
    const rng1 = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
    const rollHuman = createRollDiceMove(human.id);
    rollHuman.turn = botOwnerState.turn;
    const afterHumanPays = new GameEngine(botOwnerState).applyMove(rollHuman);
    rng1.mockRestore();

    expect(afterHumanPays.players[0].money).toBe(1496);
    expect(afterHumanPays.players[1].money).toBe(1504);

    // Payer perspective on Board: PAID BOT / -$4
    const { rerender } = render(
      React.createElement(Board, {
        gameState: afterHumanPays,
        currentPlayer: afterHumanPays.players[0],
        canCollectRent: false,
        activeRentAlert: {
          id: afterHumanPays.lastRentEvent!.id,
          propertyId: prop.id,
          boardPosition: 3,
          visitorName: 'Human',
          ownerName: 'Bot',
          amount: 4,
        },
      })
    );
    expect(screen.getByText('PAID BOT')).toBeInTheDocument();
    expect(screen.getByText(/-\$4/)).toBeInTheDocument();

    // Case B: Bot lands on Human's property -> Bot loses $4, Human gains $4; Owner perspective shows COLLECT RENT / +$4
    const humanOwnerState = {
      ...base,
      currentPlayerIndex: 1,
      board: base.board.map((p) => (p.id === prop.id ? { ...p, ownerId: human.id } : p)),
      players: base.players.map((p) => (p.id === human.id ? { ...p, properties: [prop.id] } : p)),
    };
    const rng2 = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3
    const rollBot = createRollDiceMove(bot.id);
    rollBot.turn = humanOwnerState.turn;
    const afterBotPays = new GameEngine(humanOwnerState).applyMove(rollBot);
    rng2.mockRestore();

    expect(afterBotPays.players[1].money).toBe(1496);
    expect(afterBotPays.players[0].money).toBe(1504);

    rerender(
      React.createElement(Board, {
        gameState: afterBotPays,
        currentPlayer: afterBotPays.players[0],
        canCollectRent: true,
        activeRentAlert: {
          id: afterBotPays.lastRentEvent!.id,
          propertyId: prop.id,
          boardPosition: 3,
          visitorName: 'Bot',
          ownerName: 'Human',
          amount: 4,
        },
      })
    );
    expect(screen.getByText('COLLECT RENT')).toBeInTheDocument();
    expect(screen.getByText(/\+\$4/)).toBeInTheDocument();
  });

  it('charges 10x dice roll when a player owns both Utilities', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'Visitor', isAI: false },
      { name: 'Utility Baron', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    const state = useGameStore.getState().gameState!;
    const utilities = state.board.filter((p) => p.group === PropertyGroup.UTILITY);
    expect(utilities.length).toBe(2);

    const ownerId = state.players[1].id;
    const utilityIds = utilities.map((u) => u.id);
    const updatedBoard = state.board.map((p) =>
      utilityIds.includes(p.id) ? { ...p, ownerId } : p
    );
    const ownedUtility = updatedBoard.find((p) => p.id === utilities[0].id)!;
    const singleUtilityBoard = state.board.map((p) =>
      p.id === utilities[0].id ? { ...p, ownerId } : p
    );
    const dice = { die1: 3, die2: 5, isDouble: false, total: 8 };
    expect(calculateRent(ownedUtility, singleUtilityBoard, dice)).toBe(32);
    expect(calculateRent(ownedUtility, updatedBoard, dice)).toBe(80);
  });

  it('allows MORTGAGE_PROPERTY in JAIL_DECISION and clamps card transfers & auctionOnDecline: false', async () => {
    await useGameStore.getState().startLocalGame([
      { name: 'P1', isAI: false },
      { name: 'P2', isAI: false },
      { name: 'P3', isAI: false },
    ]);
    const base = useGameStore.getState().gameState!;
    const p1 = base.players[0];
    const p2 = base.players[1];
    const p3 = base.players[2];
    const cheapProp = base.board.find((p) => p.boardPosition === 1)!; // Mediterranean / price $60, mortgage $30

    // 1. MORTGAGE_PROPERTY works during GamePhase.JAIL_DECISION
    const jailState = {
      ...base,
      phase: GamePhase.JAIL_DECISION,
      currentPlayerIndex: 0,
      board: base.board.map((p) => (p.id === cheapProp.id ? { ...p, ownerId: p1.id } : p)),
      players: base.players.map((p, idx) =>
        idx === 0 ? { ...p, inJail: true, jailTurns: 2, money: 20, properties: [cheapProp.id] } : p
      ),
    };
    const afterMortgage = new GameEngine(jailState).applyMove({
      playerId: p1.id,
      turn: jailState.turn,
      phase: GamePhase.JAIL_DECISION,
      action: PlayerAction.MORTGAGE_PROPERTY,
      data: { propertyId: cheapProp.id },
    });
    expect(afterMortgage.players[0].money).toBe(20 + cheapProp.mortgageValue);

    // 2. receiveFromEachPlayer clamps to insolvent debtors (no fake cash created)
    const receiveState = {
      ...base,
      currentPlayerIndex: 0,
      chanceDeck: [
        {
          id: 'test-recv-each',
          type: 'chance' as const,
          text: 'Collect $50 from each player',
          action: { type: 'receiveFromEachPlayer' as const, amount: 50 },
        },
        ...base.chanceDeck,
      ],
      players: [
        { ...p1, position: 4, money: 100 }, // 4 + 3 = 7 (Chance)
        { ...p2, money: 10 },
        { ...p3, money: 100 },
      ],
    };
    const rngRecv = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // 1+2=3 -> pos 7
    const rollRecv = createRollDiceMove(p1.id);
    rollRecv.turn = receiveState.turn;
    const afterRecv = new GameEngine(receiveState).applyMove(rollRecv);
    rngRecv.mockRestore();
    // P2 only had $10, P3 paid $50 -> P1 receives 10 + 50 = 60 (160 total, NOT 200)
    expect(afterRecv.players[0].money).toBe(160);
    expect(afterRecv.players[1].money).toBe(-40);
    expect(afterRecv.players[2].money).toBe(50);

    // 3. payEachPlayer clamps to insolvent payer (no fake cash given to recipients)
    const payState = {
      ...base,
      currentPlayerIndex: 0,
      chanceDeck: [
        {
          id: 'test-pay-each',
          type: 'chance' as const,
          text: 'Pay $50 to each player',
          action: { type: 'payEachPlayer' as const, amount: 50 },
        },
        ...base.chanceDeck,
      ],
      players: [
        { ...p1, position: 4, money: 15 }, // 4 + 3 = 7 (Chance)
        { ...p2, money: 100 },
        { ...p3, money: 100 },
      ],
    };
    const rngPay = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2);
    const rollPay = createRollDiceMove(p1.id);
    rollPay.turn = payState.turn;
    const afterPay = new GameEngine(payState).applyMove(rollPay);
    rngPay.mockRestore();
    const totalRecipientGain =
      (afterPay.players[1].money - 100) + (afterPay.players[2].money - 100);
    expect(totalRecipientGain).toBe(15);

    // 4. auctionOnDecline: false leaves unaffordable unowned property unowned without starting an auction
    const noAuctionState = {
      ...base,
      rulesConfig: { ...base.rulesConfig, auctionOnDecline: false },
      currentPlayerIndex: 0,
      players: base.players.map((p, idx) => (idx === 0 ? { ...p, money: 10 } : p)),
    };
    const rngNoAuc = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.2); // pos 3 ($60)
    const rollNoAuc = createRollDiceMove(p1.id);
    rollNoAuc.turn = noAuctionState.turn;
    const afterNoAuc = new GameEngine(noAuctionState).applyMove(rollNoAuc);
    rngNoAuc.mockRestore();
    expect(afterNoAuc.activeAuction).toBeUndefined();
    expect(afterNoAuc.phase).toBe(GamePhase.PLAYING);
    expect(afterNoAuc.board.find((p) => p.boardPosition === 3)?.ownerId).toBeNull();
  });
});
