// Game State Machine

import type { GameState, GamePhase, PlayerAction, RulesConfig, Move, UUID, DiceRoll, Player, Property, TradeOffer, Auction, Card } from '@monopoly/shared';
import {
  GamePhase as GamePhaseEnum,
  PlayerAction as PlayerActionEnum,
  PropertyType,
  GAME_CONSTANTS,
  DEFAULT_RULES_CONFIG,
} from '@monopoly/shared';
import {
  generateUUID,
  rollDice,
  calculateNextPosition,
  didPassGo,
  calculateNetWorth,
  getPropertyAtPosition,
  getPlayerProperties,
  hasMonopoly,
  calculateRent,
  getNextPlayerIndex,
  checkGameOver,
  cloneGameState,
  mergeRulesConfig,
  createInitialGameState,
  formatMoney,
} from '@monopoly/shared';
import { GameNotFoundError, InvalidGamePhaseError, NotYourTurnError, PlayerNotInGameError, PlayerBankruptError, InsufficientFundsError, PropertyNotFoundError, PropertyNotOwnedError, PropertyAlreadyOwnedError, PropertyMortgagedError, CannotMortgageWithHousesError, MustBuildEvenlyError, MaxHousesReachedError, MaxHotelsReachedError, InvalidTradeError, TradeNotFoundError, TradeExpiredError, TradeAlreadyResolvedError, AuctionNotFoundError, AuctionEndedError, InvalidBidError, NotInJailError, AlreadyRolledError, MustResolveJailFirstError, NoGetOutOfJailFreeCardError } from '@monopoly/shared';

/**
 * Game Engine Class - Handles all game logic and state transitions
 */
export class GameEngine {
  private state: GameState;
  private moveEvents: string[] = [];
  private moveRelatedPropertyId?: UUID;

  constructor(initialState: GameState) {
    this.state = initialState;
  }

  /**
   * Get current game state (read-only)
   */
  getState(): Readonly<GameState> {
    return this.state;
  }

  /**
   * Get mutable state for internal use
   */
  protected getMutableState(): GameState {
    return this.state;
  }

  /**
   * Apply a move and return new state
   */
  applyMove(move: Omit<Move, 'id' | 'timestamp'>): GameState {
    const newState = cloneGameState(this.state);
    const fullMove: Move = {
      ...move,
      id: generateUUID(),
      timestamp: Date.now(),
    };

    // Validate move
    this.validateMove(newState, fullMove);

    // Execute move based on action
    this.executeMove(newState, fullMove);

    // Add to move log (capped cleanly to keep clones & sync frames fast over long matches)
    newState.moveLog.push(fullMove);
    if (newState.moveLog.length > 120) {
      newState.moveLog.splice(0, newState.moveLog.length - 120);
    }

    // Update state
    this.state = newState;
    return newState;
  }

  /**
   * Validate a move before execution
   */
  private validateMove(state: GameState, move: Move): void {
    // Check game exists
    if (!state) {
      throw new GameNotFoundError('unknown');
    }

    // Check game not ended
    if (state.phase === GamePhaseEnum.GAME_OVER) {
      throw new InvalidGamePhaseError(state.id, state.phase, 'playing');
    }

    // Check player exists and is not bankrupt
    const player = state.players.find(p => p.id === move.playerId);
    if (!player) {
      throw new PlayerNotInGameError(state.id, move.playerId);
    }
    if (player.isBankrupt) {
      throw new PlayerBankruptError(move.playerId);
    }

    // Check it's player's turn (except for certain actions)
    const currentPlayer = state.players[state.currentPlayerIndex];
    const isCurrentPlayer = currentPlayer.id === move.playerId;

    // Actions that can be done out of turn
    const outOfTurnActions = [
      PlayerActionEnum.ACCEPT_TRADE,
      PlayerActionEnum.REJECT_TRADE,
      PlayerActionEnum.AUCTION_BID,
    ];

    // Allow activeTrade recipient to send a counter-offer during TRADING
    const isTradeCounterOffer =
      state.phase === GamePhaseEnum.TRADING &&
      move.action === PlayerActionEnum.PROPOSE_TRADE &&
      state.activeTrade?.toPlayerId === move.playerId;

    if (!isCurrentPlayer && !outOfTurnActions.includes(move.action) && !isTradeCounterOffer) {
      throw new NotYourTurnError(state.id, move.playerId, currentPlayer.id);
    }

    // Phase-specific validation
    this.validatePhaseAction(state, move);
  }

  /**
   * Validate action is allowed in current phase
   */
  private validatePhaseAction(state: GameState, move: Move): void {
    const { phase } = state;

    switch (move.action) {
      case PlayerActionEnum.ROLL_DICE:
        if (phase !== GamePhaseEnum.PLAYING) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
      case PlayerActionEnum.BUY_PROPERTY:
      case PlayerActionEnum.AUCTION_BID:
        if (phase !== GamePhaseEnum.AUCTION) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.AUCTION);
        }
        break;
      case PlayerActionEnum.PROPOSE_TRADE:
      case PlayerActionEnum.ACCEPT_TRADE:
      case PlayerActionEnum.REJECT_TRADE:
        if (
          phase !== GamePhaseEnum.TRADING &&
          phase !== GamePhaseEnum.PLAYING &&
          phase !== GamePhaseEnum.TURN_END
        ) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.TRADING);
        }
        break;
      case PlayerActionEnum.PAY_JAIL_BAIL:
      case PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE:
        if (phase !== GamePhaseEnum.JAIL_DECISION && phase !== GamePhaseEnum.PLAYING) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.JAIL_DECISION);
        }
        break;
      case PlayerActionEnum.SELL_HOUSE:
      case PlayerActionEnum.MORTGAGE_PROPERTY:
        if (
          phase !== GamePhaseEnum.PLAYING &&
          phase !== GamePhaseEnum.TURN_END &&
          phase !== GamePhaseEnum.JAIL_DECISION
        ) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
      case PlayerActionEnum.BUILD_HOUSE:
      case PlayerActionEnum.UNMORTGAGE_PROPERTY:
        if (phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TURN_END) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
      case PlayerActionEnum.END_TURN:
        if (phase !== GamePhaseEnum.PLAYING && phase !== GamePhaseEnum.TURN_END) {
          throw new InvalidGamePhaseError(state.id, phase, GamePhaseEnum.PLAYING);
        }
        break;
    }
  }

  /**
   * Execute a move based on action type
   */
  private executeMove(state: GameState, move: Move): void {
    this.moveEvents = [];
    this.moveRelatedPropertyId = undefined;
    switch (move.action) {
      case PlayerActionEnum.ROLL_DICE:
        this.executeRollDice(state, move);
        break;
      case PlayerActionEnum.BUY_PROPERTY:
        this.executeBuyProperty(state, move);
        break;
      case PlayerActionEnum.AUCTION_BID:
        this.executeAuctionBid(state, move);
        break;
      case PlayerActionEnum.PAY_JAIL_BAIL:
        this.executePayJailBail(state, move);
        break;
      case PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE:
        this.executeUseGetOutOfJailFree(state, move);
        break;
      case PlayerActionEnum.BUILD_HOUSE:
        this.executeBuildHouse(state, move);
        break;
      case PlayerActionEnum.SELL_HOUSE:
        this.executeSellHouse(state, move);
        break;
      case PlayerActionEnum.MORTGAGE_PROPERTY:
        this.executeMortgageProperty(state, move);
        break;
      case PlayerActionEnum.UNMORTGAGE_PROPERTY:
        this.executeUnmortgageProperty(state, move);
        break;
      case PlayerActionEnum.PROPOSE_TRADE:
        this.executeProposeTrade(state, move);
        break;
      case PlayerActionEnum.ACCEPT_TRADE:
        this.executeAcceptTrade(state, move);
        break;
      case PlayerActionEnum.REJECT_TRADE:
        this.executeRejectTrade(state, move);
        break;
      case PlayerActionEnum.END_TURN:
        this.executeEndTurn(state, move);
        break;
      case PlayerActionEnum.DECLARE_BANKRUPTCY:
        this.executeDeclareBankruptcy(state, move);
        break;
    }

    if (this.moveEvents.length > 0 || this.moveRelatedPropertyId) {
      const baseData =
        move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : {};
      move.data = {
        ...baseData,
        ...(this.moveRelatedPropertyId && !baseData.propertyId
          ? { propertyId: this.moveRelatedPropertyId }
          : {}),
        ...(this.moveEvents.length > 0 ? { summary: this.moveEvents.join(' • ') } : {}),
      };
    }
  }

  // ============================================
  // Action Implementations
  // ============================================

  private executeRollDice(state: GameState, move: Move): void {
    const player = state.players[state.currentPlayerIndex];
    state.lastTaxPaid = undefined;
    state.lastRentEvent = undefined;
    state.lastAuctionResult = undefined;
    state.gotOutOfJailWithDoubles = false;

    // Check if already rolled this turn
    if (state.diceRoll) {
      throw new AlreadyRolledError(player.id);
    }

    // Roll dice
    const diceRoll = rollDice();
    state.diceRoll = diceRoll;
    move.data = {
      ...(move.data && typeof move.data === 'object' ? (move.data as Record<string, unknown>) : {}),
      dice: [diceRoll.die1, diceRoll.die2],
    };
    this.moveEvents.push(
      `Rolled ${diceRoll.die1}+${diceRoll.die2} (${diceRoll.total}${diceRoll.isDouble ? ', Doubles!' : ''})`
    );

    // Handle jail turn according to Official Monopoly Rulebook
    if (player.inJail) {
      state.doublesCount = 0;
      if (diceRoll.isDouble) {
        // Rolling doubles releases the player from Jail and moves them immediately,
        // WITHOUT granting an extra turn.
        player.inJail = false;
        player.jailTurns = 0;
        state.gotOutOfJailWithDoubles = true;
        this.moveEvents.push('Escaped Jail on Doubles!');
        this.movePlayer(state, player, diceRoll.total);
      } else {
        player.jailTurns++;
        if (player.jailTurns >= state.rulesConfig.maxJailTurns) {
          // 3rd failed roll: must pay $50 bail (or use card) and immediately move by that roll
          const bail = state.rulesConfig.bailAmount;
          if (player.money >= bail) {
            player.money -= bail;
            if (state.rulesConfig.freeParkingCollectsTaxes) {
              state.freeParkingJackpot += bail;
            }
            player.inJail = false;
            player.jailTurns = 0;
            state.phase = GamePhaseEnum.PLAYING;
            this.moveEvents.push(`3rd Jail fail — paid ${formatMoney(bail)} bail`);
            this.movePlayer(state, player, diceRoll.total);
          } else if (player.getOutOfJailFreeCards > 0) {
            player.getOutOfJailFreeCards--;
            player.inJail = false;
            player.jailTurns = 0;
            state.phase = GamePhaseEnum.PLAYING;
            this.moveEvents.push('3rd Jail fail — used Jail Free card');
            this.movePlayer(state, player, diceRoll.total);
          } else {
            // Player must raise bail (sell/mortgage) or declare bankruptcy
            state.phase = GamePhaseEnum.JAIL_DECISION;
            state.pendingJailDecisionPlayerId = player.id;
            this.moveEvents.push('3rd Jail fail — must raise bail');
          }
        } else {
          state.phase = GamePhaseEnum.TURN_END;
          this.moveEvents.push(
            `Stayed in Jail (${player.jailTurns}/${state.rulesConfig.maxJailTurns})`
          );
        }
      }
      return;
    }

    // Handle consecutive doubles (3 doubles -> Go directly to Jail, turn ends)
    if (diceRoll.isDouble) {
      state.doublesCount++;
      if (state.doublesCount >= GAME_CONSTANTS.DOUBLES_MAX) {
        this.moveEvents.push('3 consecutive doubles — Sent to Jail!');
        this.sendToJail(state, player);
        state.doublesCount = 0;
        return;
      }
    } else {
      state.doublesCount = 0;
    }

    // Normal movement
    this.movePlayer(state, player, diceRoll.total);
  }

  private resolveLanding(
    state: GameState,
    player: Player,
    position: number,
    rentOptions?: { railroadMultiplier?: number; utilityMultiplier?: number }
  ): void {
    const property = getPropertyAtPosition(state.board, position);
    if (!property) return;

    switch (property.type) {
      case PropertyType.STREET:
      case PropertyType.RAILROAD:
      case PropertyType.UTILITY:
        this.handlePropertyLanding(state, player, property, rentOptions);
        break;
      case PropertyType.SPECIAL:
        this.handleSpecialSpace(state, player, property);
        break;
    }
  }

  private movePlayer(state: GameState, player: Player, spaces: number): void {
    const oldPosition = player.position;
    const newPosition = calculateNextPosition(oldPosition, spaces);
    player.position = newPosition;

    // Collect $200 salary when passing or landing on GO
    if (didPassGo(oldPosition, newPosition)) {
      player.money += state.rulesConfig.goSalary;
      this.moveEvents.push(`Passed GO (+${formatMoney(state.rulesConfig.goSalary)})`);
    }

    this.resolveLanding(state, player, newPosition);
  }

  private handlePropertyLanding(
    state: GameState,
    player: Player,
    property: Property,
    rentOptions?: { railroadMultiplier?: number; utilityMultiplier?: number }
  ): void {
    this.moveRelatedPropertyId = property.id;
    if (property.ownerId === null) {
      // Unowned - offer to buy (or auction on decline)
      if (player.money >= property.price) {
        this.moveEvents.push(`Landed on ${property.name} (${formatMoney(property.price)})`);
        state.phase = GamePhaseEnum.AUCTION;
        state.activeAuction = {
          id: generateUUID(),
          propertyId: property.id,
          currentBid: 0,
          currentBidderId: null,
          isOpenBidding: false,
          bidders: state.players.filter(p => !p.isBankrupt).map(p => p.id),
          startedAt: Date.now(),
          endsAt: Date.now() + GAME_CONSTANTS.AUCTION_TIMEOUT_MS,
          status: 'active',
        };
      } else if (state.rulesConfig.auctionOnDecline) {
        // Can't afford printed price -> immediate auction when auctions are enabled
        this.moveEvents.push(`Landed on ${property.name} — straight to Live Auction`);
        this.startAuction(state, property);
      } else {
        this.moveEvents.push(`Landed on ${property.name} (unable to buy)`);
      }
    } else if (property.ownerId !== player.id) {
      // Owned by another player - collect rent unless mortgaged
      if (property.isMortgaged) {
        this.moveEvents.push(`Landed on mortgaged ${property.name} ($0 rent)`);
        return;
      }
      let rent = calculateRent(property, state.board, state.diceRoll);
      if (property.type === PropertyType.RAILROAD && rentOptions?.railroadMultiplier) {
        rent *= rentOptions.railroadMultiplier;
      } else if (property.type === PropertyType.UTILITY && rentOptions?.utilityMultiplier) {
        rent = (state.diceRoll?.total ?? 7) * rentOptions.utilityMultiplier;
      }
      if (rent > 0) {
        const owner = state.players.find((p) => p.id === property.ownerId);
        this.transferMoney(state, player.id, property.ownerId, rent);
        this.moveEvents.push(
          `Landed on ${property.name} — Paid ${formatMoney(rent)} rent to ${owner?.name ?? 'owner'}`
        );
        state.lastRentEvent = {
          id: generateUUID(),
          propertyId: property.id,
          propertyName: property.name,
          boardPosition: property.boardPosition,
          visitorId: player.id,
          visitorName: player.name,
          ownerId: property.ownerId,
          amount: rent,
          timestamp: Date.now(),
        };
      }
    } else {
      this.moveEvents.push(`Visited own property ${property.name}`);
    }
  }

  private handleSpecialSpace(state: GameState, player: Player, property: Property): void {
    this.moveRelatedPropertyId = property.id;
    switch (property.boardPosition) {
      case GAME_CONSTANTS.GO_POSITION:
        this.moveEvents.push('Landed on GO!');
        break;
      case GAME_CONSTANTS.JAIL_POSITION:
        this.moveEvents.push('Just Visiting Jail');
        break;
      case GAME_CONSTANTS.FREE_PARKING_POSITION:
        if (state.rulesConfig.freeParkingJackpot && state.freeParkingJackpot > 0) {
          const won = state.freeParkingJackpot;
          player.money += won;
          state.freeParkingJackpot = 0;
          this.moveEvents.push(`Free Parking Jackpot! Won ${formatMoney(won)}`);
        } else {
          this.moveEvents.push('Landed on Free Parking');
        }
        break;
      case GAME_CONSTANTS.GO_TO_JAIL_POSITION:
        this.moveEvents.push('Landed on Go To Jail — Locked up!');
        this.sendToJail(state, player);
        break;
      // Income Tax, Luxury Tax, Chance, and Community Chest
      default: {
        const lowerName = property.name.toLowerCase();
        if (lowerName.includes('income tax')) {
          const flatAmount = state.rulesConfig.incomeTaxAmount;
          const tax =
            state.rulesConfig.incomeTaxMode === 'classic10Percent'
              ? Math.min(flatAmount, Math.floor(calculateNetWorth(player, state.board) * 0.1))
              : flatAmount;
          player.money -= tax;
          if (state.rulesConfig.freeParkingCollectsTaxes) {
            state.freeParkingJackpot += tax;
          }
          this.moveEvents.push(
            `Paid ${formatMoney(tax)} Income Tax${state.rulesConfig.freeParkingCollectsTaxes ? ' (to Free Parking)' : ''}`
          );
          state.lastTaxPaid = {
            playerId: player.id,
            taxName: 'Income Tax',
            amount: tax,
            toFreeParking: state.rulesConfig.freeParkingCollectsTaxes,
          };
        } else if (lowerName.includes('luxury tax')) {
          const tax = state.rulesConfig.luxuryTaxAmount;
          player.money -= tax;
          if (state.rulesConfig.freeParkingCollectsTaxes) {
            state.freeParkingJackpot += tax;
          }
          this.moveEvents.push(
            `Paid ${formatMoney(tax)} Luxury Tax${state.rulesConfig.freeParkingCollectsTaxes ? ' (to Free Parking)' : ''}`
          );
          state.lastTaxPaid = {
            playerId: player.id,
            taxName: 'Luxury Tax',
            amount: tax,
            toFreeParking: state.rulesConfig.freeParkingCollectsTaxes,
          };
        } else if (lowerName.includes('chance')) {
          this.drawAndResolveCard(state, player, 'chance');
        } else if (lowerName.includes('community chest')) {
          this.drawAndResolveCard(state, player, 'communityChest');
        }
        break;
      }
    }
  }

  private drawAndResolveCard(
    state: GameState,
    player: Player,
    deckType: 'chance' | 'communityChest'
  ): void {
    const deck = deckType === 'chance' ? state.chanceDeck : state.communityChestDeck;
    const discard = deckType === 'chance' ? state.chanceDiscard : state.communityChestDiscard;

    if (deck.length === 0 && discard.length > 0) {
      deck.push(...discard.splice(0, discard.length));
    }
    const card = deck.shift();
    if (!card) return;
    discard.push(card);

    const deckLabel = deckType === 'chance' ? 'Chance' : 'Community Chest';
    this.moveEvents.push(`${deckLabel}: "${card.text}"`);

    const action = card.action;
    switch (action.type) {
      case 'receiveMoney':
        player.money += action.amount;
        break;
      case 'payMoney':
        player.money -= action.amount;
        if (state.rulesConfig.freeParkingCollectsTaxes) {
          state.freeParkingJackpot += action.amount;
        }
        break;
      case 'receiveFromEachPlayer':
        for (const other of state.players) {
          if (other.id !== player.id && !other.isBankrupt) {
            this.transferMoney(state, other.id, player.id, action.amount);
          }
        }
        break;
      case 'payEachPlayer':
        for (const other of state.players) {
          if (other.id !== player.id && !other.isBankrupt) {
            this.transferMoney(state, player.id, other.id, action.amount);
          }
        }
        break;
      case 'getOutOfJailFree':
        player.getOutOfJailFreeCards += 1;
        break;
      case 'goToJail':
        this.sendToJail(state, player);
        break;
      case 'advanceTo': {
        // Collect GO salary whenever advancing clockwise passes/lands on GO
        if (action.collectGo !== false && action.target <= player.position) {
          player.money += state.rulesConfig.goSalary;
        }
        player.position = action.target;
        if (action.target !== GAME_CONSTANTS.GO_POSITION) {
          this.resolveLanding(state, player, action.target);
        }
        break;
      }
      case 'moveRelative': {
        const nextPos = (player.position + action.spaces + GAME_CONSTANTS.BOARD_SIZE) % GAME_CONSTANTS.BOARD_SIZE;
        player.position = nextPos;
        this.resolveLanding(state, player, nextPos);
        break;
      }
      case 'payPerHouseHotel': {
        let total = 0;
        for (const prop of state.board) {
          if (prop.ownerId === player.id) {
            total += prop.houses === 5 ? action.perHotel : prop.houses * action.perHouse;
          }
        }
        player.money -= total;
        if (state.rulesConfig.freeParkingCollectsTaxes && total > 0) {
          state.freeParkingJackpot += total;
        }
        break;
      }
      case 'advanceToNearest': {
        const targets = state.board
          .filter((p) => p.type === action.targetType)
          .map((p) => p.boardPosition)
          .sort((a, b) => a - b);
        const next = targets.find((pos) => pos > player.position) ?? targets[0];
        if (next !== undefined) {
          if (next < player.position) {
            player.money += state.rulesConfig.goSalary;
          }
          player.position = next;
          this.resolveLanding(state, player, next, {
            railroadMultiplier: action.targetType === PropertyType.RAILROAD ? action.multiplier : undefined,
            utilityMultiplier: action.targetType === PropertyType.UTILITY ? action.multiplier : undefined,
          });
        }
        break;
      }
    }
  }

  private sendToJail(state: GameState, player: Player): void {
    player.inJail = true;
    player.jailTurns = 0;
    player.position = GAME_CONSTANTS.JAIL_POSITION;
    state.phase = GamePhaseEnum.TURN_END;
  }

  private startAuction(state: GameState, property: Property): void {
    state.phase = GamePhaseEnum.AUCTION;
    state.activeAuction = {
      id: generateUUID(),
      propertyId: property.id,
      currentBid: 0,
      currentBidderId: null,
      isOpenBidding: true,
      bidders: state.players.filter(p => !p.isBankrupt).map(p => p.id),
      startedAt: Date.now(),
      endsAt: Date.now() + GAME_CONSTANTS.AUCTION_TIMEOUT_MS,
      status: 'active',
    };
  }

  private executeBuyProperty(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== null) throw new PropertyAlreadyOwnedError(propertyId, property.ownerId);

    const player = state.players[state.currentPlayerIndex];
    if (player.money < property.price) throw new InsufficientFundsError(player.id, property.price, player.money);

    // Buy property
    player.money -= property.price;
    property.ownerId = player.id;
    player.properties.push(property.id);
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Bought ${property.name} (${formatMoney(property.price)})`);

    // End auction phase
    state.phase = GamePhaseEnum.PLAYING;
    state.activeAuction = undefined;
  }

  private executeAuctionBid(state: GameState, move: Move): void {
    const { auctionId, amount } = move.data as { auctionId: UUID; amount: number };
    const auction = state.activeAuction;
    if (!auction || auction.id !== auctionId) throw new AuctionNotFoundError(auctionId);
    if (auction.status !== 'active') throw new AuctionEndedError(auctionId);

    const player = state.players.find(p => p.id === move.playerId);
    if (!player) throw new PlayerNotInGameError(state.id, move.playerId);
    if (player.isBankrupt) throw new PlayerBankruptError(player.id);
    if (!auction.bidders.includes(player.id)) throw new InvalidBidError('Player not in auction');
    if (!Number.isFinite(amount) || amount < 10) throw new InvalidBidError('Minimum bid is $10');
    if (amount <= auction.currentBid) throw new InvalidBidError('Bid must be higher than current bid');
    if (player.money < amount) throw new InsufficientFundsError(player.id, amount, player.money);

    auction.isOpenBidding = true;
    auction.currentBid = Math.floor(amount);
    auction.currentBidderId = player.id;
    const bidProp = state.board.find((p) => p.id === auction.propertyId);
    this.moveRelatedPropertyId = auction.propertyId;
    this.moveEvents.push(
      `Bid ${formatMoney(auction.currentBid)} on ${bidProp?.name ?? 'property'}`
    );
  }

  private executePayJailBail(state: GameState, move: Move): void {
    const player = state.players[state.currentPlayerIndex];
    if (!player.inJail) throw new NotInJailError(player.id);

    const bail = state.rulesConfig.bailAmount;
    if (player.money < bail) throw new InsufficientFundsError(player.id, bail, player.money);

    player.money -= bail;
    if (state.rulesConfig.freeParkingCollectsTaxes) {
      state.freeParkingJackpot += bail;
    }
    player.inJail = false;
    player.jailTurns = 0;
    state.phase = GamePhaseEnum.PLAYING;
    state.pendingJailDecisionPlayerId = undefined;
    this.moveEvents.push(`Paid ${formatMoney(bail)} Jail bail — Released!`);

    // If paid after failing the 3rd roll, immediately move forward by that roll
    if (state.diceRoll) {
      this.movePlayer(state, player, state.diceRoll.total);
    }
  }

  private executeUseGetOutOfJailFree(state: GameState, move: Move): void {
    const player = state.players[state.currentPlayerIndex];
    if (!player.inJail) throw new NotInJailError(player.id);
    if (player.getOutOfJailFreeCards <= 0) throw new NoGetOutOfJailFreeCardError(player.id);

    player.getOutOfJailFreeCards--;
    player.inJail = false;
    player.jailTurns = 0;
    state.phase = GamePhaseEnum.PLAYING;
    state.pendingJailDecisionPlayerId = undefined;
    this.moveEvents.push('Used Jail Free card — Released!');

    // If played after failing the 3rd roll, immediately move forward by that roll
    if (state.diceRoll) {
      this.movePlayer(state, player, state.diceRoll.total);
    }
  }

  private executeBuildHouse(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (property.isMortgaged) throw new PropertyMortgagedError(propertyId);
    if (property.houses >= 5) throw new MaxHotelsReachedError();

    const player = state.players[state.currentPlayerIndex];
    const houseCost = property.houseCost;

    // Check monopoly & ensure NO property in the color group is mortgaged
    if (!hasMonopoly(state.board, player.id, property.group!)) {
      throw new InvalidTradeError('Must own all properties in group to build');
    }
    const groupProps = state.board.filter(p => p.group === property.group && p.type === PropertyType.STREET);
    if (groupProps.some(p => p.isMortgaged)) {
      throw new PropertyMortgagedError(propertyId);
    }

    // Check even building rule
    if (state.rulesConfig.mustBuildEvenly) {
      const minHouses = Math.min(...groupProps.map(p => p.houses));
      if (property.houses > minHouses) {
        throw new MustBuildEvenlyError(property.group!);
      }
    }

    if (player.money < houseCost) throw new InsufficientFundsError(player.id, houseCost, player.money);

    // Check Bank house/hotel supply limits (32 houses total, 12 hotels total)
    const totalHouses = state.board.reduce((sum, p) => sum + (p.houses >= 1 && p.houses <= 4 ? p.houses : 0), 0);
    const totalHotels = state.board.filter(p => p.houses === 5).length;

    if (property.houses === 4) {
      // Building hotel
      if (totalHotels >= state.rulesConfig.maxHotels) throw new MaxHotelsReachedError();
    } else {
      if (totalHouses >= state.rulesConfig.maxHouses) throw new MaxHousesReachedError();
    }

    player.money -= houseCost;
    property.houses++;
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(
      `Built ${property.houses === 5 ? 'Hotel' : `House #${property.houses}`} on ${property.name} (-${formatMoney(houseCost)})`
    );
  }

  private executeSellHouse(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (property.houses === 0) throw new InvalidTradeError('No houses to sell');

    const player = state.players[state.currentPlayerIndex];

    // Check even building rule
    if (state.rulesConfig.mustBuildEvenly) {
      const groupProps = state.board.filter(p => p.group === property.group && p.type === PropertyType.STREET);
      const maxHouses = Math.max(...groupProps.map(p => p.houses));
      if (property.houses < maxHouses) {
        throw new MustBuildEvenlyError(property.group!);
      }
    }

    // Breaking down a hotel (5 -> 4) requires 4 physical houses in the Bank supply
    if (property.houses === 5) {
      const totalHouses = state.board.reduce(
        (sum, p) => sum + (p.houses >= 1 && p.houses <= 4 ? p.houses : 0),
        0
      );
      if (totalHouses + 4 > state.rulesConfig.maxHouses) {
        throw new MaxHousesReachedError();
      }
    }

    const refund = state.rulesConfig.sellHousesAtHalfPrice ? Math.floor(property.houseCost / 2) : property.houseCost;
    player.money += refund;
    property.houses--;
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Sold building on ${property.name} (+${formatMoney(refund)})`);
  }

  private executeMortgageProperty(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (property.isMortgaged) throw new InvalidTradeError('Property already mortgaged');
    if (property.houses > 0) throw new CannotMortgageWithHousesError(propertyId);
    if (property.type === PropertyType.STREET && property.group) {
      const groupHasBuildings = state.board.some(
        p => p.group === property.group && p.houses > 0
      );
      if (groupHasBuildings) {
        throw new CannotMortgageWithHousesError(propertyId);
      }
    }

    const player = state.players[state.currentPlayerIndex];
    const mortgageValue = property.mortgageValue;

    property.isMortgaged = true;
    player.money += mortgageValue;
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Mortgaged ${property.name} (+${formatMoney(mortgageValue)})`);
  }

  private executeUnmortgageProperty(state: GameState, move: Move): void {
    const { propertyId } = move.data as { propertyId: UUID };
    const property = state.board.find(p => p.id === propertyId);
    if (!property) throw new PropertyNotFoundError(propertyId);
    if (property.ownerId !== move.playerId) throw new PropertyNotOwnedError(propertyId);
    if (!property.isMortgaged) throw new InvalidTradeError('Property not mortgaged');

    const player = state.players[state.currentPlayerIndex];
    const unmortgageCost = Math.ceil(property.mortgageValue * (1 + state.rulesConfig.mortgageInterestRate));

    if (player.money < unmortgageCost) throw new InsufficientFundsError(player.id, unmortgageCost, player.money);

    property.isMortgaged = false;
    player.money -= unmortgageCost;
    this.moveRelatedPropertyId = property.id;
    this.moveEvents.push(`Unmortgaged ${property.name} (-${formatMoney(unmortgageCost)})`);
  }

  private executeProposeTrade(state: GameState, move: Move): void {
    const tradeData = move.data as Omit<TradeOffer, 'id' | 'status' | 'createdAt' | 'expiresAt'>;
    const fromPlayer = state.players.find(p => p.id === tradeData.fromPlayerId);
    const toPlayer = state.players.find(p => p.id === tradeData.toPlayerId);

    if (!fromPlayer || !toPlayer) throw new PlayerNotInGameError(state.id, tradeData.fromPlayerId);
    if (fromPlayer.id === toPlayer.id) throw new InvalidTradeError('Cannot trade with yourself');
    if (fromPlayer.isBankrupt || toPlayer.isBankrupt) throw new PlayerBankruptError('One player is bankrupt');
    if (!state.rulesConfig.allowTrading) throw new InvalidTradeError('Trading is disabled');
    if (!state.rulesConfig.allowTradingWhileInJail && (fromPlayer.inJail || toPlayer.inJail)) {
      throw new InvalidTradeError('Cannot trade while in jail');
    }

    // Validate properties belong to correct players & have no buildings anywhere in their color group (§10)
    for (const propId of tradeData.offeredProperties) {
      const prop = state.board.find(p => p.id === propId);
      if (!prop || prop.ownerId !== fromPlayer.id) {
        throw new InvalidTradeError(`Property ${propId} not owned by offering player`);
      }
      if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
        throw new InvalidTradeError(`Sell all buildings in ${prop.name}'s color group before trading`);
      }
    }
    for (const propId of tradeData.requestedProperties) {
      const prop = state.board.find(p => p.id === propId);
      if (!prop || prop.ownerId !== toPlayer.id) {
        throw new InvalidTradeError(`Property ${propId} not owned by receiving player`);
      }
      if (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0))) {
        throw new InvalidTradeError(`Sell all buildings in ${prop.name}'s color group before trading`);
      }
    }

    // Validate Get Out of Jail Free cards
    if (tradeData.offeredGetOutOfJailFree > fromPlayer.getOutOfJailFreeCards) {
      throw new InvalidTradeError('Offering player does not have enough Get Out of Jail Free cards');
    }
    if (tradeData.requestedGetOutOfJailFree > toPlayer.getOutOfJailFreeCards) {
      throw new InvalidTradeError('Receiving player does not have enough Get Out of Jail Free cards');
    }

    // Validate money
    if (tradeData.offeredMoney > fromPlayer.money) {
      throw new InsufficientFundsError(fromPlayer.id, tradeData.offeredMoney, fromPlayer.money);
    }
    if (tradeData.requestedMoney > toPlayer.money) {
      throw new InsufficientFundsError(toPlayer.id, tradeData.requestedMoney, toPlayer.money);
    }

    const trade: TradeOffer = {
      ...tradeData,
      id: generateUUID(),
      status: 'pending',
      createdAt: Date.now(),
      expiresAt: Date.now() + GAME_CONSTANTS.TRADE_TIMEOUT_MS,
    };

    state.activeTrade = trade;
    state.phase = GamePhaseEnum.TRADING;
    const offeredNames = tradeData.offeredProperties
      .map((id) => state.board.find((p) => p.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    const wantedNames = tradeData.requestedProperties
      .map((id) => state.board.find((p) => p.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    this.moveEvents.push(
      `Proposed trade to ${toPlayer.name}${offeredNames ? ` [Give: ${offeredNames}]` : ''}${wantedNames ? ` [Want: ${wantedNames}]` : ''}`
    );
  }

  private executeAcceptTrade(state: GameState, move: Move): void {
    const { tradeId } = move.data as { tradeId: UUID };
    const trade = state.activeTrade;
    if (!trade || trade.id !== tradeId) throw new TradeNotFoundError(tradeId);
    if (trade.status !== 'pending') throw new TradeAlreadyResolvedError(tradeId);
    if (Date.now() > trade.expiresAt) throw new TradeExpiredError(tradeId);

    const toPlayer = state.players.find(p => p.id === trade.toPlayerId);
    if (!toPlayer || toPlayer.id !== move.playerId) {
      throw new InvalidTradeError('Not the intended recipient');
    }

    // Re-validate no buildings exist on traded property groups at accept time (§10)
    for (const propId of [...trade.offeredProperties, ...trade.requestedProperties]) {
      const prop = state.board.find(p => p.id === propId);
      if (prop && (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0)))) {
        throw new InvalidTradeError(`Cannot accept trade while buildings exist on ${prop.name}'s color group`);
      }
    }

    // Execute trade
    this.resolveTrade(state, trade, true);
  }

  private executeRejectTrade(state: GameState, move: Move): void {
    const { tradeId } = move.data as { tradeId: UUID };
    const trade = state.activeTrade;
    if (!trade || trade.id !== tradeId) throw new TradeNotFoundError(tradeId);
    if (trade.status !== 'pending') throw new TradeAlreadyResolvedError(tradeId);

    const toPlayer = state.players.find(p => p.id === trade.toPlayerId);
    if (!toPlayer || toPlayer.id !== move.playerId) {
      throw new InvalidTradeError('Not the intended recipient');
    }

    // Re-validate no buildings exist on traded property groups at accept time (§10)
    for (const propId of [...trade.offeredProperties, ...trade.requestedProperties]) {
      const prop = state.board.find(p => p.id === propId);
      if (prop && (prop.houses > 0 || (prop.group && state.board.some(gp => gp.group === prop.group && gp.houses > 0)))) {
        throw new InvalidTradeError(`Cannot accept trade while buildings exist on ${prop.name}'s color group`);
      }
    }

    this.resolveTrade(state, trade, false);
  }

  private resolveTrade(state: GameState, trade: TradeOffer, accepted: boolean): void {
    const fromPlayer = state.players.find(p => p.id === trade.fromPlayerId)!;
    const toPlayer = state.players.find(p => p.id === trade.toPlayerId)!;
    if (accepted) {

      // Transfer money
      fromPlayer.money -= trade.offeredMoney;
      toPlayer.money += trade.offeredMoney;
      toPlayer.money -= trade.requestedMoney;
      fromPlayer.money += trade.requestedMoney;

      // Transfer properties
      for (const propId of trade.offeredProperties) {
        const prop = state.board.find(p => p.id === propId)!;
        prop.ownerId = toPlayer.id;
        fromPlayer.properties = fromPlayer.properties.filter(id => id !== propId);
        toPlayer.properties.push(propId);
      }
      for (const propId of trade.requestedProperties) {
        const prop = state.board.find(p => p.id === propId)!;
        prop.ownerId = fromPlayer.id;
        toPlayer.properties = toPlayer.properties.filter(id => id !== propId);
        fromPlayer.properties.push(propId);
      }

      // Transfer Get Out of Jail Free cards
      fromPlayer.getOutOfJailFreeCards -= trade.offeredGetOutOfJailFree;
      toPlayer.getOutOfJailFreeCards += trade.offeredGetOutOfJailFree;
      toPlayer.getOutOfJailFreeCards -= trade.requestedGetOutOfJailFree;
      fromPlayer.getOutOfJailFreeCards += trade.requestedGetOutOfJailFree;
    }

    trade.status = accepted ? 'accepted' : 'rejected';
    state.activeTrade = undefined;
    state.phase = GamePhaseEnum.PLAYING;
    this.moveEvents.push(
      `${accepted ? 'Accepted' : 'Declined'} trade with ${fromPlayer?.name ?? 'player'}`
    );
  }

  private executeEndTurn(state: GameState, move: Move): void {
    const player = state.players[state.currentPlayerIndex];

    // Check if in jail and needs to resolve
    if (player.inJail && state.phase === GamePhaseEnum.JAIL_DECISION) {
      throw new MustResolveJailFirstError(player.id);
    }

    // Debt resolution enforcement (§15): cannot end turn while owing cash (< $0)
    if (player.money < 0) {
      throw new InsufficientFundsError(player.id, 0, player.money);
    }

    // Check for doubles - if rolled doubles normally (not out of Jail), player gets another roll
    if (state.diceRoll?.isDouble && !player.inJail && !state.gotOutOfJailWithDoubles) {
      state.diceRoll = undefined;
      state.lastTaxPaid = undefined;
      return;
    }

    // Move to next player
    state.currentPlayerIndex = getNextPlayerIndex(state);
    state.turn++;
    state.diceRoll = undefined;
    state.doublesCount = 0;
    state.gotOutOfJailWithDoubles = false;
    state.lastTaxPaid = undefined;
    state.phase = GamePhaseEnum.PLAYING;

    // Check game over
    const winnerId = checkGameOver(state);
    if (winnerId) {
      state.phase = GamePhaseEnum.GAME_OVER;
      state.winnerId = winnerId;
      state.endedAt = Date.now();
    }
  }

  private executeDeclareBankruptcy(state: GameState, move: Move): void {
    const player = state.players.find(p => p.id === move.playerId) ?? state.players[state.currentPlayerIndex];
    player.isBankrupt = true;

    const moveCreditorId = (move.data as { creditorId?: UUID } | undefined)?.creditorId;
    const rentCreditorId =
      state.lastRentEvent?.visitorId === player.id ? state.lastRentEvent.ownerId : undefined;
    const creditorId = moveCreditorId ?? rentCreditorId;
    const creditor = creditorId
      ? state.players.find(p => p.id === creditorId && !p.isBankrupt && p.id !== player.id)
      : undefined;

    if (creditor) {
      // Owed to another player: transfer remaining cash, deeds (keeping mortgage state), and Jail Free cards
      if (player.money > 0) {
        creditor.money += player.money;
      }
      for (const propId of player.properties) {
        const prop = state.board.find(p => p.id === propId);
        if (prop) {
          if (prop.houses > 0) {
            const refund = prop.houses * Math.floor(prop.houseCost / 2);
            creditor.money += refund;
            prop.houses = 0;
          }
          if (prop.isMortgaged) {
            const transferFee = Math.ceil(
              prop.mortgageValue * state.rulesConfig.mortgageInterestRate
            );
            creditor.money -= transferFee;
          }
          prop.ownerId = creditor.id;
          if (!creditor.properties.includes(prop.id)) {
            creditor.properties.push(prop.id);
          }
        }
      }
      if (player.getOutOfJailFreeCards > 0) {
        creditor.getOutOfJailFreeCards += player.getOutOfJailFreeCards;
      }
    } else {
      // Owed to the Bank: return buildings, clear mortgages/ownership, and return Jail Free cards
      for (const propId of player.properties) {
        const prop = state.board.find(p => p.id === propId);
        if (prop) {
          prop.ownerId = null;
          prop.houses = 0;
          prop.isMortgaged = false;
        }
      }
    }
    player.money = 0;
    player.getOutOfJailFreeCards = 0;
    player.properties = [];
    this.moveEvents.push(
      `Declared bankruptcy${creditor ? ` — assets claimed by ${creditor.name}` : ' — returned deeds to Bank'}`
    );

    // Check game over
    const winnerId = checkGameOver(state);
    if (winnerId) {
      state.phase = GamePhaseEnum.GAME_OVER;
      state.winnerId = winnerId;
      state.endedAt = Date.now();
    } else {
      // Advance immediately to next solvent player (AI or Human) so match continues seamlessly
      state.currentPlayerIndex = getNextPlayerIndex(state);
      state.turn++;
      state.diceRoll = undefined;
      state.doublesCount = 0;
      state.gotOutOfJailWithDoubles = false;
      state.lastTaxPaid = undefined;
      state.activeAuction = undefined;
      state.activeTrade = undefined;
      state.pendingJailDecisionPlayerId = undefined;
      state.phase = GamePhaseEnum.PLAYING;
    }
  }

  // ============================================
  // Helper Methods
  // ============================================

  private transferMoney(state: GameState, fromId: UUID, toId: UUID, amount: number): void {
    const fromPlayer = state.players.find(p => p.id === fromId);
    const toPlayer = state.players.find(p => p.id === toId);
    if (!fromPlayer || !toPlayer || amount <= 0) return;

    // Deduct full amount from debtor (may go negative to trigger asset liquidation/bankruptcy);
    // creditor receives available cash cleanly without ever reversing sign on negative balances.
    const available = Math.max(0, fromPlayer.money);
    const creditorReceives = Math.min(amount, available);
    fromPlayer.money -= amount;
    toPlayer.money += creditorReceives;

    if (fromPlayer.money < 0 && fromPlayer.properties.length === 0 && fromPlayer.getOutOfJailFreeCards === 0) {
      fromPlayer.isBankrupt = true;
    }
  }

  /**
   * Start a new game from lobby
   */
  static createFromLobby(
    gameId: UUID,
    lobbyId: UUID,
    players: Player[],
    rulesConfig: Partial<RulesConfig>
  ): GameEngine {
    const mergedRules = mergeRulesConfig(rulesConfig);
    const initialState = createInitialGameState(gameId, lobbyId, players, mergedRules);
    return new GameEngine(initialState);
  }

  /**
   * Replay a game from move log
   */
  static replay(initialState: GameState, moves: Move[]): GameState {
    const engine = new GameEngine(cloneGameState(initialState));
    for (const move of moves) {
      engine.applyMove(move);
    }
    return engine.getState();
  }

  /**
   * Get possible actions for current player
   */
  getPossibleActions(): PlayerAction[] {
    const state = this.state;
    const player = state.players[state.currentPlayerIndex];
    const actions: PlayerAction[] = [];

    if (state.phase === GamePhaseEnum.GAME_OVER) return actions;

    switch (state.phase) {
      case GamePhaseEnum.PLAYING:
        if (!state.diceRoll) {
          actions.push(PlayerActionEnum.ROLL_DICE);
        }
        if (player.inJail) {
          if (player.getOutOfJailFreeCards > 0) {
            actions.push(PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE);
          }
          if (player.money >= state.rulesConfig.bailAmount) {
            actions.push(PlayerActionEnum.PAY_JAIL_BAIL);
          }
        }
        // Official rules allow managing properties (build/sell/mortgage) before/after rolling & in Jail
        const ownedProps = getPlayerProperties(state.board, player.id);
        for (const prop of ownedProps) {
          if (prop.type === PropertyType.STREET && !prop.isMortgaged) {
            if (hasMonopoly(state.board, player.id, prop.group!) && prop.houses < 5) {
              actions.push(PlayerActionEnum.BUILD_HOUSE);
            }
            if (prop.houses > 0) {
              actions.push(PlayerActionEnum.SELL_HOUSE);
            }
          }
          if (!prop.isMortgaged && prop.houses === 0) {
            actions.push(PlayerActionEnum.MORTGAGE_PROPERTY);
          }
          if (prop.isMortgaged) {
            actions.push(PlayerActionEnum.UNMORTGAGE_PROPERTY);
          }
        }
        // Trading
        if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
          actions.push(PlayerActionEnum.PROPOSE_TRADE);
        }
        if (state.diceRoll) {
          actions.push(PlayerActionEnum.END_TURN);
        }
        actions.push(PlayerActionEnum.DECLARE_BANKRUPTCY);
        break;

      case GamePhaseEnum.TURN_END:
        actions.push(PlayerActionEnum.END_TURN);
        actions.push(PlayerActionEnum.BUILD_HOUSE);
        actions.push(PlayerActionEnum.SELL_HOUSE);
        actions.push(PlayerActionEnum.MORTGAGE_PROPERTY);
        actions.push(PlayerActionEnum.UNMORTGAGE_PROPERTY);
        if (state.rulesConfig.allowTrading && (!player.inJail || state.rulesConfig.allowTradingWhileInJail)) {
          actions.push(PlayerActionEnum.PROPOSE_TRADE);
        }
        actions.push(PlayerActionEnum.DECLARE_BANKRUPTCY);
        break;

      case GamePhaseEnum.AUCTION:
        if (state.activeAuction?.bidders.includes(player.id)) {
          actions.push(PlayerActionEnum.AUCTION_BID);
        }
        break;

      case GamePhaseEnum.TRADING:
        if (state.activeTrade?.toPlayerId === player.id) {
          actions.push(PlayerActionEnum.ACCEPT_TRADE);
          actions.push(PlayerActionEnum.REJECT_TRADE);
        }
        break;

      case GamePhaseEnum.JAIL_DECISION:
        if (state.pendingJailDecisionPlayerId === player.id) {
          if (player.getOutOfJailFreeCards > 0) {
            actions.push(PlayerActionEnum.USE_GET_OUT_OF_JAIL_FREE);
          }
          if (player.money >= state.rulesConfig.bailAmount) {
            actions.push(PlayerActionEnum.PAY_JAIL_BAIL);
          }
        }
        break;
    }

    return actions;
  }
}