// GREEDSTREET Main Menu — Google Material 3 Surface Layout
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Bot, Sparkles, ArrowRight, Play, BookOpen, Globe2, SlidersHorizontal } from 'lucide-react';
import { AIDifficulty, WORLD_EDITIONS, getBoardForEdition, formatMoney, type BoardEdition } from '@monopoly/shared';
import { useGameStore } from '../store/gameStore';
import { useAuth } from '../hooks/useAuth';
import { getStoredAvatar } from '../services/avatar';
import { pickFunnyPlayerName, pickRandomAINames } from '../services/localAI';
import { GreedStreetBackdrop } from '../components/GreedStreetBackdrop';
import { RulebookModal } from '../components/RulebookModal';

const GAME_MODES = [
  {
    icon: Users,
    title: 'Online & Friends',
    description: 'Queue worldwide with zero admin or host private password rooms with share links.',
    accent: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  },
  {
    icon: Bot,
    title: 'Smart AI Opponents',
    description: 'Challenge Easy, Medium, or Hard AI players that bid, trade, mortgage, and build.',
    accent: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  },
  {
    icon: Sparkles,
    title: 'Official & Custom Rules',
    description: 'Follows official 2025 GreedStreet rules by default, with optional house-rule toggles.',
    accent: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  },
];

export function Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const startLocalGame = useGameStore((s) => s.startLocalGame);
  const [edition, setEdition] = useState<BoardEdition>(
    () => (typeof localStorage !== 'undefined' && (localStorage.getItem('greedstreet_edition') as BoardEdition)) || 'classic'
  );
  const [quickDifficulty, setQuickDifficulty] = useState<AIDifficulty>(AIDifficulty.MEDIUM);
  const [showRulebook, setShowRulebook] = useState(false);
  const [playerNameInput, setPlayerNameInput] = useState<string>(() =>
    typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name') || '' : ''
  );

  const selectedEditionMeta =
    WORLD_EDITIONS.find((e) => e.id === edition) ?? WORLD_EDITIONS[0];
  const editionBoard = getBoardForEdition(edition);
  const spotlightSpaces = [editionBoard[39], editionBoard[37], editionBoard[24]].filter(
    Boolean
  );

  const handleQuickMatch = async () => {
    const humanName =
      playerNameInput.trim() || user?.username?.trim() || pickFunnyPlayerName();
    try {
      localStorage.setItem('greedstreet_player_name', humanName);
    } catch {
      // ignore
    }
    const [ai1, ai2, ai3] = pickRandomAINames(3, [humanName]);
    const gameId = await startLocalGame(
      [
        { name: humanName, isAI: false, color: '#10B981', avatarUrl: getStoredAvatar() || undefined },
        { name: ai1, isAI: true, aiDifficulty: quickDifficulty, color: '#F59E0B' },
        { name: ai2, isAI: true, aiDifficulty: quickDifficulty, color: '#2563EB' },
        { name: ai3, isAI: true, aiDifficulty: quickDifficulty, color: '#EF4444' },
      ],
      { boardEdition: edition }
    );
    navigate(`/game/${gameId}`);
  };

  return (
    <div className="relative overflow-hidden min-h-[calc(100vh-64px)]">
      <GreedStreetBackdrop />
      <RulebookModal open={showRulebook} onClose={() => setShowRulebook(false)} />

      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20 space-y-12">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Hero Copy & Clean Material 3 Actions */}
          <motion.div
            className="lg:col-span-7 space-y-6"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/15 text-emerald-300 text-xs font-semibold tracking-wide">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              GreedStreet • Browser Board Game
            </div>

            <div className="space-y-3">
              <div className="inline-block bg-gradient-to-b from-red-600 to-red-800 border-4 border-amber-300 outline outline-2 outline-slate-950 px-6 py-2.5 rounded-2xl shadow-2xl transform -rotate-1">
                <h1 className="font-['Lilita_One',sans-serif] text-4xl sm:text-6xl tracking-[0.08em] text-amber-200 drop-shadow-[0_3px_0_#451a03]">
                  GREEDSTREET
                </h1>
              </div>
              <p className="font-['Plus_Jakarta_Sans',sans-serif] text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                Buy iconic properties, negotiate trades, build houses &amp; hotels, and outlast opponents under classic original GreedStreet rules.
              </p>
            </div>

            {/* Edition Filter Chips */}
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Board Edition
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {WORLD_EDITIONS.map((ed) => (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setEdition(ed.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                      edition === ed.id
                        ? 'bg-emerald-400 text-slate-950 border-emerald-300 shadow-sm'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {ed.flag} {ed.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Material 3 Pill Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleQuickMatch}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-['Plus_Jakarta_Sans',sans-serif] text-sm font-bold shadow-md active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                Quick Match vs AI
              </button>
              <Link
                to="/play"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/10 hover:bg-white/15 text-white font-['Plus_Jakarta_Sans',sans-serif] text-sm font-semibold border border-white/15 active:scale-[0.98] transition-all"
              >
                Play Online / Friends
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setShowRulebook(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-transparent hover:bg-white/10 text-slate-200 font-['Plus_Jakarta_Sans',sans-serif] text-sm font-semibold border border-white/20 active:scale-[0.98] transition-all"
              >
                <BookOpen className="w-4 h-4 text-amber-300" />
                Rule Book / How to Play
              </button>
            </div>
          </motion.div>

          {/* Right: Clean Material 3 Quick-Start Surface */}
          <motion.div
            className="lg:col-span-5"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
          >
            <div className="gs-surface bg-[#141926]/95 border border-white/15 rounded-[28px] p-5 sm:p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center">
                    <Globe2 className="w-4 h-4 text-sky-300" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white leading-tight">
                      {selectedEditionMeta.flag} {selectedEditionMeta.centerTitle}
                    </p>
                    <p className="text-[11px] text-slate-400">Selected Board</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
                  Instant Play
                </span>
              </div>

              {/* Top Landmarks */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Featured Properties
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {spotlightSpaces.map((sp) => (
                    <div
                      key={sp.name}
                      className="rounded-2xl bg-black/25 border border-white/10 p-2.5 text-center"
                    >
                      <p className="text-[11px] font-semibold text-amber-200 truncate">
                        {sp.name}
                      </p>
                      <p className="text-sm font-bold text-white mt-0.5">
                        {formatMoney(sp.price)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Name & Bot Difficulty */}
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={playerNameInput}
                    onChange={(e) => setPlayerNameInput(e.target.value)}
                    placeholder="Your Name (blank = funny sarcastic name)"
                    className="w-full px-4 py-2 rounded-full bg-black/30 border border-white/15 text-white text-xs focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
                      AI Difficulty
                    </span>
                    <span className="font-semibold text-amber-300 uppercase">
                      {quickDifficulty}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-black/30 border border-white/10">
                    {[AIDifficulty.EASY, AIDifficulty.MEDIUM, AIDifficulty.HARD].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setQuickDifficulty(lvl)}
                        className={`py-1.5 rounded-full text-xs font-semibold capitalize transition-colors ${
                          quickDifficulty === lvl
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Clean 3-Column Feature Cards */}
        <div className="grid md:grid-cols-3 gap-4">
          {GAME_MODES.map((mode) => (
            <div
              key={mode.title}
              className="gs-surface bg-[#141926]/90 border border-white/10 rounded-[24px] p-5 space-y-3"
            >
              <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center ${mode.accent}`}>
                <mode.icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">{mode.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{mode.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
