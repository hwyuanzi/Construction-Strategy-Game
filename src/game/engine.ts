export const BUILDINGS = {
  house: { name: 'House', bricks: 5, stars: 2, foundation: 1 },
  library: { name: 'Library', bricks: 7, stars: 3, foundation: 1 },
  commercial: { name: 'Workshop', bricks: 9, stars: 4, foundation: 3 },
  apartment: { name: 'Apartments', bricks: 12, stars: 5, foundation: 2 },
  skyscraper: { name: 'Tower', bricks: 15, stars: 7, foundation: 1 },
} as const

export type Building = keyof typeof BUILDINGS

export const BUILDING_TYPES = Object.keys(BUILDINGS) as Building[]
export const DEFAULT_SITES: readonly Building[] = ['house', 'commercial', 'skyscraper']
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
export const MAX_SITES = 12
export const DEFAULT_TURN_LIMIT = 10
export const BRICK_BUDGET = 30
export const ROUNDS = 6
export const SKIP_LIMIT = 2

export const BONUS_CARDS = {
  doubleLoad: { name: 'Double Load', description: '2× bricks placed' },
  splitBuild: { name: 'Split Build', description: 'Build at 2 sites' },
} as const

export type BonusCard = keyof typeof BONUS_CARDS
export const CARD_TYPES: readonly BonusCard[] = ['doubleLoad', 'splitBuild']

export interface Placement {
  site: number
  bricks: number
}

export interface BuildAction {
  placements: readonly Placement[]
  card?: BonusCard
  followUp?: BonusBuildAction
}

export interface BonusBuildAction extends Pick<BuildAction, 'placements'> {
  card: BonusCard
}

interface PassAction {
  placements: null
}

export const SKIP_TURN: PassAction = { placements: null }
export type TurnAction = BuildAction | PassAction

export interface PlacementResult extends Placement {
  before: number
  stars: number
}

interface BuildMove {
  player: number
  placements: readonly PlacementResult[]
  card?: BonusCard
  secondCard?: BonusCard
  stars: number
}

export type Move = BuildMove | (PassAction & { player: number; stars: 0; lostBricks: number; forced?: true })

interface MatchOptions {
  sites?: readonly Building[]
  players?: number
  turnLimit?: number
  rounds?: number
  firstPlayer?: number
}

export interface Match {
  sites: readonly Building[]
  firstPlayer: number
  turnLimit: number
  rounds: number
  progress: readonly number[]
  reopensAt: readonly number[]
  reserves: readonly number[]
  skips: readonly number[]
  cards: readonly Readonly<Partial<Record<BonusCard, number>>>[]
  scores: readonly number[]
  moves: readonly Move[]
}

export function createMatch({
  sites = DEFAULT_SITES,
  players = MIN_PLAYERS,
  turnLimit = DEFAULT_TURN_LIMIT,
  rounds = ROUNDS,
  firstPlayer = 0,
}: MatchOptions = {}): Match {
  if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS ||
    !Number.isInteger(firstPlayer) || firstPlayer < 0 || firstPlayer >= players) {
    throw new Error('Choose two to six players and a valid first player.')
  }
  if (!sites.length || sites.length > MAX_SITES || !sites.every(site => Object.hasOwn(BUILDINGS, site))) {
    throw new Error('Choose one to twelve building sites.')
  }
  if (!Number.isInteger(turnLimit) || turnLimit < 1 || turnLimit > BRICK_BUDGET) {
    throw new Error(`Choose a per-turn brick limit from 1 to ${BRICK_BUDGET}.`)
  }
  if (!Number.isInteger(rounds) || rounds < 1) throw new Error('Choose at least one round.')
  return {
    sites: [...sites],
    firstPlayer,
    turnLimit,
    rounds,
    progress: sites.map(site => BUILDINGS[site].foundation),
    reopensAt: sites.map(() => 0),
    reserves: Array.from({ length: players }, () => BRICK_BUDGET),
    skips: Array.from({ length: players }, () => SKIP_LIMIT),
    cards: Array.from({ length: players }, () => ({})),
    scores: Array.from({ length: players }, () => 0),
    moves: [],
  }
}

export function delivery(match: Match, ahead = 0) {
  const count = match.scores.length
  const turn = match.moves.length + ahead
  const round = Math.floor(turn / count) + 1
  if (round > match.rounds) return
  const player = (match.firstPlayer + turn) % count
  return { player, round, bricks: Math.min(match.turnLimit, match.reserves[player]) }
}

export function siteLabel(site: number) {
  return String.fromCharCode('A'.charCodeAt(0) + site)
}

export function bricksLeft(match: Match, site: number) {
  return BUILDINGS[match.sites[site]].bricks - match.progress[site]
}

export function turnsUntilOpen(match: Match, site: number) {
  return Math.max(0, match.reopensAt[site] - match.moves.length)
}

function reopeningTurn(match: Match, completionTurn: number) {
  return completionTurn + match.scores.length + 1
}

export function isCopyCoolingDown(match: Match, site: number) {
  const previous = match.moves.at(-1)?.placements
  return Boolean(previous?.some(placement => match.sites[placement.site] === match.sites[site]) &&
    previous.every(placement => placement.site !== site))
}

export function isSiteOpen(match: Match, site: number, ahead = 0) {
  return turnsUntilOpen(match, site) <= ahead && (ahead > 0 || !isCopyCoolingDown(match, site))
}

export function isCardAvailable(match: Match, player: number, card: BonusCard, round = delivery(match)?.round) {
  return round !== undefined && match.cards[player]?.[card] !== round
}

export function maxBuildLimit(match: Match, load: ReturnType<typeof delivery>) {
  if (!load) return 0
  return isCardAvailable(match, load.player, 'doubleLoad', load.round) ? load.bricks * 2 : load.bricks
}

export function canPlaceBricks(match: Match, load = delivery(match)) {
  return Boolean(load && load.bricks > 0 && match.sites.some((_, site) => isSiteOpen(match, site)))
}

export function skipPenalty(reserves: number) {
  return Math.ceil(reserves / 2)
}

export function playMove(match: Match, action: TurnAction): Match {
  const load = delivery(match)
  if (!load) return match
  const { player } = load
  if (action.placements === null) {
    const forced = !canPlaceBricks(match, load)
    if (!forced && match.skips[player] === 0) return match
    const lostBricks = forced ? 0 : skipPenalty(match.reserves[player])
    return {
      ...match,
      skips: forced ? match.skips : match.skips.map((left, index) => index === player ? left - 1 : left),
      reserves: forced ? match.reserves : match.reserves.map((left, index) => index === player ? left - lostBricks : left),
      moves: [...match.moves, { ...SKIP_TURN, player, stars: 0, lostBricks, ...(forced ? { forced: true as const } : {}) }],
    }
  }

  const { card, followUp } = action
  if (followUp && (!card || !followUp.card)) return match
  const first = resolveBuild(match, action, load)
  if (!first) return match
  const second = followUp && resolveBuild(first.match, followUp, { ...load, bricks: first.bricksRemaining })
  if (followUp && !second) return match

  const placements = first.placements
  for (const placement of second ? second.placements : []) {
    const sameSite = placements.findIndex(previous => previous.site === placement.site)
    if (sameSite === -1) placements.push(placement)
    else {
      const previous = placements[sameSite]
      placements[sameSite] = { ...placement, before: previous.before, bricks: previous.bricks + placement.bricks }
    }
  }
  const stars = first.stars + (second?.stars ?? 0)
  return {
    ...(second?.match ?? first.match),
    moves: [...match.moves, { player, placements, stars, ...(card && { card }), ...(followUp && { secondCard: followUp.card }) }],
  }
}

export function previewBonusBuild(match: Match, action: BonusBuildAction) {
  const load = delivery(match)
  return load && resolveBuild(match, action, load)
}

function resolveBuild(match: Match, { placements, card }: Pick<BuildAction, 'placements' | 'card'>,
  { player, round, bricks: limit }: NonNullable<ReturnType<typeof delivery>>) {
  if (card && (!Object.hasOwn(BONUS_CARDS, card) || !isCardAvailable(match, player, card, round))) return
  if (card === 'splitBuild') {
    if (placements.length !== 2 || placements[0].site === placements[1].site) return
  } else if (placements.length !== 1) return

  let requested = 0
  for (const { site, bricks } of placements) {
    if (!Number.isInteger(site) || site < 0 || site >= match.sites.length || !isSiteOpen(match, site) ||
      !Number.isInteger(bricks) || bricks < 1) return
    requested += bricks
  }
  if (requested > limit) return

  const progress = [...match.progress]
  const reopensAt = [...match.reopensAt]
  const scores = [...match.scores]
  const reserves = [...match.reserves]
  const multiplier = card === 'doubleLoad' ? 2 : 1
  let stars = 0
  const results = placements.map(({ site, bricks: amount }) => {
    const before = progress[site]
    const remaining = bricksLeft(match, site)
    const bricks = Math.min(amount * multiplier, remaining)
    const earned = bricks === remaining ? BUILDINGS[match.sites[site]].stars : 0
    progress[site] = earned ? 0 : before + bricks
    if (earned) reopensAt[site] = reopeningTurn(match, match.moves.length)
    stars += earned
    reserves[player] -= Math.ceil(bricks / multiplier)
    return { site, before, bricks, stars: earned }
  })
  scores[player] += stars
  const cards = card ? match.cards.map((used, index) => index === player ? { ...used, [card]: round } : used) : match.cards
  return {
    match: { ...match, progress, reopensAt, scores, reserves, cards },
    placements: results, stars, bricksRemaining: limit - (match.reserves[player] - reserves[player]),
  }
}
