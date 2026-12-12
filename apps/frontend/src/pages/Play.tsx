import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, User, Plus, Trash2, Play as PlayIcon, Globe2, BookOpen, Sparkles, Palette, Check, Users, Copy, Link2, Lock, Unlock, Camera } from 'lucide-react';
import { Input } from '@monopoly/ui-components';
import { AIDifficulty, DEFAULT_RULES_CONFIG, WORLD_EDITIONS, type BoardEdition } from '@monopoly/shared';
import { GreedStreetBackdrop } from '../components/GreedStreetBackdrop';
import { RulebookModal } from '../components/RulebookModal';
import { useAuth } from '../hooks/useAuth';
import { pickFunnyPlayerName, pickRandomAIName, pickRandomAINames } from '../services/localAI';
import { compressAvatarFile, getStoredAvatar, saveStoredAvatar } from '../services/avatar';
import {
  TAB_CLIENT_ID,
  generateRoomCode,
  getRoomShareUrl,
  loadRoomRoster,
  saveRoomRoster,
  saveRoomMeta,
  loadRoomMeta,
  listRooms,
  verifyRoomPassword,
  openRoomChannel,
  closeRoomChannel,
  markRoomHost,
  isLocalRoomHost,
  subscribePublicRooms,
  unpublishPublicRoom,
  broadcastRoomMessage,
  deleteRoom,
  joinOnlineQueue,
  saveActiveRoomMatch,
  loadActiveRoomMatch,
  listActiveRoomMatches,
  listMyRooms,
  type ActiveRoomMatch,
  type FriendLobbyMember,
  type OnlineQueueMember,
  type RoomMeta,
} from '../services/friendLobby';
import { saveGameOffline } from '../services/storage';
import {
  DEFAULT_PLAYER_COLORS,
  PLAYER_COLOR_CATALOG,
  pickAvailablePlayerColor,
  useGameStore,
  type LocalPlayerConfig,
} from '../store/gameStore';

export function Play() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const startLocalGame = useGameStore((s) => s.startLocalGame);
  const setActiveRoomCode = useGameStore((s) => s.setActiveRoomCode);

  const initialRoom = searchParams.get('room')?.trim().toUpperCase() || '';
  const [roomCode, setRoomCode] = useState<string>(initialRoom);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoom);
  const [isHost, setIsHost] = useState<boolean>(() =>
    initialRoom ? isLocalRoomHost(initialRoom) : false
  );
  const [peerStatus, setPeerStatus] = useState<'connecting' | 'ready' | 'error'>('connecting');
  const [myReady, setMyReady] = useState<boolean>(false);
  const [autoStartSeconds, setAutoStartSeconds] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [showCreateRoom, setShowCreateRoom] = useState<boolean>(false);
  const [roomVisibility, setRoomVisibility] = useState<'public' | 'private'>('public');
  const [newRoomName, setNewRoomName] = useState<string>('');
  const [newRoomPassword, setNewRoomPassword] = useState<string>('');
  const [joinPasswordInput, setJoinPasswordInput] = useState<string>('');
  const [passwordModalRoomCode, setPasswordModalRoomCode] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomMeta[]>(() =>
    listRooms().filter((r) => r.visibility === 'public')
  );
  const [myRooms, setMyRooms] = useState<RoomMeta[]>(() => listMyRooms());
  const [activeMatches, setActiveMatches] = useState<ActiveRoomMatch[]>(() => listActiveRoomMatches());
  const [inOnlineQueue, setInOnlineQueue] = useState<boolean>(false);
  const [queueMembers, setQueueMembers] = useState<OnlineQueueMember[]>([]);
  const [queueReady, setQueueReady] = useState<boolean>(false);
  const [queueStatus, setQueueStatus] = useState<'connecting' | 'ready' | 'error'>('connecting');
  const [queueCountdown, setQueueCountdown] = useState<number | null>(null);
  const queueSessionRef = useRef<ReturnType<typeof joinOnlineQueue> | null>(null);
  const [onlineNameInput, setOnlineNameInput] = useState<string>(
    () =>
      user?.username ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name') : '') ||
      ''
  );
  const [friendNameInput, setFriendNameInput] = useState<string>(
    () =>
      user?.username ||
      (typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name') : '') ||
      ''
  );
  const [joinedRoom, setJoinedRoom] = useState<boolean>(() =>
    Boolean(
      initialRoom &&
        (isLocalRoomHost(initialRoom) ||
          loadRoomRoster(initialRoom).some((m) => m.id === TAB_CLIENT_ID))
    )
  );
  const [roomMembers, setRoomMembers] = useState<FriendLobbyMember[]>(() =>
    initialRoom ? loadRoomRoster(initialRoom) : []
  );
  const [remoteRoomMeta, setRemoteRoomMeta] = useState<RoomMeta | null>(null);
  const [activeRoomMatchId, setActiveRoomMatchId] = useState<string | null>(() =>
    initialRoom ? loadActiveRoomMatch(initialRoom)?.gameId ?? null : null
  );
  const activeRoomMeta = roomCode ? (remoteRoomMeta ?? loadRoomMeta(roomCode)) : null;

  const [boardEdition, setBoardEdition] = useState<BoardEdition>(
    () => (typeof localStorage !== 'undefined' && (localStorage.getItem('greedstreet_edition') as BoardEdition)) || 'classic'
  );
  const [openColorPickerIdx, setOpenColorPickerIdx] = useState<number | null>(null);
  const selfLocalDraftRef = useRef<{ name?: string; color?: string; avatarUrl?: string; dirtyAt: number }>({
    dirtyAt: 0,
  });
  const memberSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (memberSyncTimerRef.current) clearTimeout(memberSyncTimerRef.current);
    };
  }, []);
  const [players, setPlayers] = useState<LocalPlayerConfig[]>(() => {
    const storedName =
      typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name')?.trim() : '';
    const humanName = user?.username || storedName || pickFunnyPlayerName();
    const [ai1, ai2, ai3] = pickRandomAINames(3, [humanName]);
    return [
      { name: humanName, isAI: false, color: '#10B981', avatarUrl: getStoredAvatar() || undefined },
      {
        name: ai1,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: '#F59E0B',
      },
      {
        name: ai2,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: '#2563EB',
      },
      {
        name: ai3,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: '#EF4444',
      },
    ];
  });

  const [startingMoney, setStartingMoney] = useState(DEFAULT_RULES_CONFIG.startingMoney);
  const [freeParkingJackpot, setFreeParkingJackpot] = useState(false);
  const [freeParkingJackpotAmount, setFreeParkingJackpotAmount] = useState(500);
  const [auctionOnDecline, setAuctionOnDecline] = useState(
    DEFAULT_RULES_CONFIG.auctionOnDecline
  );
  const [freeParkingCollectsTaxes, setFreeParkingCollectsTaxes] = useState(false);
  const [incomeTaxMode, setIncomeTaxMode] = useState<'flat' | 'classic10Percent'>('flat');
  const [showRulebook, setShowRulebook] = useState(false);

  const addPlayer = () => {
    if (players.length >= 6) return;
    setPlayers([
      ...players,
      {
        name: pickRandomAIName(players.map((p) => p.name)),
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: pickAvailablePlayerColor(players.map((p) => p.color)),
      },
    ]);
  };

  const removePlayer = (index: number) => {
    if (players.length <= 2) return;
    setPlayers(players.filter((_, i) => i !== index));
  };

  const updatePlayer = (index: number, patch: Partial<LocalPlayerConfig>) => {
    const target = players[index];
    if (!target) return;

    // Prevent duplicate colors: block if another human owns it; auto-reassign if an AI owns it
    let nextPlayers = players.map((p, i) => (i === index ? { ...p, ...patch } : p));
    if (patch.color) {
      const targetHex = patch.color.toLowerCase();
      const humanConflict = players.some(
        (p, i) => i !== index && !p.isAI && p.color?.toLowerCase() === targetHex
      );
      if (humanConflict) return;

      const aiConflictIdx = players.findIndex(
        (p, i) => i !== index && p.isAI && p.color?.toLowerCase() === targetHex
      );
      if (aiConflictIdx !== -1) {
        const usedColors = nextPlayers
          .filter((_, i) => i !== aiConflictIdx)
          .map((p) => p.color);
        const replacementColor = pickAvailablePlayerColor(usedColors);
        nextPlayers = nextPlayers.map((p, i) =>
          i === aiConflictIdx ? { ...p, color: replacementColor } : p
        );
      }
    }

    setPlayers(nextPlayers);

    const isSelfSlot = Boolean(
      target.clientId === TAB_CLIENT_ID || (!target.isAI && index === 0)
    );
    if (isSelfSlot && patch.name !== undefined) {
      try {
        localStorage.setItem('greedstreet_player_name', patch.name);
      } catch {
        // ignore
      }
    }

    const isSelfInRoom = Boolean(
      roomCode &&
        (target.clientId === TAB_CLIENT_ID || (!target.isAI && index === 0 && isHost))
    );
    if (isSelfInRoom) {
      const memberPatch: Partial<Pick<FriendLobbyMember, 'name' | 'color' | 'avatarUrl'>> = {};
      if (patch.name !== undefined) {
        memberPatch.name = patch.name;
        selfLocalDraftRef.current.name = patch.name;
        selfLocalDraftRef.current.dirtyAt = Date.now();
      }
      if (patch.color !== undefined) {
        memberPatch.color = patch.color;
        selfLocalDraftRef.current.color = patch.color;
        selfLocalDraftRef.current.dirtyAt = Date.now();
      }
      if (patch.avatarUrl !== undefined) {
        memberPatch.avatarUrl = patch.avatarUrl;
        selfLocalDraftRef.current.avatarUrl = patch.avatarUrl;
        selfLocalDraftRef.current.dirtyAt = Date.now();
      }
      if (Object.keys(memberPatch).length > 0) {
        setRoomMembers((prev) =>
          prev.map((m) => (m.id === TAB_CLIENT_ID ? { ...m, ...memberPatch } : m))
        );
        if (memberSyncTimerRef.current) clearTimeout(memberSyncTimerRef.current);
        const syncDelay = patch.name !== undefined ? 320 : 0;
        memberSyncTimerRef.current = setTimeout(() => {
          const latestSelf = selfLocalDraftRef.current;
          const payloadPatch: Partial<Pick<FriendLobbyMember, 'name' | 'color' | 'avatarUrl'>> = {
            ...memberPatch,
            ...(latestSelf.name !== undefined ? { name: latestSelf.name } : {}),
            ...(latestSelf.color !== undefined ? { color: latestSelf.color } : {}),
            ...(latestSelf.avatarUrl !== undefined ? { avatarUrl: latestSelf.avatarUrl } : {}),
          };
          if (isHost) {
            setRoomMembers((curr) => {
              const next = curr.map((m) =>
                m.id === TAB_CLIENT_ID ? { ...m, ...payloadPatch } : m
              );
              saveRoomRoster(roomCode, next);
              broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
              return next;
            });
          } else {
            broadcastRoomMessage(roomCode, {
              type: 'MEMBER_UPDATE',
              memberId: TAB_CLIENT_ID,
              patch: payloadPatch,
            });
          }
        }, syncDelay);
      }
    }
    if (inOnlineQueue && !target.isAI && index === 0 && queueSessionRef.current) {
      const qPatch: Partial<Pick<OnlineQueueMember, 'name' | 'color' | 'avatarUrl'>> = {};
      if (patch.name !== undefined) qPatch.name = patch.name;
      if (patch.color !== undefined) qPatch.color = patch.color;
      if (patch.avatarUrl !== undefined) qPatch.avatarUrl = patch.avatarUrl;
      if (Object.keys(qPatch).length > 0) {
        queueSessionRef.current.updateMember(qPatch);
      }
    }
  };

  // Subscribe to global live Open Public Rooms directory
  useEffect(() => {
    const unsub = subscribePublicRooms((rooms) => {
      setPublicRooms(rooms);
    });
    return unsub;
  }, []);

  // Subscribe to live friend room updates when a room code is active
  useEffect(() => {
    if (!roomCode) return;
    setRoomMembers(loadRoomRoster(roomCode));

    const unsubscribe = openRoomChannel(
      roomCode,
      async (msg) => {
        if (msg.type === 'ROOM_META') {
          saveRoomMeta(msg.meta);
          setRemoteRoomMeta(msg.meta);
          if (msg.meta.hostClientId === TAB_CLIENT_ID) {
            markRoomHost(roomCode, true);
            setIsHost(true);
            setJoinedRoom(true);
          }
          setPublicRooms(listRooms().filter((r) => r.visibility === 'public'));
        } else if (msg.type === 'LOBBY_ROSTER') {
          // Preserve local user's recently edited name/color/avatar so MQTT echoes never overwrite typing backwards
          const draft = selfLocalDraftRef.current;
          const recentlyEdited = Date.now() - draft.dirtyAt < 2500;
          const mergedMembers = msg.members.map((m) => {
            if (m.id === TAB_CLIENT_ID && recentlyEdited) {
              return {
                ...m,
                ...(draft.name !== undefined ? { name: draft.name } : {}),
                ...(draft.color !== undefined ? { color: draft.color } : {}),
                ...(draft.avatarUrl !== undefined ? { avatarUrl: draft.avatarUrl } : {}),
              };
            }
            return m;
          });
          setRoomMembers(mergedMembers);
          saveRoomRoster(roomCode, mergedMembers);
          const me = mergedMembers.find((m) => m.id === TAB_CLIENT_ID);
          if (me) {
            setJoinedRoom(true);
            setMyReady(Boolean(me.isReady));
          }
        } else if (msg.type === 'JOIN_REQUEST' && isHost) {
          const meta = loadRoomMeta(roomCode);
          if (
            meta?.visibility === 'private' &&
            (meta.password ?? '').trim() !== (msg.password ?? '').trim()
          ) {
            broadcastRoomMessage(roomCode, {
              type: 'JOIN_REJECTED',
              targetId: msg.member.id,
              reason: 'Incorrect room password. Please check with the host.',
            });
            return;
          }
          setRoomMembers((prev) => {
            const existingMember = prev.find((m) => m.id === msg.member.id);
            const otherColors = prev
              .filter((m) => m.id !== msg.member.id)
              .map((m) => m.color);
            const colorTaken = otherColors.some(
              (c) => c.toLowerCase() === msg.member.color.toLowerCase()
            );
            const resolvedColor = existingMember?.color
              ? (otherColors.some((c) => c.toLowerCase() === existingMember.color.toLowerCase())
                  ? pickAvailablePlayerColor(otherColors)
                  : existingMember.color)
              : colorTaken
                ? pickAvailablePlayerColor(otherColors)
                : msg.member.color;
            const sanitizedMember: FriendLobbyMember = {
              ...msg.member,
              color: resolvedColor,
              isHost: false,
              isReady: Boolean(msg.member.isReady),
            };
            const next = existingMember
              ? prev.map((m) =>
                  m.id === sanitizedMember.id
                    ? { ...m, name: sanitizedMember.name, color: resolvedColor }
                    : m
                )
              : [...prev, sanitizedMember];
            saveRoomRoster(roomCode, next);
            broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
            return next;
          });
          if (meta) {
            const safeMeta: RoomMeta = {
              ...meta,
              password: meta.visibility === 'private' ? '***' : undefined,
            };
            broadcastRoomMessage(roomCode, { type: 'ROOM_META', meta: safeMeta });
          }
        } else if (msg.type === 'READY_TOGGLE' && isHost) {
          setRoomMembers((prev) => {
            const next = prev.map((m) =>
              m.id === msg.memberId ? { ...m, isReady: msg.isReady } : m
            );
            saveRoomRoster(roomCode, next);
            broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
            return next;
          });
        } else if (msg.type === 'MEMBER_UPDATE' && isHost) {
          setRoomMembers((prev) => {
            const otherColors = prev
              .filter((m) => m.id !== msg.memberId)
              .map((m) => m.color.toLowerCase());
            const safePatch = { ...msg.patch };
            if (safePatch.color && otherColors.includes(safePatch.color.toLowerCase())) {
              delete safePatch.color;
            }
            const next = prev.map((m) =>
              m.id === msg.memberId ? { ...m, ...safePatch } : m
            );
            saveRoomRoster(roomCode, next);
            broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
            return next;
          });
        } else if (msg.type === 'SYNC_REQUEST' && isHost) {
          const meta = loadRoomMeta(roomCode);
          if (meta) {
            const safeMeta: RoomMeta = {
              ...meta,
              password: meta.visibility === 'private' ? '***' : undefined,
            };
            broadcastRoomMessage(roomCode, { type: 'ROOM_META', meta: safeMeta });
          }
          const latestRoster = loadRoomRoster(roomCode);
          if (latestRoster.length > 0) {
            broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: latestRoster });
          }
        } else if (msg.type === 'JOIN_REJECTED' && msg.targetId === TAB_CLIENT_ID) {
          setJoinedRoom(false);
          setRoomError(msg.reason);
          if (/password/i.test(msg.reason)) {
            setPasswordModalRoomCode(roomCode);
          }
        } else if (msg.type === 'ROOM_CLOSED') {
          closeRoomChannel(roomCode);
          markRoomHost(roomCode, false);
          setRoomCode('');
          setRemoteRoomMeta(null);
          setJoinCodeInput('');
          setIsHost(false);
          setJoinedRoom(false);
          setRoomMembers([]);
          setActiveRoomCode(null);
          setSearchParams({});
          setPublicRooms(listRooms().filter((r) => r.visibility === 'public'));
          setRoomError('This room was deleted by the host.');
        } else if (msg.type === 'START_GAME') {
          await saveGameOffline(msg.gameState.id, msg.gameState);
          saveActiveRoomMatch(roomCode, msg.gameId);
          setActiveRoomMatchId(msg.gameId);
          setActiveRoomCode(roomCode);
          navigate(`/game/${msg.gameId}?room=${encodeURIComponent(roomCode)}`);
        } else if (msg.type === 'STATE_SYNC' && msg.gameState?.id) {
          await saveGameOffline(msg.gameState.id, msg.gameState);
          saveActiveRoomMatch(roomCode, msg.gameState.id);
          setActiveRoomMatchId(msg.gameState.id);
        }
      },
      { isHost, onPeerStatus: setPeerStatus }
    );

    return unsubscribe;
  }, [roomCode, isHost, navigate, setActiveRoomCode]);

  // Request latest room snapshot & re-sync existing TAB_CLIENT_ID when guest connects or refreshes
  useEffect(() => {
    if (!roomCode || isHost || peerStatus !== 'ready') return;
    broadcastRoomMessage(roomCode, { type: 'SYNC_REQUEST', senderId: TAB_CLIENT_ID });
    if (!joinedRoom) return;
    const cachedMe = loadRoomRoster(roomCode).find((m) => m.id === TAB_CLIENT_ID);
    if (!cachedMe) return;
    broadcastRoomMessage(roomCode, {
      type: 'JOIN_REQUEST',
      member: { ...cachedMe, isHost: false },
      password: joinPasswordInput.trim() || undefined,
    });
  }, [roomCode, isHost, joinedRoom, peerStatus, joinPasswordInput]);

  // Sync joined room members into the Players list: Admin is Player 1, joined friends replace AI bot slots
  useEffect(() => {
    if (!roomCode || roomMembers.length === 0) return;
    const adminMember = roomMembers.find((m) => m.isHost);
    if (!adminMember) return;
    const guestMembers = roomMembers.filter((m) => m.id !== adminMember.id);

    setPlayers((prev) => {
      const existingAIs = prev.filter(
        (p) => p.isAI && !roomMembers.some((m) => m.id === p.clientId)
      );
      const draft = selfLocalDraftRef.current;
      const keepSelfDraft = Date.now() - draft.dirtyAt < 2500;
      const adminName =
        adminMember.id === TAB_CLIENT_ID && keepSelfDraft && draft.name !== undefined
          ? draft.name
          : adminMember.name;
      const adminColor =
        adminMember.id === TAB_CLIENT_ID && keepSelfDraft && draft.color !== undefined
          ? draft.color
          : adminMember.color;
      const adminSlot: LocalPlayerConfig = {
        name: adminName,
        isAI: false,
        color: adminColor,
        clientId: adminMember.id,
        avatarUrl: adminMember.avatarUrl,
      };
      const friendSlots: LocalPlayerConfig[] = guestMembers.map((m) => {
        const useDraft = m.id === TAB_CLIENT_ID && keepSelfDraft;
        return {
          name: useDraft && draft.name !== undefined ? draft.name : m.name,
          isAI: false,
          color: useDraft && draft.color !== undefined ? draft.color : m.color,
          clientId: m.id,
          avatarUrl: useDraft && draft.avatarUrl !== undefined ? draft.avatarUrl : m.avatarUrl,
        };
      });
      const usedByHumans: string[] = [adminSlot.color!, ...friendSlots.map((f) => f.color!)];
      const humanCount = 1 + friendSlots.length;
      const aiSlotsNeeded = Math.max(0, Math.min(existingAIs.length, 6 - humanCount));
      const cleanAIs: LocalPlayerConfig[] = [];
      for (const ai of existingAIs.slice(0, aiSlotsNeeded)) {
        const aiHex =
          ai.color && !usedByHumans.some((c) => c.toLowerCase() === ai.color!.toLowerCase())
            ? ai.color
            : pickAvailablePlayerColor(usedByHumans);
        usedByHumans.push(aiHex);
        cleanAIs.push({ ...ai, color: aiHex });
      }
      const merged = [adminSlot, ...friendSlots, ...cleanAIs];
      if (merged.length < 2) {
        merged.push({
          name: pickRandomAIName(merged.map((p) => p.name)),
          isAI: true,
          aiDifficulty: AIDifficulty.MEDIUM,
          color: pickAvailablePlayerColor(usedByHumans),
        });
      }
      return merged.slice(0, 6);
    });
  }, [roomCode, roomMembers]);

  const handleCreateFriendRoom = () => {
    setRoomError(null);
    if (roomVisibility === 'private' && (!newRoomName.trim() || !newRoomPassword.trim())) {
      setRoomError('Private rooms require both a Room Name and a Password.');
      return;
    }
    const code = generateRoomCode();
    const hostName = players[0]?.name?.trim() || user?.username || pickFunnyPlayerName();
    const meta: RoomMeta = {
      code,
      name: newRoomName.trim() || `${hostName}'s Table`,
      visibility: roomVisibility,
      password: roomVisibility === 'private' ? newRoomPassword.trim() : undefined,
      hostName,
      hostClientId: TAB_CLIENT_ID,
      playerCount: 1,
      createdAt: Date.now(),
    };
    saveRoomMeta(meta);
    setRemoteRoomMeta(meta);
    setPublicRooms(listRooms().filter((r) => r.visibility === 'public'));
    setMyRooms(listMyRooms());

    const hostMember: FriendLobbyMember = {
      id: TAB_CLIENT_ID,
      name: hostName,
      color: players[0]?.color || '#10B981',
      avatarUrl: players[0]?.avatarUrl || getStoredAvatar() || undefined,
      isHost: true,
      isReady: true,
      joinedAt: Date.now(),
    };
    const nextRoster = [hostMember];
    markRoomHost(code, true);
    setRoomCode(code);
    setJoinCodeInput(code);
    setIsHost(true);
    setMyReady(true);
    setJoinedRoom(true);
    setShowCreateRoom(false);
    setRoomMembers(nextRoster);
    saveRoomRoster(code, nextRoster);
    setSearchParams({ room: code });
    const safeMeta: RoomMeta = {
      ...meta,
      password: meta.visibility === 'private' ? '***' : undefined,
    };
    broadcastRoomMessage(code, { type: 'ROOM_META', meta: safeMeta });
    broadcastRoomMessage(code, { type: 'LOBBY_ROSTER', members: nextRoster });
  };

  const handleJoinFriendRoom = (targetCode?: string) => {
    setRoomError(null);
    const cleanCode = (targetCode ?? joinCodeInput).trim().toUpperCase();
    if (!cleanCode) return;

    if (isLocalRoomHost(cleanCode)) {
      const existingRoster = loadRoomRoster(cleanCode);
      setRoomCode(cleanCode);
      setJoinCodeInput(cleanCode);
      setIsHost(true);
      setMyReady(true);
      setJoinedRoom(true);
      setRoomMembers(existingRoster);
      setActiveRoomMatchId(loadActiveRoomMatch(cleanCode)?.gameId ?? null);
      setSearchParams({ room: cleanCode });
      return;
    }

    const meta = loadRoomMeta(cleanCode);
    if (meta?.visibility === 'private') {
      if (!joinPasswordInput.trim()) {
        setRoomCode(cleanCode);
        setJoinCodeInput(cleanCode);
        setIsHost(false);
        setJoinedRoom(false);
        setSearchParams({ room: cleanCode });
        setPasswordModalRoomCode(cleanCode);
        setRoomError('Please enter the room password to join.');
        return;
      }
      if (meta.password && meta.password !== '***') {
        if (!verifyRoomPassword(cleanCode, joinPasswordInput.trim())) {
          setPasswordModalRoomCode(cleanCode);
          setRoomError('Incorrect room password. Please check with the host.');
          return;
        }
      }
    }
    setPasswordModalRoomCode(null);

    const myName =
      friendNameInput.trim() ||
      user?.username ||
      pickFunnyPlayerName(roomMembers.map((m) => m.name));
    try {
      localStorage.setItem('greedstreet_player_name', myName);
    } catch {
      // ignore
    }
    const existing = roomMembers.length > 0 ? roomMembers : loadRoomRoster(cleanCode);
    const takenColors = existing.filter((m) => m.id !== TAB_CLIENT_ID).map((m) => m.color);
    const chosenColor = pickAvailablePlayerColor(takenColors);
    const myMember: FriendLobbyMember = {
      id: TAB_CLIENT_ID,
      name: myName,
      color: chosenColor,
      avatarUrl: getStoredAvatar() || undefined,
      isHost: false,
      isReady: false,
      joinedAt: Date.now(),
    };
    const nextRoster = existing.some((m) => m.id === myMember.id)
      ? existing.map((m) => (m.id === myMember.id ? { ...m, name: myMember.name, color: chosenColor } : m))
      : [...existing, myMember];
    markRoomHost(cleanCode, false);
    setRoomCode(cleanCode);
    setJoinCodeInput(cleanCode);
    setIsHost(false);
    setMyReady(false);
    setJoinedRoom(true);
    setRoomMembers(nextRoster);
    saveRoomRoster(cleanCode, nextRoster);
    setSearchParams({ room: cleanCode });
    broadcastRoomMessage(cleanCode, {
      type: 'JOIN_REQUEST',
      member: myMember,
      password: joinPasswordInput.trim() || undefined,
    });
  };

  const handleCopyShareLink = async () => {
    if (!roomCode) return;
    const url = getRoomShareUrl(roomCode);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleDeleteFriendRoom = () => {
    if (!roomCode) return;
    deleteRoom(roomCode);
    setRoomCode('');
    setJoinCodeInput('');
    setNewRoomName('');
    setNewRoomPassword('');
    setIsHost(false);
    setJoinedRoom(false);
    setRoomMembers([]);
    setActiveRoomCode(null);
    setSearchParams({});
    setPublicRooms(listRooms().filter((r) => r.visibility === 'public'));
    setMyRooms(listMyRooms());
    setActiveMatches(listActiveRoomMatches());
    setRoomError(null);
  };

  const handleLeaveFriendRoom = () => {
    if (roomCode) {
      closeRoomChannel(roomCode);
    }
    setRoomCode('');
    setRemoteRoomMeta(null);
    setJoinCodeInput('');
    setIsHost(false);
    setMyReady(false);
    setJoinedRoom(false);
    setRoomMembers([]);
    setActiveRoomCode(null);
    setSearchParams({});
    setMyRooms(listMyRooms());
    setActiveMatches(listActiveRoomMatches());
    setRoomError(null);
  };

  const handleLeaveOnlineQueue = () => {
    queueSessionRef.current?.leave();
    queueSessionRef.current = null;
    setInOnlineQueue(false);
    setQueueMembers([]);
    setQueueReady(false);
    setQueueCountdown(null);
  };

  useEffect(() => {
    return () => {
      queueSessionRef.current?.leave();
      queueSessionRef.current = null;
    };
  }, []);

  const handleQuickOnlineMatch = () => {
    setRoomError(null);
    if (inOnlineQueue) {
      handleLeaveOnlineQueue();
      return;
    }
    const chosenName =
      onlineNameInput.trim() ||
      user?.username?.trim() ||
      pickFunnyPlayerName(queueMembers.map((m) => m.name));
    setOnlineNameInput(chosenName);
    try {
      localStorage.setItem('greedstreet_player_name', chosenName);
    } catch {
      // ignore
    }
    const myColor = pickAvailablePlayerColor(queueMembers.map((m) => m.color));
    const myAvatar = players[0]?.avatarUrl || getStoredAvatar() || undefined;
    setInOnlineQueue(true);
    setQueueReady(false);
    setQueueCountdown(null);
    queueSessionRef.current = joinOnlineQueue(
      {
        id: TAB_CLIENT_ID,
        name: chosenName,
        color: myColor,
        avatarUrl: myAvatar,
        isReady: false,
        joinedAt: Date.now(),
      },
      {
        onQueueChange: (members) => setQueueMembers(members),
        onStatus: (status) => setQueueStatus(status),
        onMatchStart: async (payload) => {
          queueSessionRef.current?.leave();
          queueSessionRef.current = null;
          setInOnlineQueue(false);
          setQueueMembers([]);
          setQueueCountdown(null);
          await saveGameOffline(payload.gameState.id, payload.gameState);
          setActiveRoomCode(payload.roomCode);
          navigate(`/game/${payload.gameId}?room=${encodeURIComponent(payload.roomCode)}`);
        },
      }
    );
  };

  const handleToggleQueueReady = () => {
    if (!queueSessionRef.current) return;
    const next = !queueReady;
    setQueueReady(next);
    queueSessionRef.current.updateMember({
      isReady: next,
      readyAt: next ? Date.now() : undefined,
    });
  };

  const queueMembersRef = useRef<OnlineQueueMember[]>(queueMembers);
  queueMembersRef.current = queueMembers;
  const queueAllReady =
    inOnlineQueue &&
    queueMembers.length >= 2 &&
    queueMembers.every((m) => Boolean(m.isReady));
  const latestQueueReadyAt = queueAllReady
    ? Math.max(...queueMembers.map((m) => m.readyAt || 0))
    : 0;

  // Auto-start admin-less Online Queue with synchronized 60-second (1-minute) countdown when 2+ players are Ready
  useEffect(() => {
    if (!queueAllReady) {
      setQueueCountdown(null);
      return;
    }
    const syncStartAt = (latestQueueReadyAt || Date.now()) + 60_000;
    let launched = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((syncStartAt - Date.now()) / 1000));
      setQueueCountdown(remaining);
      if (remaining === 0 && !launched) {
        launched = true;
        if (interval) {
          clearInterval(interval);
          interval = null;
        }
        const membersSnapshot = queueMembersRef.current;
        // Deterministic coordinator (no admin UI) creates the match once for everyone
        const coordinator = [...membersSnapshot].sort((a, b) => a.id.localeCompare(b.id))[0];
        if (coordinator?.id === TAB_CLIENT_ID) {
          const matchCode = `QM-${generateRoomCode().slice(3)}`;
          const matchPlayers: LocalPlayerConfig[] = membersSnapshot.slice(0, 6).map((m) => ({
            name: m.name,
            isAI: false,
            color: m.color,
            clientId: m.id,
            avatarUrl: m.avatarUrl,
          }));
          void startLocalGame(matchPlayers, {
            startingMoney,
            freeParkingJackpot,
            freeParkingJackpotAmount,
            auctionOnDecline,
            freeParkingCollectsTaxes,
            incomeTaxMode,
            boardEdition,
          }).then((gameId) => {
            const createdState = useGameStore.getState().gameState;
            const payload = createdState
              ? {
                  gameId,
                  roomCode: matchCode,
                  gameState: createdState,
                  playerIds: membersSnapshot.slice(0, 6).map((m) => m.id),
                }
              : null;
            if (payload && queueSessionRef.current) {
              queueSessionRef.current.broadcastStart(payload);
              setTimeout(() => {
                queueSessionRef.current?.broadcastStart(payload);
              }, 200);
            }
            // Wait 700ms so MQTT PUBLISH flushes to all other queued players before closing socket
            setTimeout(() => {
              queueSessionRef.current?.leave();
              queueSessionRef.current = null;
              setInOnlineQueue(false);
              setQueueMembers([]);
              setActiveRoomCode(matchCode);
              navigate(`/game/${gameId}?room=${encodeURIComponent(matchCode)}`);
            }, 700);
          });
        }
      }
    };

    interval = setInterval(tick, 500);
    tick();
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [
    queueAllReady,
    latestQueueReadyAt,
    startLocalGame,
    startingMoney,
    freeParkingJackpot,
    freeParkingJackpotAmount,
    auctionOnDecline,
    freeParkingCollectsTaxes,
    incomeTaxMode,
    boardEdition,
    setActiveRoomCode,
    navigate,
  ]);

  const handleToggleReady = () => {
    if (!roomCode) return;
    const nextReady = !myReady;
    setMyReady(nextReady);
    if (isHost) {
      setRoomMembers((prev) => {
        const next = prev.map((m) =>
          m.id === TAB_CLIENT_ID ? { ...m, isReady: nextReady } : m
        );
        saveRoomRoster(roomCode, next);
        broadcastRoomMessage(roomCode, { type: 'LOBBY_ROSTER', members: next });
        return next;
      });
      return;
    }
    setRoomMembers((prev) =>
      prev.map((m) => (m.id === TAB_CLIENT_ID ? { ...m, isReady: nextReady } : m))
    );
    broadcastRoomMessage(roomCode, {
      type: 'READY_TOGGLE',
      memberId: TAB_CLIENT_ID,
      isReady: nextReady,
    });
  };

  const handleStart = async () => {
    let finalPlayers = players;
    if (roomCode && roomMembers.length > 0) {
      unpublishPublicRoom(roomCode);
      const friendHumans: LocalPlayerConfig[] = roomMembers.map((m) => ({
        name: m.name,
        isAI: false,
        color: m.color,
        clientId: m.id,
        avatarUrl: m.avatarUrl,
      }));
      const aiFillers = players.filter((p) => p.isAI);
      finalPlayers = [...friendHumans, ...aiFillers].slice(0, 6);
      if (finalPlayers.length < 2) {
        finalPlayers.push({
          name: pickRandomAIName(finalPlayers.map((p) => p.name)),
          isAI: true,
          aiDifficulty: AIDifficulty.MEDIUM,
          color: '#F59E0B',
        });
      }
      setActiveRoomCode(roomCode);
    } else {
      setActiveRoomCode(null);
    }

    const gameId = await startLocalGame(finalPlayers, {
      startingMoney,
      freeParkingJackpot,
      freeParkingJackpotAmount,
      auctionOnDecline,
      freeParkingCollectsTaxes,
      incomeTaxMode,
      boardEdition,
    });

    if (roomCode) {
      saveActiveRoomMatch(roomCode, gameId);
      const createdState = useGameStore.getState().gameState;
      if (createdState) {
        broadcastRoomMessage(roomCode, {
          type: 'START_GAME',
          gameId,
          gameState: createdState,
        });
      }
      navigate(`/game/${gameId}?room=${encodeURIComponent(roomCode)}`);
      return;
    }

    navigate(`/game/${gameId}`);
  };

  // Auto-start 3s countdown when ALL human players in a multiplayer room (2+) are Ready
  useEffect(() => {
    if (!roomCode || roomMembers.length < 2) {
      setAutoStartSeconds(null);
      return;
    }
    const allReady = roomMembers.every((m) => Boolean(m.isReady));
    if (!allReady) {
      setAutoStartSeconds(null);
      return;
    }
    setAutoStartSeconds(3);
    const interval = setInterval(() => {
      setAutoStartSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          if (isHost) {
            void handleStart();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [roomCode, roomMembers, isHost]);

  return (
    <div className="relative min-h-[calc(100vh-64px)] py-6 px-4 overflow-hidden">
      <GreedStreetBackdrop />
      <RulebookModal open={showRulebook} onClose={() => setShowRulebook(false)} />

      <div className="relative z-10 max-w-5xl mx-auto space-y-5">
        <motion.div
          className="flex flex-wrap items-center justify-between gap-3"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div>
            <h1 className="font-['Lilita_One',sans-serif] text-3xl sm:text-4xl tracking-wide text-amber-300 drop-shadow-[0_3px_0_#0f172a]">
              GREEDSTREET MATCH SETUP
            </h1>
            <p className="font-['Fredoka',sans-serif] text-xs sm:text-sm text-slate-200">
              Choose how you want to play: <strong>Solo vs AI</strong> below, <strong>Online Quick Match</strong> worldwide, or <strong>Public / Private Friend Rooms</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowRulebook(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border-2 border-white/30 border-b-4 text-white font-['Fredoka',sans-serif] text-sm font-bold shadow-lg active:translate-y-0.5 transition-all"
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              Rule Book / How to Play
            </button>
            {!roomCode || isHost ? (
              <button
                type="button"
                disabled={inOnlineQueue}
                onClick={handleStart}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Lilita_One',sans-serif] text-base tracking-wide border-2 border-slate-950 border-b-4 shadow-xl transition-all ${
                  inOnlineQueue
                    ? 'opacity-45 cursor-not-allowed grayscale'
                    : 'hover:brightness-105 active:translate-y-0.5'
                }`}
                title={
                  inOnlineQueue
                    ? 'Online Queue auto-starts when all queued players are ready'
                    : 'Start Match'
                }
              >
                <PlayIcon className="w-4 h-4 fill-current" />
                {inOnlineQueue
                  ? 'ONLINE QUEUE (AUTO-START)'
                  : roomCode && roomMembers.length > 1
                    ? `START MATCH (${roomMembers.filter((m) => m.isReady || m.isHost).length}/${roomMembers.length} READY)`
                    : 'START MATCH'}
              </button>
            ) : joinedRoom ? (
              <button
                type="button"
                onClick={handleToggleReady}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-full font-['Lilita_One',sans-serif] text-base tracking-wide border-2 border-slate-950 border-b-4 shadow-xl active:translate-y-0.5 transition-all ${
                  myReady
                    ? 'bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950'
                    : 'bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950'
                }`}
              >
                <Check className="w-4 h-4" />
                {myReady ? 'READY! (WAITING FOR ADMIN)' : 'CLICK TO READY UP'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/10 border border-white/25 text-amber-200 font-['Fredoka',sans-serif] text-xs font-bold">
                Enter name below to join room
              </span>
            )}
          </div>
        </motion.div>

        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Left Flow: Step 1 Mode & Rooms -> Step 2 Players */}
          <div className="lg:col-span-7 space-y-4">
          {!roomCode && (
            <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#141c33]/95 border border-white/15 text-[11px] font-bold text-slate-200">
              <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/35">
                1. Mode / Room
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/35">
                2. Players &amp; Colors
              </span>
              <span className="text-slate-400">→</span>
              <span className="px-2 py-0.5 rounded-full bg-sky-400/20 text-sky-300 border border-sky-400/35">
                3. Board &amp; Start
              </span>
            </div>
          )}
          {/* Worldwide Online Multiplayer Queue (Admin-less Quick Match) */}
          {!roomCode && (
            <section className="bg-[#162738]/95 border-2 border-emerald-400/40 rounded-3xl p-4 space-y-3 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-emerald-300" />
                  <div>
                    <h2 className="font-['Fredoka',sans-serif] text-sm font-bold uppercase tracking-wider text-emerald-300 leading-tight">
                      Online Multiplayer (Worldwide)
                    </h2>
                    <p className="text-[11px] text-slate-300">
                      Quick Match queue with live players — auto-starts once everyone clicks Ready!
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleQuickOnlineMatch}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border-b-2 shadow hover:brightness-105 whitespace-nowrap ${
                    inOnlineQueue
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200 border'
                      : 'bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 border-green-700'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  {inOnlineQueue ? 'Leave Queue' : 'Play Online (Quick Match)'}
                </button>
              </div>

              {!inOnlineQueue && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={onlineNameInput}
                    onChange={(e) => setOnlineNameInput(e.target.value)}
                    placeholder="Your Name (leave blank for funny random name)"
                    className="flex-1 min-w-[200px] px-3.5 py-1.5 rounded-full bg-black/30 border border-white/20 text-white font-['Fredoka',sans-serif] text-xs focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              {inOnlineQueue ? (
                <div className="space-y-2.5 bg-black/25 border border-emerald-400/35 rounded-2xl p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-200">
                      Matchmaking Queue ({queueMembers.length}/6 players)
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          queueStatus === 'ready'
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : queueStatus === 'error'
                              ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                              : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        }`}
                      >
                        {queueStatus === 'ready' ? 'Queue Live' : queueStatus === 'error' ? 'Retrying...' : 'Connecting...'}
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleQueueReady}
                        className={`px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wide border transition-all ${
                          queueReady
                            ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                            : 'bg-amber-400 text-slate-950 border-amber-200 shadow hover:brightness-105'
                        }`}
                      >
                        {queueReady ? '✓ Ready!' : 'Ready Up'}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {queueMembers.map((qm) => (
                      <span
                        key={qm.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-white"
                      >
                        {qm.avatarUrl ? (
                          <img src={qm.avatarUrl} alt={qm.name} className="w-4 h-4 rounded-full object-cover" />
                        ) : (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white"
                            style={{ backgroundColor: qm.color }}
                          />
                        )}
                        {qm.name}
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                            qm.isReady
                              ? 'bg-emerald-400/25 text-emerald-200 border border-emerald-400/40'
                              : 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                          }`}
                        >
                          {qm.isReady ? 'READY' : 'WAITING'}
                        </span>
                      </span>
                    ))}
                  </div>
                  {queueCountdown !== null && queueCountdown > 0 ? (
                    <p className="text-xs font-extrabold text-emerald-300 text-center animate-pulse">
                      All players ready! Starting online match in {queueCountdown}s...
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-300">
                      Waiting for at least 2 players to Ready Up. No admin — match starts automatically for everyone!
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Click <strong>Play Online (Quick Match)</strong> to enter the worldwide queue. Match starts automatically once all queued players are ready.
                </p>
              )}
            </section>
          )}

          {/* Play With Friends (Private / Public Custom Rooms & Share Link) */}
          <section className="bg-[#1b223d]/95 border-2 border-sky-400/35 rounded-3xl p-4 space-y-3 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-300" />
                <div>
                  <h2 className="font-['Fredoka',sans-serif] text-sm font-bold uppercase tracking-wider text-sky-300 leading-tight">
                    Play With Friends (Public &amp; Private Rooms)
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    Create an open Public lobby or a password-protected Private table &amp; share your invite link!
                  </p>
                </div>
              </div>
              {!roomCode ? (
                <button
                  type="button"
                  onClick={() => {
                    setRoomError(null);
                    setShowCreateRoom((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-sky-400 to-blue-500 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-blue-700 shadow hover:brightness-105 whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {showCreateRoom ? 'Close' : 'Create Room'}
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-300 text-emerald-200 font-['Fredoka',sans-serif] text-xs font-bold whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedLink ? 'Link Copied!' : `Copy Link (${roomCode})`}
                  </button>
                  {isHost ? (
                    <button
                      type="button"
                      onClick={handleDeleteFriendRoom}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/60 text-rose-200 font-['Fredoka',sans-serif] text-xs font-bold whitespace-nowrap"
                      title="Delete this room"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Room
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLeaveFriendRoom}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-slate-200 font-['Fredoka',sans-serif] text-xs font-bold whitespace-nowrap"
                    >
                      Leave Room
                    </button>
                  )}
                </div>
              )}
            </div>

            {roomError && (
              <p className="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400/40 rounded-xl px-3 py-1.5">
                {roomError}
              </p>
            )}

            <AnimatePresence initial={false}>
              {passwordModalRoomCode && (
                <motion.form
                  key="inline-room-password"
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="bg-black/35 border border-amber-300/55 rounded-2xl p-3 space-y-2 shadow-lg"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleJoinFriendRoom(passwordModalRoomCode);
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                      Password for {activeRoomMeta?.name || passwordModalRoomCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPasswordModalRoomCode(null)}
                      className="text-[11px] font-bold text-slate-300 hover:text-white px-2 py-0.5 rounded-full bg-white/10"
                    >
                      Close
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={friendNameInput}
                      onChange={(e) => setFriendNameInput(e.target.value)}
                      placeholder="Your Name (optional)"
                      className="flex-1 min-w-[130px] px-3 py-1.5 rounded-full bg-black/35 border border-white/25 text-white text-xs focus:outline-none focus:border-amber-300"
                    />
                    <input
                      type="password"
                      autoFocus
                      value={joinPasswordInput}
                      onChange={(e) => setJoinPasswordInput(e.target.value)}
                      placeholder="Room Password"
                      className="flex-1 min-w-[130px] px-3 py-1.5 rounded-full bg-black/35 border border-amber-300/50 text-white text-xs focus:outline-none focus:border-amber-300"
                    />
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-green-700 whitespace-nowrap"
                    >
                      Join Room
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {!roomCode && showCreateRoom && (
              <div className="bg-black/30 border border-sky-400/35 rounded-2xl p-3 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRoomVisibility('public');
                      setRoomError(null);
                    }}
                    className={`py-1.5 px-3 rounded-full font-['Fredoka',sans-serif] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                      roomVisibility === 'public'
                        ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Public (Open)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomVisibility('private');
                      setRoomError(null);
                    }}
                    className={`py-1.5 px-3 rounded-full font-['Fredoka',sans-serif] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                      roomVisibility === 'private'
                        ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Private (Name + Pass)
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder={
                      roomVisibility === 'private'
                        ? 'Private Room Name (Required)'
                        : 'Room Name (Optional)'
                    }
                    className="flex-1 min-w-[150px] px-3.5 py-1.5 rounded-full bg-black/35 border border-white/20 text-white text-xs focus:outline-none focus:border-sky-400"
                  />
                  {roomVisibility === 'private' && (
                    <input
                      type="password"
                      value={newRoomPassword}
                      onChange={(e) => setNewRoomPassword(e.target.value)}
                      placeholder="Room Password (Required)"
                      className="flex-1 min-w-[150px] px-3.5 py-1.5 rounded-full bg-black/35 border border-amber-300/40 text-white text-xs focus:outline-none focus:border-amber-300"
                    />
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleCreateFriendRoom}
                    className="px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold border-b-2 border-green-700"
                  >
                    Launch {roomVisibility === 'private' ? 'Private' : 'Public'} Room
                  </button>
                </div>
              </div>
            )}

            {!roomCode && !showCreateRoom ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Room code (e.g. GR-4F8K)"
                    className="flex-1 min-w-[150px] px-3.5 py-1.5 rounded-full bg-black/30 border border-white/20 text-white font-['Fredoka',sans-serif] text-xs focus:outline-none focus:border-sky-400"
                  />
                  {loadRoomMeta(joinCodeInput.trim().toUpperCase())?.visibility === 'private' && (
                    <input
                      type="password"
                      value={joinPasswordInput}
                      onChange={(e) => setJoinPasswordInput(e.target.value)}
                      placeholder="Room Password"
                      className="w-36 px-3.5 py-1.5 rounded-full bg-black/35 border border-amber-300/40 text-white text-xs"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => handleJoinFriendRoom()}
                    className="px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white font-['Fredoka',sans-serif] text-xs font-bold whitespace-nowrap"
                  >
                    Join Room
                  </button>
                </div>

                {activeMatches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold uppercase text-emerald-300">
                      Rejoin Live Match:
                    </span>
                    {activeMatches.slice(0, 4).map((m) => (
                      <button
                        key={m.gameId}
                        type="button"
                        onClick={() => {
                          const code = m.displayCode || m.roomCode;
                          setActiveRoomCode(code);
                          navigate(`/game/${m.gameId}?room=${encodeURIComponent(code)}`);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/60 text-[11px] font-bold text-emerald-100"
                      >
                        <PlayIcon className="w-3 h-3 fill-current text-emerald-300" />
                        <span>{m.roomName || `Match ${m.displayCode || m.roomCode}`}</span>
                      </button>
                    ))}
                  </div>
                )}

                {myRooms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold uppercase text-amber-200/90">
                      Your Rooms:
                    </span>
                    {myRooms.slice(0, 6).map((rm) => {
                      const canDelete = rm.hostClientId === TAB_CLIENT_ID || isLocalRoomHost(rm.code);
                      return (
                        <div
                          key={`my-${rm.code}`}
                          className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-400/45 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => handleJoinFriendRoom(rm.code)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 hover:bg-amber-500/25 text-[11px] font-bold text-amber-100"
                          >
                            {rm.visibility === 'private' ? (
                              <Lock className="w-3 h-3 text-amber-300" />
                            ) : (
                              <Unlock className="w-3 h-3 text-emerald-300" />
                            )}
                            <span>{rm.name}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/35 text-amber-200">
                              {rm.code}
                            </span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteRoom(rm.code);
                                setPublicRooms(listRooms().filter((r) => r.visibility === 'public'));
                                setMyRooms(listMyRooms());
                              }}
                              title={`Delete ${rm.name}`}
                              aria-label={`Delete your room ${rm.name}`}
                              className="px-2 py-1 hover:bg-rose-500/35 text-rose-300 border-l border-amber-400/30"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {publicRooms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold uppercase text-sky-200/80">
                      Open Friend Lobbies:
                    </span>
                    {publicRooms.slice(0, 8).map((rm) => {
                      const canDelete = rm.hostClientId === TAB_CLIENT_ID || isLocalRoomHost(rm.code);
                      return (
                        <div
                          key={rm.code}
                          className="inline-flex items-center rounded-full bg-sky-500/15 border border-sky-400/45 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => handleJoinFriendRoom(rm.code)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 hover:bg-sky-500/25 text-[11px] font-bold text-sky-100"
                          >
                            <Unlock className="w-3 h-3 text-sky-300" />
                            <span>{rm.name}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/35 text-sky-200">
                              {rm.playerCount ?? 1}/6
                            </span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteRoom(rm.code);
                                setPublicRooms(listRooms().filter((r) => r.visibility === 'public'));
                              }}
                              title={`Delete ${rm.name}`}
                              aria-label={`Delete room ${rm.name}`}
                              className="px-2 py-1 hover:bg-rose-500/35 text-rose-300 border-l border-sky-400/30"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : roomCode ? (
              <div className="space-y-2.5 bg-black/25 border border-white/15 rounded-2xl p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    {activeRoomMeta?.visibility === 'private' ? (
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 text-emerald-300" />
                    )}
                    {activeRoomMeta?.name || `Room ${roomCode}`}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-200 uppercase">
                      {activeRoomMeta?.visibility ?? 'public'}
                    </span>
                  </span>
                  <span className="text-slate-300">
                    Link:{' '}
                    <code className="text-amber-300 font-bold break-all">
                      {getRoomShareUrl(roomCode)}
                    </code>
                  </span>
                </div>

                {!joinedRoom && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={friendNameInput}
                      onChange={(e) => setFriendNameInput(e.target.value)}
                      placeholder="Your Name to Join"
                      className="flex-1 min-w-[140px] px-3 py-1.5 rounded-full bg-black/40 border border-white/25 text-white text-xs"
                    />
                    {(activeRoomMeta?.visibility === 'private' || /password/i.test(roomError || '')) && (
                      <input
                        type="password"
                        value={joinPasswordInput}
                        onChange={(e) => setJoinPasswordInput(e.target.value)}
                        placeholder="Enter Room Password"
                        className="flex-1 min-w-[140px] px-3 py-1.5 rounded-full bg-black/40 border border-amber-300/45 text-white text-xs"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => handleJoinFriendRoom(roomCode)}
                      className="px-4 py-1.5 rounded-full bg-emerald-500 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold"
                    >
                      Join as Friend
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {roomMembers.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-white"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white"
                          style={{ backgroundColor: m.color }}
                        />
                        {m.name} {m.isHost ? '(Admin)' : ''}
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase ${
                            m.isHost || m.isReady
                              ? 'bg-emerald-400/25 text-emerald-200 border border-emerald-400/40'
                              : 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                          }`}
                        >
                          {m.isHost ? 'HOST' : m.isReady ? 'READY' : 'WAITING'}
                        </span>
                      </span>
                    ))}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      peerStatus === 'ready'
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : peerStatus === 'error'
                          ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                          : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    }`}
                  >
                    {peerStatus === 'ready'
                      ? 'Live Relay Connected'
                      : peerStatus === 'error'
                        ? 'Relay Retrying...'
                        : 'Connecting Relay...'}
                  </span>
                </div>
                {roomCode && activeRoomMatchId && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50">
                    <span className="text-xs font-bold text-emerald-200">
                      Live match in progress for this room!
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoomCode(roomCode);
                        navigate(`/game/${activeRoomMatchId}?room=${encodeURIComponent(roomCode)}`);
                      }}
                      className="px-3.5 py-1 rounded-full bg-emerald-400 text-slate-950 font-['Fredoka',sans-serif] text-xs font-bold shadow hover:brightness-105"
                    >
                      Rejoin Live Match
                    </button>
                  </div>
                )}

                {autoStartSeconds !== null && autoStartSeconds > 0 && (
                  <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold text-center animate-pulse">
                    All players ready! Starting match in {autoStartSeconds}s...
                  </div>
                )}
                <p className="text-[10px] text-slate-400">
                  Share the link for Private/Public rooms, or click Quick Online Match to play worldwide. Game auto-starts when all joined players are Ready.
                </p>
              </div>
            ) : null}
          </section>

          <section className="bg-[#1b223d]/95 border-2 border-white/20 rounded-3xl p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-['Fredoka',sans-serif] text-base font-bold uppercase tracking-wider text-amber-300">
                Step 2 • Players ({players.length}/6)
              </h2>
              <button
                type="button"
                onClick={addPlayer}
                disabled={players.length >= 6}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 disabled:opacity-40 border border-amber-300/60 border-b-2 text-amber-200 font-['Fredoka',sans-serif] text-xs font-bold transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Player
              </button>
            </div>

            <div className="space-y-2">
              {players.map((player, index) => {
                const activeHex =
                  player.color || DEFAULT_PLAYER_COLORS[index % DEFAULT_PLAYER_COLORS.length];
                const isPickerOpen = openColorPickerIdx === index;
                return (
                <div
                  key={index}
                  className="relative flex flex-wrap items-center gap-2 p-2.5 bg-black/25 border border-white/15 rounded-2xl"
                >
                  <button
                    type="button"
                    onClick={() => setOpenColorPickerIdx(isPickerOpen ? null : index)}
                    title="Choose pawn color or custom player logo"
                    aria-label={`Choose pawn color for ${player.name || `Player ${index + 1}`}`}
                    className="w-9 h-9 rounded-full border-2 border-white shadow-[0_0_0_2px_#0f172a] flex-shrink-0 flex items-center justify-center hover:scale-110 transition-transform overflow-hidden"
                    style={{ backgroundColor: activeHex }}
                  >
                    {player.avatarUrl ? (
                      <img
                        src={player.avatarUrl}
                        alt={player.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Palette className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]" />
                    )}
                  </button>

                  {isPickerOpen && (
                    <div className="gs-surface absolute left-2 top-12 z-30 w-64 p-3 rounded-2xl bg-[#11162b]/95 border-2 border-amber-300/70 shadow-2xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-['Fredoka',sans-serif] text-xs font-bold text-amber-200">
                          Pick Pawn Color
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenColorPickerIdx(null)}
                          className="text-[11px] font-bold text-slate-300 hover:text-white px-2 py-0.5 rounded-full bg-white/10"
                        >
                          Done
                        </button>
                      </div>
                      <div className="grid grid-cols-6 gap-2">
                        {PLAYER_COLOR_CATALOG.map((swatch) => {
                          const isSelected = activeHex.toLowerCase() === swatch.hex.toLowerCase();
                          const takenBy = players.find(
                            (p, pi) => pi !== index && p.color?.toLowerCase() === swatch.hex.toLowerCase()
                          );
                          return (
                            <button
                              key={swatch.hex}
                              type="button"
                              disabled={Boolean(takenBy)}
                              title={takenBy ? `${swatch.name} (Locked — used by ${takenBy.name})` : swatch.name}
                              onClick={() => {
                                updatePlayer(index, { color: swatch.hex });
                                setOpenColorPickerIdx(null);
                              }}
                              className={`relative w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform ${
                                isSelected
                                  ? 'border-white ring-2 ring-amber-300 scale-110'
                                  : takenBy
                                    ? 'border-rose-300/60 opacity-30 cursor-not-allowed'
                                    : 'border-white/80 hover:scale-110'
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                            >
                              {isSelected ? (
                                <Check className="w-4 h-4 text-white drop-shadow" />
                              ) : takenBy ? (
                                <span className="text-[9px] font-black text-white drop-shadow">✕</span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                      <label className="flex items-center justify-between pt-1.5 border-t border-white/10 cursor-pointer">
                        <span className="font-['Fredoka',sans-serif] text-[11px] text-slate-300">
                          Custom Color
                        </span>
                        <input
                          type="color"
                          value={activeHex}
                          onChange={(e) => updatePlayer(index, { color: e.target.value })}
                          className="w-8 h-6 rounded cursor-pointer bg-transparent border-0"
                        />
                      </label>
                    </div>
                  )}
                  {(() => {
                    const memberInfo = roomCode
                      ? roomMembers.find((m) => m.id === player.clientId)
                      : undefined;
                    const isSelfRow = Boolean(
                      (!roomCode && !player.isAI && index === 0) ||
                        (memberInfo && memberInfo.id === TAB_CLIENT_ID)
                    );
                    const isLockedRemote = Boolean(
                      roomCode && memberInfo && memberInfo.id !== TAB_CLIENT_ID
                    );
                    return (
                      <div className="flex-1 min-w-[130px] flex flex-wrap items-center gap-1.5">
                        <Input
                          value={player.name}
                          disabled={isLockedRemote}
                          onChange={(e) => updatePlayer(index, { name: e.target.value })}
                          placeholder={`Player ${index + 1}`}
                        />
                        {isSelfRow && (
                          <label
                            title="Upload custom profile image"
                            className="cursor-pointer w-7 h-7 rounded-full bg-white/10 hover:bg-white/25 border border-white/25 flex items-center justify-center flex-shrink-0"
                          >
                            <Camera className="w-3.5 h-3.5 text-amber-300" />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const dataUrl = await compressAvatarFile(file);
                                  saveStoredAvatar(dataUrl);
                                  updatePlayer(index, { avatarUrl: dataUrl });
                                } catch {
                                  // ignore invalid image
                                }
                              }}
                            />
                          </label>
                        )}
                        {roomCode && !player.isAI && memberInfo?.isHost && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-black uppercase tracking-wide flex-shrink-0">
                            ADMIN
                          </span>
                        )}
                        {roomCode && !player.isAI && memberInfo && !memberInfo.isHost && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-400/25 border border-sky-300/60 text-sky-200 text-[10px] font-black uppercase tracking-wide flex-shrink-0">
                            FRIEND
                          </span>
                        )}
                        {roomCode && !player.isAI && memberInfo && (
                          memberInfo.id === TAB_CLIENT_ID ? (
                            <button
                              type="button"
                              onClick={handleToggleReady}
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border transition-all flex-shrink-0 ${
                                memberInfo.isReady
                                  ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                                  : 'bg-amber-400/25 hover:bg-amber-400/45 text-amber-200 border-amber-300/60'
                              }`}
                            >
                              {memberInfo.isReady ? '✓ READY' : 'READY UP'}
                            </button>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase flex-shrink-0 ${
                                memberInfo.isReady
                                  ? 'bg-emerald-400/25 text-emerald-200 border border-emerald-400/50'
                                  : 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                              }`}
                            >
                              {memberInfo.isReady ? '✓ READY' : 'WAITING'}
                            </span>
                          )
                        )}
                      </div>
                    );
                  })()}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updatePlayer(index, { isAI: false })}
                      className={`px-3 py-1.5 rounded-full text-xs font-['Fredoka',sans-serif] font-bold flex items-center gap-1 border-b-2 transition-all ${
                        !player.isAI
                          ? 'bg-emerald-500 border-emerald-700 text-white shadow'
                          : 'bg-white/10 border-white/15 text-slate-300'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      Human
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const isGeneric =
                          !player.name.trim() || /^(player|ai bot|mr\. bot)/i.test(player.name.trim());
                        updatePlayer(index, {
                          isAI: true,
                          name:
                            !player.isAI && isGeneric
                              ? pickRandomAIName(players.map((p) => p.name))
                              : player.name,
                          aiDifficulty: player.aiDifficulty || AIDifficulty.MEDIUM,
                        });
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-['Fredoka',sans-serif] font-bold flex items-center gap-1 border-b-2 transition-all ${
                        player.isAI
                          ? 'bg-sky-500 border-sky-700 text-white shadow'
                          : 'bg-white/10 border-white/15 text-slate-300'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      AI
                    </button>
                  </div>

                  {player.isAI && (
                    <select
                      value={player.aiDifficulty || AIDifficulty.MEDIUM}
                      onChange={(e) =>
                        updatePlayer(index, {
                          aiDifficulty: e.target.value as AIDifficulty,
                        })
                      }
                      className="bg-slate-900 border border-white/25 text-white text-xs rounded-lg px-2 py-1.5"
                    >
                      <option value={AIDifficulty.EASY}>Easy</option>
                      <option value={AIDifficulty.MEDIUM}>Medium</option>
                      <option value={AIDifficulty.HARD}>Hard</option>
                    </select>
                  )}

                  {players.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removePlayer(index)}
                      aria-label="Remove player"
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                );
              })}
            </div>
          </section>
          </div>

          {/* Right Flow: Step 3 Board Edition Theme + Compact House Rules */}
          <div className="lg:col-span-5 space-y-4">
            <section className="bg-[#1b223d]/95 border-2 border-white/20 rounded-3xl p-4 space-y-3 shadow-xl">
              <div className="flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-sky-300" />
                <h2 className="font-['Fredoka',sans-serif] text-sm font-bold uppercase tracking-wider text-sky-300">
                  Step 3 • Board Theme / Edition
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WORLD_EDITIONS.map((ed) => (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setBoardEdition(ed.id)}
                    className={`p-2.5 rounded-2xl border-2 text-left transition-all ${
                      boardEdition === ed.id
                        ? 'bg-gradient-to-br from-sky-500/40 to-amber-500/35 border-amber-300 ring-2 ring-amber-300/40'
                        : 'bg-black/25 border-white/15 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-sm leading-none">{ed.flag}</span>
                      <p className="font-['Fredoka',sans-serif] text-xs font-bold text-white truncate">{ed.label}</p>
                    </div>
                    <p className="text-[10px] text-slate-300 truncate">{ed.subtitle}</p>
                  </button>
                ))}
              </div>
            </section>

            <section className="gs-surface bg-[#1b223d]/90 border-2 border-white/20 rounded-3xl p-4 space-y-2.5 shadow-2xl">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
                  House Rules
                </h2>
              </div>

              <div className="flex items-center justify-between bg-black/25 border border-white/15 rounded-xl px-3 py-2">
                <span className="text-xs font-semibold text-slate-200">Starting Cash</span>
                <div className="w-24">
                  <Input
                    type="number"
                    value={startingMoney}
                    min={500}
                    max={5000}
                    step={100}
                    onChange={(e) => setStartingMoney(Number(e.target.value) || 1500)}
                  />
                </div>
              </div>

              <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-2xl px-3.5 py-2.5 cursor-pointer">
                <span className="font-['Fredoka',sans-serif] text-xs font-semibold text-slate-200">Free Parking Jackpot</span>
                <input
                  type="checkbox"
                  checked={freeParkingJackpot}
                  onChange={(e) => setFreeParkingJackpot(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>

              {freeParkingJackpot && (
                <div className="bg-black/30 border border-amber-300/30 rounded-2xl px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-['Fredoka',sans-serif] text-xs font-semibold text-amber-200">
                      Starting Jackpot Pot
                    </span>
                    <span className="text-xs font-extrabold text-amber-300">
                      ${freeParkingJackpotAmount}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 250, 500, 1000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setFreeParkingJackpotAmount(amt)}
                        className={`py-1.5 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border transition-all ${
                          freeParkingJackpotAmount === amt
                            ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                            : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                        }`}
                      >
                        {amt === 0 ? '$0' : `$${amt}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex items-start justify-between gap-2 bg-black/25 border border-white/15 rounded-xl px-3 py-2 cursor-pointer">
                <div>
                  <span className="block text-xs font-semibold text-slate-200">
                    Live Auction on Decline
                  </span>
                  <span className="block text-[10px] text-slate-300/85 leading-snug mt-0.5">
                    Official rule: skipping a landed property opens immediate $10+ bidding for everyone.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={auctionOnDecline}
                  onChange={(e) => setAuctionOnDecline(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 mt-0.5 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between bg-black/25 border border-white/15 rounded-xl px-3 py-2 cursor-pointer">
                <span className="text-xs font-semibold text-slate-200">Taxes to Free Parking</span>
                <input
                  type="checkbox"
                  checked={freeParkingCollectsTaxes}
                  onChange={(e) => setFreeParkingCollectsTaxes(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>

              <div className="bg-black/25 border border-white/15 rounded-2xl px-3.5 py-2.5 space-y-1.5">
                <span className="block font-['Fredoka',sans-serif] text-xs font-semibold text-slate-200">
                  Income Tax Rule (Paid to Bank)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIncomeTaxMode('flat')}
                    className={`py-1.5 px-2 rounded-full font-['Fredoka',sans-serif] text-[11px] font-bold border transition-all ${
                      incomeTaxMode === 'flat'
                        ? 'bg-emerald-400 text-slate-950 border-emerald-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    Official Flat $200
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncomeTaxMode('classic10Percent')}
                    className={`py-1.5 px-2 rounded-full font-['Fredoka',sans-serif] text-[11px] font-bold border transition-all ${
                      incomeTaxMode === 'classic10Percent'
                        ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                        : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    Classic 10% Worth
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
