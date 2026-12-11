import { BRICK_BUDGET, BUILDINGS, bricksLeft, delivery, isCardAvailable, isCopyCoolingDown, isSiteOpen, maxBuildLimit, playMove, SKIP_TURN, turnsUntilOpen } from './engine'
import type { BuildAction, Match, TurnAction } from './engine'

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const
export type Difficulty = typeof DIFFICULTIES[number]

export const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  easy: 'Easy', normal: 'Normal', hard: 'Hard',
}

interface BuildCandidate {
  action: BuildAction
  reward: number
  stars: number
  left: number
  placed: number
}

interface OpenSite {
  site: number
  copies: number[]
  left: number
  stars: number
}

function candidates(match: Match, load: NonNullable<ReturnType<typeof delivery>>): TurnAction[] {
  const equivalentSites = new Map<string, OpenSite>()
  for (const [site, kind] of match.sites.entries()) {
    if (!isSiteOpen(match, site)) continue
    const left = bricksLeft(match, site)
    const key = `${kind}:${left}`
    const existing = equivalentSites.get(key)
    if (existing) existing.copies.push(site)
    else equivalentSites.set(key, { site, copies: [site], left, stars: BUILDINGS[kind].stars })
  }

  const builds: BuildCandidate[] = []
  const sites = [...equivalentSites.values()]
  const double = isCardAvailable(match, load.player, 'doubleLoad', load.round)
  for (const { site, left, stars } of sites) {
    for (let bricks = 1; bricks <= Math.min(left, load.bricks); bricks++) {
      // Double Load can reach the same progress for fewer bricks and refreshes next round.
      if (double && bricks > 1 && (bricks % 2 === 0 || bricks === left)) continue
      builds.push({ action: { placements: [{ site, bricks }] }, left, stars, placed: bricks, reward: left === bricks ? stars : 0 })
    }
    if (double) {
      for (let bricks = 1; left > 1 && bricks <= Math.min(Math.ceil(left / 2), load.bricks); bricks++) {
        const placed = Math.min(left, bricks * 2)
        builds.push({ action: { placements: [{ site, bricks }], card: 'doubleLoad' }, left, stars, placed, reward: left === placed ? stars : 0 })
      }
    }
  }

  if (load.bricks >= 2 && isCardAvailable(match, load.player, 'splitBuild', load.round)) {
    for (const [index, first] of sites.entries()) {
      for (let next = index; next < sites.length; next++) {
        const second = sites[next]
        const sameGroup = index === next
        const secondSite = sameGroup ? second.copies[1] : second.site
        if (secondSite === undefined) continue
        for (let a = 1; a <= Math.min(first.left, load.bricks - 1); a++) {
          // Swapping amounts between two identical copies gives the same position.
          for (let b = sameGroup ? a : 1; b <= Math.min(second.left, load.bricks - a); b++) {
            const reward = (first.left === a ? first.stars : 0) + (second.left === b ? second.stars : 0)
            const placements = [{ site: first.site, bricks: a }, { site: secondSite, bricks: b }]
            const split: BuildCandidate = {
              action: { placements, card: 'splitBuild' },
              left: first.left + second.left, stars: first.stars + second.stars, placed: a + b, reward,
            }
            builds.push(split)

            // Expand paired cards when each build can earn stars. Unworked equivalent sites
            // need only one representative, while worked sites may have different progress.
            if (!double || reward === 0 || a + b === load.bricks) continue
            for (const target of sites) {
              const unworked = target.copies.find(site => placements.every(placement => placement.site !== site))
              const targets = placements.filter(placement => target.copies.includes(placement.site))
              if (unworked !== undefined) targets.push({ site: unworked, bricks: 0 })
              for (const { site, bricks: built } of targets) {
                const remaining = target.left - built
                const bricks = Math.ceil(remaining / 2)
                if (remaining === 0 || a + b + bricks > load.bricks) continue
                builds.push({
                  action: { ...split.action, followUp: { placements: [{ site, bricks }], card: 'doubleLoad' } },
                  left: split.left + (built ? 0 : target.left),
                  stars: split.stars + (built ? 0 : target.stars),
                  placed: split.placed + remaining,
                  reward: reward + target.stars,
                })
              }
            }
          }
        }
      }
    }
  }

  builds.sort((a, b) => b.reward - a.reward || Number(Boolean(a.action.card)) - Number(Boolean(b.action.card)) ||
    b.stars - a.stars || a.left - b.left || b.placed - a.placed)
  const actions: TurnAction[] = builds.map(({ action }) => action)
  if (actions.length === 0 || match.skips[load.player] > 0) actions.push(SKIP_TURN)
  return actions
}

const NORMAL_DEPTH = 3
const HARD_DEPTH = 12
export const HARD_NODE_LIMIT = 180_000
const LIMIT_REACHED = Symbol('search budget reached')

interface SearchResult {
  action: TurnAction
  depth: number
  nodes: number
}

interface Entry {
  value: number
  bound: 'exact' | 'lower' | 'upper'
}

function opportunity(match: Match, bricks: number, ahead = 0) {
  if (bricks === 0) return 0
  let best = 0
  for (const [site, kind] of match.sites.entries()) {
    if (!isSiteOpen(match, site, ahead)) continue
    best = Math.max(best, BUILDINGS[kind].stars / (1 + Math.max(0, bricksLeft(match, site) - bricks)))
  }
  return best
}

export function searchMove(match: Match, difficulty: Exclude<Difficulty, 'easy'>): SearchResult | undefined {
  if (match.scores.length !== 2) return
  const load = delivery(match)
  if (!load) return

  const remaining = match.rounds * match.scores.length - match.moves.length
  const depthLimit = Math.min(difficulty === 'normal' ? NORMAL_DEPTH : HARD_DEPTH, remaining)
  const options = candidates(match, load)
  const cache = new Map<string, Entry>()
  let nodes = 0

  function search(position: Match, depth: number, alpha: number, beta: number): number {
    if (nodes >= HARD_NODE_LIMIT) throw LIMIT_REACHED
    nodes++
    const next = delivery(position)
    if (!next) return 0
    if (depth === 0) {
      const rival = 1 - next.player
      const reply = delivery(position, 1)
      const reserveEdge = position.reserves[next.player] - position.reserves[rival]
      const skipEdge = position.skips[next.player] - position.skips[rival]
      return opportunity(position, maxBuildLimit(position, next)) / 16 -
        opportunity(position, maxBuildLimit(position, reply), 1) / 32 +
        reserveEdge / (8 * BRICK_BUDGET) + skipEdge / 64
    }

    const closed = position.sites.map((_, site) =>
      `${turnsUntilOpen(position, site)}${isCopyCoolingDown(position, site) ? 'c' : ''}`).join(',')
    const key = [position.moves.length, depth, position.reserves, position.progress, closed, position.skips].join(':')
    const stored = cache.get(key)
    if (stored?.bound === 'exact') return stored.value
    if (stored?.bound === 'lower') alpha = Math.max(alpha, stored.value)
    if (stored?.bound === 'upper') beta = Math.min(beta, stored.value)
    if (alpha >= beta && stored) return stored.value
    const lower = alpha
    const upper = beta
    let value = -Infinity
    for (const action of candidates(position, next)) {
      value = Math.max(value, evaluateMove(position, action, depth, alpha, beta))
      alpha = Math.max(alpha, value)
      if (alpha >= beta) break
    }
    const bound = value <= lower ? 'upper' : value >= upper ? 'lower' : 'exact'
    cache.set(key, { value, bound })
    return value
  }

  // The only AI matches are one-on-one. Each reply flips the sign of the score.
  function evaluateMove(position: Match, action: TurnAction, depth: number, alpha: number, beta: number) {
    const next = playMove(position, action)
    const reward = next.moves.at(-1)!.stars
    return reward - search(next, depth - 1, reward - beta, reward - alpha)
  }

  let best = options[0]
  if (options.length === 1) return { action: best, depth: 0, nodes: 0 }
  let depthReached = 0
  const firstDepth = Math.min(NORMAL_DEPTH, depthLimit)
  try {
    for (let depth = firstDepth; depth <= depthLimit; depth++) {
      let bestScore = -Infinity
      // Use the previous iteration's best move to tighten the first bound.
      const ordered = [best, ...options.filter(option => option !== best)]
      let winner = best
      for (const action of ordered) {
        const value = evaluateMove(match, action, depth, bestScore, Infinity)
        if (value > bestScore) {
          bestScore = value
          winner = action
        }
      }
      best = winner
      depthReached = depth
    }
  } catch (error) {
    if (error !== LIMIT_REACHED) throw error
  }
  return { action: best, depth: depthReached, nodes }
}

export function chooseMove(match: Match, difficulty: Difficulty): TurnAction | undefined {
  if (difficulty !== 'easy') return searchMove(match, difficulty)?.action
  const load = delivery(match)
  if (load) return candidates(match, load)[0]
}
