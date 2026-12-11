import { describe, expect, it } from 'vitest'
import { BRICK_BUDGET, bricksLeft, createMatch, DEFAULT_TURN_LIMIT, delivery, isCardAvailable, isCopyCoolingDown, isSiteOpen, playMove, previewBonusBuild, ROUNDS, SKIP_LIMIT, SKIP_TURN, turnsUntilOpen } from './engine'
import type { BonusBuildAction, BuildAction, Match, TurnAction } from './engine'
import { chooseMove, HARD_NODE_LIMIT, searchMove } from './planner'

function build(match: Match, site: number, bricks: number, card?: 'doubleLoad') {
  return playMove(match, { placements: [{ site, bricks }], card })
}

function perfectMargin(match: Match, memo = new Map<string, number>()): number {
  const load = delivery(match)
  if (!load) return 0

  const closed = match.sites.map((_, site) => turnsUntilOpen(match, site))
  const copies = match.sites.map((_, site) => isCopyCoolingDown(match, site))
  const key = JSON.stringify([match.moves.length, match.progress, match.reserves, closed, copies, match.skips])
  const cached = memo.get(key)
  if (cached !== undefined) return cached

  const singles = exhaustiveBuilds(match, load.player, load.bricks)
  const actions: TurnAction[] = [SKIP_TURN, ...singles]
  for (const first of singles) {
    if (!first.card) continue
    const preview = previewBonusBuild(match, { ...first, card: first.card })!
    for (const second of exhaustiveBuilds(preview.match, load.player, preview.bricksRemaining)) {
      if (second.card) actions.push({ ...first, followUp: { ...second, card: second.card } })
    }
  }
  let best = -Infinity
  for (const action of actions) {
    const next = playMove(match, action)
    if (next !== match) best = Math.max(best, next.moves.at(-1)!.stars - perfectMargin(next, memo))
  }
  memo.set(key, best)
  return best
}

function exhaustiveBuilds(match: Match, player: number, limit: number) {
  const actions: BuildAction[] = []
  const open = Array.from(match.sites.keys()).filter(site => isSiteOpen(match, site))
  for (const site of open) {
    const left = bricksLeft(match, site)
    for (let bricks = 1; bricks <= Math.min(left, limit); bricks++) {
      actions.push({ placements: [{ site, bricks }] })
    }
    if (isCardAvailable(match, player, 'doubleLoad')) {
      for (let bricks = 1; bricks <= Math.min(Math.ceil(left / 2), limit); bricks++) {
        actions.push({ placements: [{ site, bricks }], card: 'doubleLoad' })
      }
    }
    if (isCardAvailable(match, player, 'splitBuild')) {
      for (const other of open.filter(target => target > site)) {
        for (let a = 1; a <= Math.min(left, limit - 1); a++) {
          for (let b = 1; b <= Math.min(bricksLeft(match, other), limit - a); b++) {
            actions.push({ placements: [{ site, bricks: a }, { site: other, bricks: b }], card: 'splitBuild' })
          }
        }
      }
    }
  }

  return actions
}

describe('a match', () => {
  it.each([2, 3, 4, 5, 6])('gives all %i players equal supplies and the same limit every round', players => {
    const firstPlayer = players - 1
    const turnLimit = 7
    let match = createMatch({ players, firstPlayer, turnLimit })
    expect(match.reserves).toEqual(Array.from({ length: players }, () => BRICK_BUDGET))

    for (let round = 1; round <= ROUNDS; round++) {
      for (let offset = 0; offset < players; offset++) {
        const player = (firstPlayer + offset) % players
        expect(delivery(match)).toEqual({ player, round, bricks: turnLimit })
        const site = match.sites.findIndex((_, site) => isSiteOpen(match, site))
        match = site >= 0 ? build(match, site, 1) : playMove(match, SKIP_TURN)
      }
    }
    expect(delivery(match)).toBeUndefined()
    expect(match.moves.filter(move => move.player === firstPlayer)).toHaveLength(ROUNDS)
    expect(build(match, 0, 1)).toBe(match)
  })

  it('awards the last brick and refreshes only the chosen copy of a custom building', () => {
    const initial = createMatch({ sites: ['library', 'library', 'apartment'] })
    const claimed = build(initial, 1, 7)
    expect(claimed.moves.at(-1)).toEqual({
      player: 0, placements: [{ site: 1, before: 1, bricks: 6, stars: 3 }], stars: 3,
    })
    expect(claimed.progress).toEqual([1, 0, 2])
    expect(claimed.scores).toEqual([3, 0])
    expect(claimed.reserves).toEqual([BRICK_BUDGET - 6, BRICK_BUDGET])
    expect(initial.reserves).toEqual([BRICK_BUDGET, BRICK_BUDGET])
    expect(initial.progress).toEqual([1, 1, 2])
    expect(turnsUntilOpen(claimed, 1)).toBe(2)
    expect(turnsUntilOpen(claimed, 0)).toBe(0)
    expect(build(claimed, 1, 1)).toBe(claimed)
    const next = playMove(claimed, SKIP_TURN)
    expect(turnsUntilOpen(next, 1)).toBe(1)
    expect(turnsUntilOpen(playMove(next, SKIP_TURN), 1)).toBe(0)
  })

  it('rejects invalid setup and moves without spending a turn', () => {
    expect(() => createMatch({ sites: [] })).toThrow()
    expect(() => createMatch({ sites: Array.from({ length: 13 }, () => 'house') })).toThrow()
    expect(() => createMatch({ players: 1 })).toThrow()
    for (const turnLimit of [0, 1.5, BRICK_BUDGET + 1]) {
      expect(() => createMatch({ turnLimit })).toThrow()
    }

    const match = createMatch()
    for (const site of [-1, 1.5, 3]) expect(build(match, site, 1)).toBe(match)
    for (const bricks of [-1, 0, 1.5, DEFAULT_TURN_LIMIT + 1]) expect(build(match, 0, bricks)).toBe(match)
    expect(playMove(match, { placements: [] })).toBe(match)
    expect(playMove(match, { placements: [{ site: 0, bricks: 1 }, { site: 1, bricks: 1 }] })).toBe(match)
  })

  it('places just the chosen bricks and limits the turn by the available supply', () => {
    const initial = { ...createMatch(), reserves: [4, BRICK_BUDGET] }
    expect(delivery(initial)?.bricks).toBe(4)
    expect(build(initial, 1, 5)).toBe(initial)
    const first = build(initial, 1, 1)
    const second = build(first, 0, 1)
    expect(first.moves[0].placements).toMatchObject([{ bricks: 1 }])
    expect(first.reserves).toEqual([3, BRICK_BUDGET])
    expect(bricksLeft(first, 1)).toBe(5)
    expect(first.scores).toEqual([0, 0])
    expect(delivery(first)?.bricks).toBe(DEFAULT_TURN_LIMIT)
    expect(delivery(second)?.bricks).toBe(3)
  })

  it('blocks other matching sites for one turn and lets the next player finish the worked site', () => {
    const initial = createMatch({ sites: ['house', 'house', 'library'] })
    const first = build(initial, 0, 1)
    expect(first.scores).toEqual([0, 0])
    expect(build(first, 1, 1)).toBe(first)
    expect(build(first, 1, 1, 'doubleLoad')).toBe(first)
    const finished = build(first, 0, 3)
    expect(finished.scores).toEqual([0, 2])
    expect(turnsUntilOpen(finished, 0)).toBe(2)
    const reply = build(first, 2, 1)
    expect([0, 1].every(site => isSiteOpen(reply, site))).toBe(true)
  })

  it('releases matching sites after a free pass', () => {
    const initial = createMatch({ sites: ['house', 'house'] })
    const finished = build(initial, 0, 4)
    expect(isSiteOpen(finished, 1)).toBe(false)
    const passed = playMove(finished, SKIP_TURN)
    expect(passed.moves.at(-1)).toMatchObject({ forced: true, lostBricks: 0 })
    expect(passed.skips).toBe(initial.skips)
    expect(passed.reserves).toBe(finished.reserves)
    expect(isSiteOpen(passed, 1)).toBe(true)
  })

  it('charges half the remaining supply for each of two skips, rounding the loss up', () => {
    const initial = createMatch({ players: 3 })
    let match = initial
    for (let turn = 0; turn < 3 * SKIP_LIMIT; turn++) {
      const lostBricks = turn < 3 ? 15 : 8
      match = playMove(match, SKIP_TURN)
      expect(match.moves.at(-1)).toEqual({ player: turn % 3, placements: null, stars: 0, lostBricks })
      expect(match.progress).toBe(initial.progress)
      expect(match.scores).toBe(initial.scores)
      expect(match.cards).toBe(initial.cards)
    }
    expect(match.reserves).toEqual([7, 7, 7])
    expect(match.skips).toEqual([0, 0, 0])
    expect(playMove(match, SKIP_TURN)).toBe(match)
  })

  it('allows forced passes after both skips are used and at zero inventory', () => {
    let match = createMatch({ sites: ['house'] })
    for (let turn = 0; turn < 4; turn++) match = playMove(match, SKIP_TURN)
    const closed = build(match, 0, 4)
    const passed = playMove(closed, SKIP_TURN)
    expect(passed.moves.at(-1)).toMatchObject({ player: 1, placements: null, forced: true, lostBricks: 0 })
    expect(passed.skips).toBe(closed.skips)
    expect(passed.reserves).toBe(closed.reserves)
    expect(isSiteOpen(playMove(passed, SKIP_TURN), 0)).toBe(true)

    const empty = { ...createMatch(), reserves: [0, BRICK_BUDGET] }
    expect(build(empty, 0, 1, 'doubleLoad')).toBe(empty)
    expect(playMove(empty, SKIP_TURN).moves.at(-1)).toMatchObject({ forced: true, lostBricks: 0 })
  })
})

describe('personal bonus cards', () => {
  it('doubles five bricks into ten and charges only for the doubled bricks that fit', () => {
    const initial = createMatch()
    const doubled = build(initial, 2, 5, 'doubleLoad')
    expect(doubled.moves[0]).toMatchObject({ placements: [{ bricks: 10 }], card: 'doubleLoad' })
    expect(doubled.reserves).toEqual([25, 30])
    expect(doubled.cards).toEqual([{ doubleLoad: 1 }, {}])
    expect(bricksLeft(doubled, 2)).toBe(4)

    const oddRemainder = build(initial, 1, 1)
    const finished = build(oddRemainder, 1, 5, 'doubleLoad')
    expect(finished.moves.at(-1)).toMatchObject({ placements: [{ bricks: 5, stars: 4 }] })
    expect(finished.reserves[1]).toBe(27)

    const limited = createMatch({ turnLimit: 3 })
    expect(build(limited, 1, 4, 'doubleLoad')).toBe(limited)
    expect(build(limited, 1, 3, 'doubleLoad').scores[0]).toBe(4)
  })

  it('lets each player use both cards once in either order and refreshes them next round', () => {
    const initial = createMatch({ turnLimit: 4 })
    const split: BonusBuildAction = { placements: [{ site: 0, bricks: 1 }, { site: 1, bricks: 1 }], card: 'splitBuild' }
    const double: BonusBuildAction = { placements: [{ site: 2, bricks: 2 }], card: 'doubleLoad' }
    expect(playMove(initial, { ...double, followUp: double })).toBe(initial)
    expect(playMove(initial, { ...split, followUp: split })).toBe(initial)
    expect(playMove(initial, { ...split, followUp: { ...double, placements: [{ site: 2, bricks: 3 }] } })).toBe(initial)

    const first = playMove(initial, { ...split, followUp: double })
    expect(first.moves).toHaveLength(1)
    expect(first.moves[0]).toMatchObject({ card: 'splitBuild', secondCard: 'doubleLoad', stars: 0 })
    expect(first.progress).toEqual([2, 4, 5])
    expect(first.reserves).toEqual([26, 30])
    for (const { card } of [split, double]) {
      expect(isCardAvailable(first, 0, card)).toBe(false)
      expect(isCardAvailable(first, 1, card)).toBe(true)
    }

    const second = playMove(first, { ...double, followUp: split })
    expect(second.progress).toEqual([3, 5, 9])
    expect(second.reserves).toEqual([26, 26])
    expect(second.cards).toEqual([{ splitBuild: 1, doubleLoad: 1 }, { splitBuild: 1, doubleLoad: 1 }])
    expect(delivery(second)).toMatchObject({ player: 0, round: 2 })
    for (const { card } of [split, double]) {
      expect(isCardAvailable(second, 0, card)).toBe(true)
      expect(isCardAvailable(second, 1, card)).toBe(true)
    }
  })

  it('applies the second build to updated site progress and shares the actual brick cost', () => {
    const initial = createMatch({ turnLimit: 6 })
    const double: BonusBuildAction = { card: 'doubleLoad', placements: [{ site: 1, bricks: 2 }] }
    const split: BonusBuildAction = { card: 'splitBuild', placements: [{ site: 1, bricks: 2 }, { site: 0, bricks: 2 }] }
    const finished = playMove(initial, { ...double, followUp: split })
    expect(finished.moves[0]).toMatchObject({ placements: [{ site: 1, before: 3, bricks: 6, stars: 4 }, { site: 0, bricks: 2 }] })
    expect(finished.reserves).toEqual([24, 30])
    expect(turnsUntilOpen(finished, 1)).toBe(2)

    const oversized: BonusBuildAction = { card: 'doubleLoad', placements: [{ site: 0, bricks: 6 }] }
    expect(playMove(initial, { ...oversized, followUp: split })).toBe(initial)
    const withSurplus = playMove(initial, { ...oversized, followUp: { ...split, placements: [{ site: 1, bricks: 1 }, { site: 2, bricks: 3 }] } })
    expect(withSurplus.reserves).toEqual([24, 30])
  })

  it('only accepts two distinct open sites and validates both placements before spending the card', () => {
    const match = createMatch()
    const first = { site: 0, bricks: 4 }
    const second = { site: 1, bricks: 6 }
    for (const placements of [
      [first], [first, first], [first, second, { site: 2, bricks: 1 }],
      [first, { ...second, bricks: 7 }], [first, { ...second, bricks: 0 }],
    ]) {
      expect(playMove(match, { placements, card: 'splitBuild' })).toBe(match)
    }
    const limited = { ...match, reserves: [9, BRICK_BUDGET] }
    expect(playMove(limited, { placements: [first, second], card: 'splitBuild' })).toBe(limited)
    const closed = build(match, 0, 4)
    expect(playMove(closed, { placements: [second, first], card: 'splitBuild' })).toBe(closed)
  })

  it('awards both finishes and applies cooldown and reopening to both sites', () => {
    const match = createMatch({ sites: ['house', 'house', 'library', 'library', 'skyscraper'] })
    const split = playMove(match, {
      placements: [{ site: 0, bricks: 4 }, { site: 2, bricks: 6 }], card: 'splitBuild',
    })
    expect(split.moves).toHaveLength(1)
    expect(split.moves[0]).toMatchObject({ placements: [{ stars: 2 }, { stars: 3 }], stars: 5 })
    expect(split.scores).toEqual([5, 0])
    expect(split.reserves).toEqual([20, 30])
    expect([0, 2].map(site => turnsUntilOpen(split, site))).toEqual([2, 2])
    expect([1, 3].map(site => isCopyCoolingDown(split, site))).toEqual([true, true])
    const next = playMove(split, SKIP_TURN)
    expect([0, 2].map(site => turnsUntilOpen(next, site))).toEqual([1, 1])
    expect([1, 3].map(site => isSiteOpen(next, site))).toEqual([true, true])
    const reopened = playMove(next, SKIP_TURN)
    expect([0, 2].map(site => isSiteOpen(reopened, site))).toEqual([true, true])
  })

  it('keeps both unfinished sites available when building on two copies of the same type', () => {
    const match = createMatch({ sites: ['house', 'house', 'house'] })
    const split = playMove(match, {
      placements: [{ site: 0, bricks: 1 }, { site: 1, bricks: 2 }], card: 'splitBuild',
    })
    expect(split.sites.map((_, site) => isSiteOpen(split, site))).toEqual([true, true, false])
  })
})

describe('computer strategies', () => {
  const spentCards = [{ doubleLoad: 1, splitBuild: 1 }, { doubleLoad: 1, splitBuild: 1 }]

  it('lets Normal choose fewer bricks than Easy for the same site', () => {
    const match = { ...createMatch({ sites: ['skyscraper'], turnLimit: 3, rounds: 2 }), progress: [9], cards: spentCards }
    expect(chooseMove(match, 'easy')).toEqual({ placements: [{ site: 0, bricks: 3 }] })
    const normal = chooseMove(match, 'normal')!
    expect(normal.placements?.[0].site).toBe(0)
    expect(normal.placements?.[0].bricks).toBeLessThan(3)
  })

  it('skips a turn to avoid handing the opponent a finish', () => {
    const match = { ...createMatch({ sites: ['commercial'], turnLimit: 3, rounds: 1 }), progress: [5], cards: spentCards }
    expect(chooseMove(match, 'easy')).toEqual({ placements: [{ site: 0, bricks: 3 }] })
    expect(chooseMove(match, 'normal')).toEqual(SKIP_TURN)
    expect(chooseMove(match, 'hard')).toEqual(SKIP_TURN)
  })

  it('passes at every difficulty when the only site is closed', () => {
    const match = build(createMatch({ sites: ['house'] }), 0, 4)
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      expect(chooseMove(match, difficulty)).toEqual(SKIP_TURN)
    }
  })

  it('searches deeper on Hard and matches exhaustive play through a short custom game', () => {
    const match = createMatch({ sites: ['house', 'house', 'library'], turnLimit: 3, rounds: 3 })
    const normal = searchMove(match, 'normal')!
    const hard = searchMove(match, 'hard')!
    expect(normal.depth).toBe(3)
    expect(hard.depth).toBe(6)
    expect(hard.nodes).toBeGreaterThan(normal.nodes)
    const next = playMove(match, hard.action)
    const memo = new Map<string, number>()
    expect(next.moves[0].stars - perfectMargin(next, memo)).toBe(perfectMargin(match, memo))
  })

  it('uses Double Load to finish and avoids exhausted skips at every difficulty', () => {
    const match = { ...createMatch({ sites: ['commercial'], turnLimit: 3, rounds: 1 }), skips: [0, 0] }
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const action = chooseMove(match, difficulty)!
      expect(action).toEqual({ placements: [{ site: 0, bricks: 3 }], card: 'doubleLoad' })
      expect(playMove(match, action).scores[0]).toBe(4)
    }
  })

  it('keeps Hard within a fixed work budget even on a full board', () => {
    const match = createMatch({
      sites: ['house', 'library', 'commercial', 'apartment', 'skyscraper', 'house',
        'library', 'commercial', 'apartment', 'skyscraper', 'commercial', 'apartment'],
    })
    const hard = searchMove(match, 'hard')!
    expect(hard.depth).toBeGreaterThanOrEqual(3)
    expect(hard.nodes).toBeLessThanOrEqual(HARD_NODE_LIMIT)
    expect(playMove(match, hard.action).moves).toHaveLength(1)
  })

  it('uses both cards for the highest reward on the final turn', () => {
    const initial = { ...createMatch({ rounds: 1 }), progress: [1, 6, 9] }
    const match = build(initial, 2, 2, 'doubleLoad')
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const action = chooseMove(match, difficulty)!
      expect(action).toMatchObject({ card: 'splitBuild', followUp: { card: 'doubleLoad' } })
      expect(playMove(match, action).scores[1]).toBe(13)
    }
  })
})
