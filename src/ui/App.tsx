import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Bot, Building2, Check, ChevronDown, CircleHelp, Clock3, History, Lightbulb, Plus, SkipForward, Split, Star, Ticket, Trophy, Truck, UserRound, Volume2, VolumeX } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { BONUS_CARDS, BRICK_BUDGET, BUILDINGS, BUILDING_TYPES, bricksLeft, canPlaceBricks, CARD_TYPES, createMatch, delivery, isCardAvailable, isCopyCoolingDown, isSiteOpen, maxBuildLimit, playMove, previewBonusBuild, siteLabel, skipPenalty, SKIP_TURN, turnsUntilOpen } from '../game/engine'
import type { BonusBuildAction, BonusCard, Match, Move, Placement, TurnAction } from '../game/engine'
import HardWorker from '../game/bot.worker?worker&inline'
import { chooseMove, DIFFICULTY_NAMES } from '../game/planner'
import { BuildingArt } from './BuildingArt'
import { City } from './City'
import { Guide } from './Guide'
import { DEFAULT_SETUP, playerCount, playerName, Setup } from './Setup'
import type { GameSetup } from './Setup'
import { useGameAudio } from './useGameAudio'

function Stars({ count }: { count: number }) {
  return <span className="stars"><Star size={16} aria-hidden="true" /><b>{count}</b><span className="sr-only"> stars</span></span>
}

function brickCount(count: number) {
  return `${count} ${count === 1 ? 'brick' : 'bricks'}`
}

function SiteList({ match, amount, queued, disabled, focused, focus, build }: {
  match: Match
  amount: number
  queued?: Placement
  disabled: boolean
  focused?: number
  focus: (site?: number) => void
  build: (site: number) => void
}) {
  const rivalLimit = maxBuildLimit(match, delivery(match, 1))
  return <div className="site-list" aria-label="Building sites">
    {match.sites.map((kind, site) => {
      const project = BUILDINGS[kind]
      const remaining = bricksLeft(match, site)
      const reopening = turnsUntilOpen(match, site)
      const onCooldown = reopening === 0 && isCopyCoolingDown(match, site)
      const selected = queued?.site === site
      const closed = reopening > 0 || onCooldown
      const blocked = disabled || selected || closed
      const canFinish = !blocked && remaining <= amount
      const exposesFinish = !blocked && !canFinish && remaining - amount <= rivalLimit
      const preview = selected ? `${brickCount(queued.bricks)} queued`
        : reopening ? `Reopens in ${reopening} ${reopening === 1 ? 'turn' : 'turns'}`
        : onCooldown ? 'Cooldown · 1 turn'
        : canFinish ? (remaining < amount ? `Finish with ${remaining}` : 'Finish now')
        : exposesFinish ? 'Next can finish' : undefined
      return <button type="button" className={`site-card type-${kind}${focused === site ? ' highlighted' : ''}${closed ? ' site-closed' : ''}${selected ? ' site-selected' : ''}`}
        key={site} disabled={blocked} data-sound="handled" onClick={() => build(site)}
        onPointerEnter={() => focus(site)} onPointerLeave={() => focus()} onFocus={() => focus(site)} onBlur={() => focus()}
        aria-label={`Build ${project.name}, site ${siteLabel(site)}, ${brickCount(remaining)} left, ${project.stars} stars`}
        aria-description={preview}>
        <span className="site-badge" aria-hidden="true">{siteLabel(site)}</span>
        <span className="site-art"><BuildingArt type={kind} /></span>
        <span className="site-info">
          <strong>{project.name}</strong>
          <span className="site-need">{brickCount(remaining)} left</span>
          <span className="site-detail">
            {preview ? <span className={`site-status${exposesFinish ? ' risk-flag' : ''}${reopening ? ' reopening-flag' : ''}${onCooldown ? ' cooldown-flag' : ''}`}>
              {closed && <Clock3 size={11} aria-hidden="true" />}
              {(canFinish || selected) && <Check size={12} aria-hidden="true" />}
              <span>{preview}</span>
            </span> : <span className="brick-track" aria-hidden="true">
              {Array.from({ length: project.bricks }, (_, brick) => <i key={brick} className={brick < match.progress[site] ? 'filled' : ''} />)}
            </span>}
          </span>
        </span>
        <span className="site-value"><Stars count={project.stars} /></span>
      </button>
    })}
  </div>
}

function TurnControls({ match, setup, amount, limit, bricks, card, queued, disabled, openSiteCount, chooseAmount, chooseCard, undo, skip, endTurn }: {
  match: Match
  setup: GameSetup
  amount: number
  limit: number
  bricks: number
  card?: BonusCard
  queued?: Placement
  disabled: boolean
  openSiteCount: number
  chooseAmount: (amount: number) => void
  chooseCard: (card: BonusCard) => void
  undo: () => void
  skip: () => void
  endTurn?: () => void
}) {
  const load = delivery(match)
  if (!load) return null
  const name = playerName(setup, load.player)
  const turn = name === 'You' ? 'Your turn' : name === 'Computer' ? 'Computer’s turn' : `${name}’s turn`
  const upcoming = [delivery(match, 1), delivery(match, 2)].filter(item => item !== undefined)
  const forced = openSiteCount === 0 || bricks === 0
  const unavailable = openSiteCount === 0 ? (match.sites.some((_, site) => isCopyCoolingDown(match, site)) ? 'No sites available this turn' : 'All sites are reopening')
    : 'Out of bricks'
  const skipCount = match.skips[load.player]
  const loss = skipPenalty(match.reserves[load.player])
  const split = card === 'splitBuild'
  const siteStep = queued ? 'second' : 'first'
  const chooseBricksLabel = endTurn && !card ? 'Choose your other card or end your turn'
    : split ? (amount > 0 ? `Choose the ${siteStep} site` : `Choose bricks for the ${siteStep} site`)
    : amount > 0 ? 'Choose a site on the map or list' : 'Choose bricks'

  return <section className={`turn-card glass player-${load.player}`} aria-labelledby="turn-title">
    <header className="turn-header">
      <span className="section-icon" aria-hidden="true">{disabled ? <Bot size={19} /> : <Truck size={19} />}</span>
      <div className="truck-current" aria-live="polite">
        <h2 id="turn-title">{turn}</h2>
        <p>{disabled ? 'Choosing a move…' : forced ? unavailable
          : endTurn ? `${brickCount(bricks)} left this turn`
          : `Up to ${brickCount(bricks)} ${split ? 'across both sites' : 'this turn'}`}</p>
      </div>
    </header>
    {!forced && <div className="turn-options">
      <div className="brick-picker" role="group" aria-label="Bricks to place">
        <h3 aria-live="polite">{chooseBricksLabel}</h3>
        {queued && <div className="split-placement">
          <p aria-live="polite">Site {siteLabel(queued.site)} · {brickCount(queued.bricks)} queued</p>
          <button type="button" onClick={undo} aria-label="Undo first site">Undo</button>
        </div>}
        <div className="brick-options">
          {Array.from({ length: limit }, (_, index) => {
            const count = index + 1
            return <button key={count} type="button" disabled={disabled} aria-pressed={count === amount}
              aria-label={`Place ${brickCount(count)}`}
              aria-description={card === 'doubleLoad' ? `Doubles to ${brickCount(count * 2)}` : undefined}
              onClick={() => chooseAmount(count)}>{count}</button>
          })}
        </div>
        {card === 'doubleLoad' && amount > 0 && <p className="field-note" aria-live="polite">Place up to {brickCount(amount * 2)} using {brickCount(amount)} from your supply.</p>}
      </div>
      <div className="bonus-tools">
        <h3>Your bonus cards</h3>
        <div className="bonus-cards" role="group" aria-label="Your bonus cards">
          {CARD_TYPES.map(kind => {
            const available = isCardAvailable(match, load.player, kind)
            const bonus = BONUS_CARDS[kind]
            const Icon = kind === 'doubleLoad' ? Truck : Split
            const splitNeeds = kind === 'splitBuild' && (openSiteCount < 2 ? 'Needs 2 open sites' : bricks < 2 ? 'Needs 2 bricks' : undefined)
            const detail = !available ? 'Used this round' : splitNeeds || bonus.description
            return <button key={kind} type="button" className="bonus-card" data-sound="wood"
              disabled={disabled || !available || Boolean(splitNeeds)}
              aria-pressed={card === kind} onClick={() => chooseCard(kind)}>
              <span className="card-icon"><Icon size={16} aria-hidden="true" /></span>
              <span><strong>{bonus.name}</strong><small>{detail}</small></span>
              {card === kind && <Check className="card-check" size={12} aria-hidden="true" />}
            </button>
          })}
        </div>
      </div>
    </div>}
    <footer className="turn-footer">
      {upcoming.length > 0 && <details className="truck-next">
        <summary>Upcoming limits <ChevronDown size={13} aria-hidden="true" /></summary>
        <ul>{upcoming.map((item, index) =>
          <li key={index}>{playerName(setup, item.player)} <b>{brickCount(item.bricks)}</b></li>,
        )}</ul>
      </details>}
      {endTurn ? <button type="button" className="button primary" onClick={endTurn}>End turn <ArrowRight size={15} aria-hidden="true" /></button> : <>
        <button type="button" className={`button ${forced ? 'primary' : 'skip-turn'}`}
          disabled={disabled || (!forced && skipCount === 0)} data-sound="handled" onClick={skip}
          aria-describedby="skip-description">
          <SkipForward size={15} aria-hidden="true" /> {forced ? 'Pass turn' : 'Skip turn'}
          {!forced && <span className="skip-cost" aria-hidden="true">{skipCount > 0 ? `−${brickCount(loss)}` : '0 left'}</span>}
        </button>
        <span id="skip-description" className="sr-only">{forced ? 'Passing is free.' : `${skipCount} skips left. Skipping costs ${brickCount(loss)}.`}</span>
      </>}
    </footer>
  </section>
}

function PlayerIcon({ setup, player }: { setup: GameSetup; player: number }) {
  return <span className="score-icon" aria-hidden="true">{setup.mode === 'computer' && player === 1 ? <Bot size={19} /> : <UserRound size={18} />}</span>
}

function Scoreboard({ match, setup }: { match: Match; setup: GameSetup }) {
  const load = delivery(match)
  return <section className="scoreboard" aria-label="Scoreboard" data-players={match.scores.length}>
    {match.scores.map((score, player) => {
      const active = load?.player === player
      const difficulty = setup.mode === 'computer' && player === 1 ? DIFFICULTY_NAMES[setup.difficulty] : undefined
      const reserve = match.reserves[player]
      const skips = match.skips[player]
      const readyCards = CARD_TYPES.filter(card => isCardAvailable(match, player, card))
      const bonusDetail = CARD_TYPES.map(card => `${BONUS_CARDS[card].name} ${readyCards.includes(card) ? 'ready' : 'used this round'}`).join('. ')
      return <div key={player} className={`score glass player-${player}${active ? ' active' : ''}`}>
        <div className="score-head">
          <PlayerIcon setup={setup} player={player} />
          <strong className="score-name">{playerName(setup, player)}</strong>
          {(active || difficulty) && <div className="score-meta">
            {active && <span className="score-turn">Current turn</span>}
            {difficulty && <span>{difficulty}</span>}
          </div>}
          <span className="score-value"><Stars count={score} /></span>
        </div>
        <div className="score-stock">
          <span><b>{reserve}</b> / {BRICK_BUDGET} bricks</span>
          <span className="score-meter" aria-hidden="true"><i style={{ width: `${reserve / BRICK_BUDGET * 100}%` }} /></span>
        </div>
        <div className="score-perks">
          <span className="score-skips"><SkipForward size={13} aria-hidden="true" /> {skips} {skips === 1 ? 'skip' : 'skips'}</span>
          <span className="score-bonus" data-ready={readyCards.length > 0} title={bonusDetail}><Ticket size={13} aria-hidden="true" /> {readyCards.length}/{CARD_TYPES.length} cards ready</span>
        </div>
      </div>
    })}
  </section>
}

function MoveNote({ move, match, setup }: { move: Move; match: Match; setup: GameSetup }) {
  const name = playerName(setup, move.player)
  const action = move.placements === null ? (move.forced ? 'passed with no legal build' : `skipped and lost ${brickCount(move.lostBricks)}`)
    : move.placements.map(({ site, bricks, stars }) => stars
      ? `finished site ${siteLabel(site)} (${BUILDINGS[match.sites[site]].name.toLowerCase()})`
      : `added ${brickCount(bricks)} to site ${siteLabel(site)}`).join(' and ')
  const cards = move.placements !== null
    ? [move.card, move.secondCard].flatMap(card => card ? [BONUS_CARDS[card].name] : []).join(' and ') : ''
  return <li className={`move-note player-${move.player}`}>
    <span className="player-dot" aria-hidden="true" />
    <span><strong>{name}</strong> {action}.{cards && <> Used {cards}.</>}</span>
    {move.stars > 0 && <span className="earned">+<Stars count={move.stars} /></span>}
  </li>
}

function StrategyTips({ match }: { match: Match }) {
  const [open, setOpen] = useState(false)
  const hints = useMemo(() => open ? ({
    easy: chooseMove(match, 'easy'),
    normal: match.scores.length === 2 ? chooseMove(match, 'normal') : undefined,
  }) : undefined, [match, open])
  function describe(action: TurnAction) {
    if (action.placements === null) return canPlaceBricks(match) ? 'Skip turn' : 'Pass turn'
    const move = playMove(match, action).moves.at(-1)
    if (!move?.placements) return ''
    const sites = move.placements.map(({ site, bricks }) => {
      const name = BUILDINGS[match.sites[site]].name
      return `${name} ${siteLabel(site)} · ${brickCount(bricks)}`
    })
    const cards = [move.card, move.secondCard].flatMap(card => card ? [BONUS_CARDS[card].name] : [])
    return [sites.join(' + '), ...cards].join(' · ')
  }

  return <details className="strategy" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><Lightbulb size={16} aria-hidden="true" /> Think it through <ChevronDown size={14} aria-hidden="true" /></summary>
    {hints?.easy && <>
      <p>Check what the next player could finish with their Double Load before leaving a site close to completion.</p>
      <dl>
        <div><dt>Easy <strong>{describe(hints.easy)}</strong></dt><dd>Grabs the most stars it can win right now.</dd></div>
        {hints.normal && <div><dt>Normal <strong>{describe(hints.normal)}</strong></dt><dd>Looks three moves ahead and weighs star opportunities and remaining bricks.</dd></div>}
      </dl>
      <p>Skipping costs half your supply. The next player can continue any unfinished site you worked on.</p>
    </>}
  </details>
}

function Results({ match, setup, restart }: { match: Match; setup: GameSetup; restart: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const reduced = useReducedMotion()
  useEffect(() => heading.current?.focus(), [])
  const standings = match.scores.map((score, player) => ({ score, player })).sort((a, b) => b.score - a.score)
  const top = standings[0]
  const name = playerName(setup, top.player)
  const title = standings[1]?.score === top.score ? 'A tie!' : name === 'You' ? 'You win!' : `${name} wins!`
  return <motion.section className="results" aria-labelledby="results-title" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
    <header className="results-header">
      <span className="trophy-icon"><Trophy size={24} aria-hidden="true" /></span>
      <h2 ref={heading} tabIndex={-1} id="results-title">{title}</h2>
      <button type="button" className="button primary" data-sound="wood" onClick={restart}>Play again <ArrowRight size={16} aria-hidden="true" /></button>
    </header>
    <h3 id="leaderboard-title">Leaderboard</h3>
    <ol className="leaderboard" aria-labelledby="leaderboard-title" role="list">
      {standings.map(({ score, player }) => {
        const rank = standings.findIndex(entry => entry.score === score) + 1
        return <li className={`standing player-${player}`} key={player}>
          <span className="standing-rank"><span className="sr-only">Rank </span>{rank}</span>
          <PlayerIcon setup={setup} player={player} />
          <strong>{playerName(setup, player)}</strong>
          <Stars count={score} />
        </li>
      })}
    </ol>
  </motion.section>
}

interface Session {
  match: Match
  setup: GameSetup
}

type GameModal = 'help' | 'setup'

export function App() {
  const [session, setSession] = useState<Session>(() => ({ match: createMatch(), setup: DEFAULT_SETUP }))
  const [modal, setModal] = useState<GameModal>()
  const modalOpener = useRef<HTMLButtonElement>(undefined)
  const [focused, focus] = useState<number>()
  const [chosenBricks, chooseBricks] = useState<number>()
  const [chosenCard, chooseCard] = useState<BonusCard>()
  const [queued, setQueued] = useState<Placement>()
  const [firstBonus, setFirstBonus] = useState<BonusBuildAction>()
  const { match, setup } = session
  const preview = useMemo(() => firstBonus && previewBonusBuild(match, firstBonus), [match, firstBonus])
  const board = preview?.match ?? match
  const audio = useGameAudio(match, setup.mode === 'computer')
  const load = delivery(match)
  const botTurn = load?.player === 1 && setup.mode === 'computer'
  const amount = chosenBricks ?? 0
  const openSiteCount = board.sites.filter((_, site) => isSiteOpen(board, site)).length
  const bricks = preview?.bricksRemaining ?? load?.bricks ?? 0
  const limit = bricks - (chosenCard === 'splitBuild' ? queued?.bricks ?? 1 : 0)
  const canBuild = !botTurn && openSiteCount > 0 && amount > 0 && amount <= limit && (!firstBonus || Boolean(chosenCard))

  useLayoutEffect(() => {
    if (modal) return
    const opener = modalOpener.current
    modalOpener.current = undefined
    opener?.focus({ preventScroll: true })
  }, [modal])

  useEffect(() => {
    if (!botTurn || modal) return
    let worker: Worker | undefined
    let fallbackTimer: number | undefined
    const submit = (action: TurnAction | undefined) => {
      window.clearTimeout(fallbackTimer)
      worker?.terminate()
      if (action) setSession(current =>
        current === session ? { ...current, match: playMove(match, action) } : current)
    }
    const fallback = () => submit(chooseMove(match, 'normal'))
    const timer = window.setTimeout(() => {
      if (setup.difficulty !== 'hard') {
        submit(chooseMove(match, setup.difficulty))
        return
      }
      try {
        worker = new HardWorker()
        worker.onmessage = (event: MessageEvent<TurnAction | undefined>) => submit(event.data ?? chooseMove(match, 'normal'))
        worker.onerror = fallback
        fallbackTimer = window.setTimeout(fallback, 3500)
        worker.postMessage(match)
      } catch {
        fallback()
      }
    }, 790)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(fallbackTimer)
      worker?.terminate()
    }
  }, [botTurn, match, modal, session, setup.difficulty])

  function openModal(kind: GameModal, opener: HTMLButtonElement) {
    modalOpener.current = opener
    setModal(kind)
  }

  function start(next: GameSetup, rematch = false) {
    const count = playerCount(next)
    const sites = BUILDING_TYPES.flatMap(kind => Array.from({ length: next.buildings[kind] }, () => kind))
    const nextMatch = createMatch({
      sites,
      players: count,
      turnLimit: next.turnLimit,
      firstPlayer: rematch ? (match.firstPlayer + 1) % count : next.mode === 'computer' ? next.firstPlayer : 0,
    })
    setSession({ match: nextMatch, setup: next })
    setFirstBonus(undefined)
    chooseBricks(undefined)
    chooseCard(undefined)
    setQueued(undefined)
    focus(undefined)
    setModal(undefined)
  }

  function takeTurn(action: TurnAction) {
    if (!load || botTurn) return
    const next = playMove(match, action)
    if (next === match) return
    setSession(current => current === session ? { ...current, match: next } : current)
    setFirstBonus(undefined)
    chooseBricks(undefined)
    chooseCard(undefined)
    setQueued(undefined)
    focus(undefined)
  }

  function build(site: number) {
    if (!canBuild || queued?.site === site || !isSiteOpen(board, site)) return
    if (chosenCard === 'splitBuild' && !queued) {
      setQueued({ site, bricks: Math.min(amount, bricksLeft(board, site)) })
      chooseBricks(undefined)
      focus(undefined)
      return
    }
    const placement = { site, bricks: amount }
    const placements = queued ? [queued, placement] : [placement]
    if (!chosenCard) {
      takeTurn({ placements })
      return
    }
    const bonus = { placements, card: chosenCard }
    if (firstBonus) {
      takeTurn({ ...firstBonus, followUp: bonus })
      return
    }
    const result = previewBonusBuild(match, bonus)
    if (!result) return
    const sitesRemaining = result.match.sites.filter((_, site) => isSiteOpen(result.match, site)).length
    const minimum = chosenCard === 'doubleLoad' ? 2 : 1
    if (result.bricksRemaining < minimum || sitesRemaining < minimum) {
      takeTurn(bonus)
      return
    }
    setFirstBonus(bonus)
    audio.click(true)
    chooseBricks(undefined)
    chooseCard(undefined)
    setQueued(undefined)
    focus(undefined)
  }

  function toggleCard(card: BonusCard) {
    if (!load || !isCardAvailable(board, load.player, card)) return
    const next = chosenCard === card ? undefined : card
    if (amount > bricks - Number(next === 'splitBuild')) chooseBricks(undefined)
    setQueued(undefined)
    chooseCard(next)
  }

  return <div onClickCapture={event => {
    const control = event.target instanceof Element && event.target.closest('button:not(:disabled), summary')
    const cue = control && control.getAttribute('data-sound')
    if (control && cue !== 'handled') audio.click(cue === 'wood')
  }}>
    <header className="shell main-header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true"><span className="brand-bricks"><i /><i /><i /></span></span>
        <h1><span>Last</span>{' '}<span>Brick</span></h1>
      </div>
      <div className="header-actions">
        <button type="button" className="button glass header-sound" aria-label="Game sound" aria-pressed={audio.enabled}
          title={audio.enabled ? 'Mute sound' : 'Turn sound on'} data-sound="handled" onClick={audio.toggle}>
          {audio.enabled ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}
        </button>
        <button type="button" className="button glass header-action header-help" onClick={event => openModal('help', event.currentTarget)}><CircleHelp size={17} aria-hidden="true" /> How to play</button>
        <button type="button" className="button primary header-action" data-sound="wood" onClick={event => openModal('setup', event.currentTarget)}><Plus size={17} aria-hidden="true" /> New game</button>
      </div>
    </header>
    <main className="shell game-layout">
      <div className="world">
        {load ? <Scoreboard match={board} setup={setup} /> : <Results match={match} setup={setup} restart={() => start(setup, true)} />}
        <City match={board} queued={queued} disabled={!canBuild} focused={focused} focus={focus} build={build} />
        {load && <TurnControls match={board} setup={setup} amount={amount} limit={firstBonus && !chosenCard ? 0 : limit} bricks={bricks} card={chosenCard} queued={queued} disabled={botTurn}
          openSiteCount={openSiteCount} chooseAmount={chooseBricks} chooseCard={toggleCard} undo={() => {
            setQueued(undefined)
            chooseBricks(undefined)
          }} skip={() => takeTurn(SKIP_TURN)} endTurn={firstBonus && (() => takeTurn(firstBonus))} />}
      </div>
      <div className="site-rail">
        <aside className={`site-panel glass${canBuild ? ' ready' : ''}`} aria-labelledby="site-title">
          <header aria-live="polite">
            <span className="section-icon" aria-hidden="true"><Building2 size={19} /></span>
            <h2 id="site-title">{canBuild ? 'Pick a site' : 'Building sites'}</h2>
          </header>
          <SiteList match={board} amount={chosenCard === 'doubleLoad' ? amount * 2 : amount} queued={queued}
            disabled={!canBuild} focused={focused} focus={focus} build={build} />
          {load && !firstBonus && <StrategyTips match={match} />}
        </aside>
        <div className="activity glass" role="status">
          {match.moves.length > 0 && <>
            <h2><History size={15} aria-hidden="true" /> Recent moves</h2>
            <ul>{match.moves.slice(-2).map((move, index, moves) =>
              <MoveNote key={match.moves.length - moves.length + index} move={move} match={match} setup={setup} />,
            )}</ul>
          </>}
        </div>
      </div>
    </main>
    {modal === 'help' && <Guide close={() => setModal(undefined)} />}
    {modal === 'setup' && <Setup initial={setup} start={start} close={() => setModal(undefined)} />}
  </div>
}
