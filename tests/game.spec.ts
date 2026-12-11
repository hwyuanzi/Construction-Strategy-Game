import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

function site(page: Page, name: string) {
  return page.getByRole('button', { name: new RegExp(`^Build ${name},`) })
}

function place(page: Page, bricks: number) {
  return page.getByRole('button', { name: `Place ${bricks} ${bricks === 1 ? 'brick' : 'bricks'}`, exact: true })
}

async function expectHeaderActionsToMatch(page: Page) {
  const help = await page.getByRole('button', { name: 'How to play' }).boundingBox()
  const start = await page.getByRole('button', { name: 'New game' }).boundingBox()
  expect({ width: help!.width, height: help!.height }).toEqual({ width: start!.width, height: start!.height })
}

test('opts in to sound and can mute both the soundtrack and game cues', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const probe = { opened: 0, closed: 0, starts: [] as number[] }
    Reflect.set(window, 'audioProbe', probe)
    window.AudioContext = class extends AudioContext {
      constructor() {
        super()
        probe.opened++
      }

      createOscillator() {
        const oscillator = super.createOscillator()
        const start = oscillator.start.bind(oscillator)
        oscillator.start = (when = 0) => {
          probe.starts.push(when)
          start(when)
        }
        return oscillator
      }

      async close() {
        await super.close()
        probe.closed++
      }
    }
  })
  const readAudio = () => page.evaluate(() =>
    Reflect.get(window, 'audioProbe') as { opened: number; closed: number; starts: number[] },
  )
  const sound = page.getByRole('button', { name: 'Game sound' })
  const help = page.getByRole('button', { name: 'How to play' })
  const close = page.getByRole('button', { name: 'Close', exact: true })

  await page.goto('/')
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await help.click()
  await close.click()
  expect(await readAudio()).toEqual({ opened: 0, closed: 0, starts: [] })

  await sound.focus()
  await page.keyboard.press('Space')
  await expect(sound).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await readAudio()).starts.length).toBeGreaterThan(4)
  const beforeClick = (await readAudio()).starts.length
  await help.click()
  expect((await readAudio()).starts.length).toBeGreaterThan(beforeClick)
  await close.click()
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Pass & play' }).click()
  await page.getByRole('button', { name: 'Start game' }).click()

  await place(page, 4).click()
  const beforeScore = (await readAudio()).starts.length
  await site(page, 'House').click()
  await expect(page.locator('.score.player-0')).toContainText('2 stars')
  await expect.poll(async () => (await readAudio()).starts.length).toBeGreaterThan(beforeScore + 4)
  for (let turn = 1; turn < 12; turn++) {
    if (await place(page, 1).isVisible()) {
      await place(page, 1).click()
      await page.getByRole('button', { name: /^Build / }).and(page.locator(':enabled')).first().click()
    } else {
      await page.getByRole('button', { name: 'Pass turn' }).click()
    }
  }
  await expect(page.getByRole('list', { name: 'Leaderboard' })).toBeVisible()
  // The closing chord schedules several voices together.
  await expect.poll(async () => {
    const { starts } = await readAudio()
    return starts.some(at => starts.filter(other => other === at).length >= 8)
  }).toBe(true)

  await sound.click()
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(async () => (await readAudio()).closed).toBe(1)
  const afterMute = await readAudio()
  await page.getByRole('button', { name: 'Play again' }).click()
  await help.click()
  await close.click()
  expect(await readAudio()).toEqual(afterMute)

  await sound.click()
  await expect.poll(async () => (await readAudio()).opened).toBe(2)
  await page.reload()
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  expect((await readAudio()).opened).toBe(0)
})

test('builds by clicking the city and finishes against Normal', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Last Brick' })).toBeVisible()
  await expect(page.getByText('Your turn', { exact: true })).toBeVisible()
  await expectHeaderActionsToMatch(page)
  await expect(page.getByRole('region', { name: 'Scoreboard' }).getByText('Current turn')).toBeVisible()
  for (const title of ['Your turn', 'Building sites']) {
    const heading = page.getByRole('heading', { name: title, exact: true })
    const icon = page.locator('header').filter({ has: heading }).locator('.section-icon')
    const iconBox = await icon.boundingBox()
    expect(iconBox!.x + iconBox!.width).toBeLessThan((await heading.boundingBox())!.x)
  }
  await expect(page.getByRole('heading', { name: 'Recent moves' })).toHaveCount(0)
  const mapBox = await page.getByRole('region', { name: 'City map' }).boundingBox()
  const scoreBox = await page.locator('.scoreboard').boundingBox()
  const turnBox = await page.getByRole('region', { name: 'Your turn' }).boundingBox()
  const sitesBox = await page.getByRole('complementary', { name: 'Building sites' }).boundingBox()
  expect(scoreBox!.y + scoreBox!.height).toBeLessThanOrEqual(mapBox!.y)
  expect(turnBox!.y).toBeGreaterThan(mapBox!.y + mapBox!.height)
  expect(sitesBox!.x).toBeGreaterThanOrEqual(mapBox!.x + mapBox!.width)
  const houseMarkers = await page.locator('.type-house .site-badge').evaluateAll(badges => badges.map(badge => {
    const { color, backgroundImage, borderRadius, width } = getComputedStyle(badge)
    return [badge.textContent, color, backgroundImage, borderRadius, width]
  }))
  expect(houseMarkers).toHaveLength(2)
  expect(houseMarkers[0]).toEqual(houseMarkers[1])
  expect(houseMarkers[0][0]).toBe('A')
  await expect(page.getByRole('group', { name: 'Bricks to place' }).getByRole('button')).toHaveCount(10)
  const upcoming = page.getByText('Upcoming limits', { exact: true })
  await expect(page.locator('.truck-next ul')).toBeHidden()
  await upcoming.click()
  await expect(page.locator('.truck-next ul')).toBeVisible()
  await upcoming.click()
  await page.getByText('Think it through').click()
  await expect(page.locator('.strategy')).toContainText('Tower C · 14 bricks')
  await expect(page.locator('.strategy')).toContainText('Double Load')
  await expect(site(page, 'House')).toBeDisabled()
  await place(page, 4).click()
  await expect(page.getByRole('heading', { name: 'Pick a site' })).toBeVisible()
  await expect(site(page, 'House')).toContainText('Finish now')
  await expect(site(page, 'Workshop')).toContainText('Next can finish')
  await place(page, 1).click()
  await expect(site(page, 'House')).not.toContainText('Finish now')
  const double = page.getByRole('button', { name: /^Double Load/ })
  await double.click()
  await expect(site(page, 'Tower')).toContainText('Next can finish')
  await double.click()
  await page.getByRole('button', { name: /^Map site B, Workshop/ }).click()
  await expect(page.locator('.activity')).toContainText('added 1 brick to site B.')
  await expect(place(page, 3)).toBeEnabled()
  await expect(place(page, 3)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.score.player-0')).toContainText('29 / 30 bricks')

  for (let turn = 1; turn < 6; turn++) {
    await expect(page.getByText('Your turn', { exact: true })).toBeVisible()
    const skip = page.getByRole('button', { name: 'Skip turn' })
    const pass = page.getByRole('button', { name: 'Pass turn' })
    if (await pass.isVisible()) {
      await pass.click()
    } else if (await skip.isEnabled()) {
      await skip.click()
    } else {
      await place(page, 1).click()
      await page.getByRole('button', { name: /^Build / }).and(page.locator(':enabled')).first().click()
    }
  }
  await expect(page.locator('#results-title')).toHaveText(/wins!|You win!|A tie!/)
  await expect(page.getByText('Round 6 of 6')).toBeVisible()
  await expect(site(page, 'Tower')).toBeDisabled()
  expect(errors).toEqual([])
})

test('charges local skips and reopens a finished site after both players act', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Pass & play' }).click()
  await page.getByRole('button', { name: 'Start game' }).click()

  await place(page, 4).click()
  await site(page, 'House').click()
  const skip = page.getByRole('button', { name: 'Skip turn' })
  await expect(site(page, 'House')).toContainText('Reopens in 2 turns')
  await place(page, 1).click()
  await expect(site(page, 'House')).toBeDisabled()
  await expect(page.getByRole('button', { name: /^Map site A, House/ })).toBeDisabled()
  await expect(skip).toContainText('−15 bricks')
  await skip.click()
  await expect(page.locator('.activity')).toContainText('Player 2 skipped and lost 15 bricks.')
  await expect(page.locator('.score.player-1')).toContainText('15 / 30 bricks')
  await expect(site(page, 'House')).toContainText('Reopens in 1 turn')
  await skip.click()
  await expect(page.locator('.score.player-0')).toContainText('13 / 30 bricks')
  await place(page, 5).click()
  await expect(site(page, 'House')).toBeEnabled()
  await expect(site(page, 'House')).toContainText('Finish now')
})

test('plays a full six-player game with a custom city and common turn limit', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Pass & play' }).click()
  await page.getByRole('button', { name: '6', exact: true }).click()
  await page.getByLabel('Bricks per turn').selectOption('7')
  await page.getByRole('button', { name: 'Remove House' }).click()
  await page.getByRole('button', { name: 'Remove Workshop' }).click()
  await page.getByRole('button', { name: 'Remove Tower' }).click()
  await expect(page.getByRole('button', { name: 'Start game' })).toBeDisabled()
  await page.getByRole('button', { name: 'Add Library' }).click()
  await page.getByRole('button', { name: 'Add Library' }).click()
  await page.getByRole('button', { name: 'Add Apartments' }).click()
  await page.getByRole('button', { name: 'Start game' }).click()

  await expect(page.locator('.score')).toHaveCount(6)
  await expect(page.getByRole('button', { name: /^Map site/ })).toHaveCount(3)
  await expect(site(page, 'Library')).toHaveCount(2)
  await expect(site(page, 'House')).toHaveCount(0)
  await expect(page.locator('.score-stock').filter({ hasText: '30 / 30 bricks' })).toHaveCount(6)
  await expect(page.getByText('Up to 7 bricks this turn')).toBeVisible()
  for (let turn = 0; turn < 36; turn++) {
    if (turn === 5) {
      await expect(page.getByText('Player 6’s turn')).toBeVisible()
      await expect(page.getByText('Up to 7 bricks this turn')).toBeVisible()
    }
    if (await place(page, 1).isVisible()) {
      await place(page, 1).click()
      await page.getByRole('button', { name: /^Build / }).and(page.locator(':enabled')).first().click()
    } else {
      await page.getByRole('button', { name: 'Pass turn' }).click()
    }
  }
  await expect(page.locator('#results-title')).toBeVisible()
  const leaderboard = page.getByRole('list', { name: 'Leaderboard' })
  await expect(leaderboard.getByRole('listitem')).toHaveCount(6)
  const rankings = await leaderboard.getByRole('listitem').evaluateAll(rows => rows.map(row => ({
    rank: Number(row.querySelector('.standing-rank')?.textContent?.replace('Rank ', '')),
    score: Number(row.querySelector('.stars b')?.textContent),
  })))
  const scores = rankings.map(entry => entry.score)
  expect(new Set(scores).size).toBeLessThan(scores.length)
  expect(scores).toEqual([...scores].sort((a, b) => b - a))
  expect(rankings.map(entry => entry.rank)).toEqual(scores.map(score => scores.indexOf(score) + 1))
  await page.getByRole('button', { name: 'Play again' }).click()
  await expect(page.getByText('Player 2’s turn')).toBeVisible()
  await expect(page.getByText('Up to 7 bricks this turn')).toBeVisible()
  await expect(site(page, 'Library')).toHaveCount(2)
})

test('runs Hard in a worker with the full twelve-site map', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.goto('/')
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Hard', exact: true }).click()
  const addSite = page.getByRole('button', { name: 'Add Apartments' })
  for (let i = 0; i < 5; i++) await addSite.click()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Add Tower' }).click()
  await expect(addSite).toBeDisabled()
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByRole('button', { name: /^Map site/ })).toHaveCount(12)
  const letters = 'ABCDEFGHIJKL'.split('')
  await expect(page.locator('.map-target .site-badge')).toHaveText(letters)
  await expect(page.locator('.site-card .site-badge')).toHaveText(letters)
  await place(page, 4).click()
  const blocked = await page.locator('.map-target span').evaluateAll(markers => markers.filter(marker => {
    const box = marker.getBoundingClientRect()
    const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return target?.closest('button') !== marker.closest('button')
  }).map(marker => marker.textContent))
  expect(blocked).toEqual([])
  await expect(page.locator('.score.player-1')).toContainText('Hard')
  const worker = page.waitForEvent('worker')
  await page.getByRole('button', { name: /^Map site A, House/ }).locator('span').click()
  await expect(site(page, 'Tower').first()).toBeDisabled()
  expect((await worker).url()).toMatch(/bot\.worker/)
  await expect(page.getByText('Your turn', { exact: true })).toBeVisible()
  await expect(page.locator('.activity')).toContainText('Computer')
})

test('lets the Hard worker skip when every site is closed', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Hard', exact: true }).click()
  await page.getByRole('button', { name: 'Remove Workshop' }).click()
  await page.getByRole('button', { name: 'Remove Tower' }).click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await place(page, 4).click()
  await site(page, 'House').click()

  await expect(page.locator('.activity')).toContainText('Computer passed with no legal build.')
  await expect(page.getByText('Your turn', { exact: true })).toBeVisible()
  await expect(page.getByText('All sites are reopening')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Bricks to place' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pass turn' })).toBeEnabled()
  await expect(page.locator('.score.player-1')).toContainText('2 skips')
  await expect(page.locator('.score.player-1')).toContainText('30 / 30 bricks')
})

test('restores keyboard focus when either dialog closes', async ({ page }) => {
  await page.goto('/')
  const help = page.getByRole('button', { name: 'How to play' })
  const newGame = page.getByRole('button', { name: 'New game' })
  const guide = page.getByRole('dialog', { name: 'How to play' })
  const setup = page.getByRole('dialog', { name: 'Set up your city' })

  await help.focus()
  await page.keyboard.press('Enter')
  await expect(guide).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
  await expect(help).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(newGame).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(setup).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(setup).toHaveCount(0)
  await expect(newGame).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(place(page, 1)).toBeFocused()

  await newGame.click()
  await setup.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(newGame).toBeFocused()
  await newGame.click()
  await setup.getByRole('button', { name: 'Start game', exact: true }).click()
  await expect(setup).toHaveCount(0)
  await expect(newGame).toBeFocused()

  await help.click()
  await expect(guide).toBeVisible()
  await page.mouse.click(4, 4)
  await expect(guide).toHaveCount(0)
  await expect(help).toBeFocused()
  await help.click()
  await guide.getByRole('button', { name: 'Back to game' }).click()
  await expect(help).toBeFocused()
})

test('explains the rules on a phone and lets friends play the example', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await page.getByRole('button', { name: 'How to play' }).click()
  const guide = page.getByRole('dialog', { name: 'How to play' })
  const rules = guide.getByRole('region', { name: 'Game rules' })
  const back = guide.getByRole('button', { name: 'Back to game' })

  await expect(rules.getByRole('heading', { name: 'Play with friends' })).toBeInViewport()
  await expect(rules.getByText(/Choose 2 to 6 players/)).toBeVisible()
  await expect(rules.getByText('Leo gets both stars.')).toBeVisible()
  await expect(back).toBeInViewport()
  expect(await rules.evaluate(element => element.scrollWidth)).toBe(await rules.evaluate(element => element.clientWidth))
  await rules.focus()
  await page.keyboard.press('End')
  await expect(rules.getByText(/The two amounts share your turn limit/)).toBeInViewport()
  await expect(guide.getByRole('heading', { name: 'How to play' })).toBeInViewport()
  await expect(back).toBeInViewport()
  await back.click()

  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Pass & play' }).click()
  await page.getByRole('button', { name: '2', exact: true }).click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByRole('heading', { name: 'Player 1’s turn' })).toBeVisible()
  await place(page, 3).click()
  await site(page, 'House').click()
  await expect(page.getByRole('heading', { name: 'Player 2’s turn' })).toBeVisible()
  await place(page, 1).click()
  await site(page, 'House').click()
  await expect(page.locator('.score.player-0')).toContainText('0 stars')
  await expect(page.locator('.score.player-1')).toContainText('2 stars')
})

test('keeps settings usable at phone width and plays Easy with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expectHeaderActionsToMatch(page)
  const mapBox = await page.getByRole('region', { name: 'City map' }).boundingBox()
  const turnBox = await page.getByRole('region', { name: 'Your turn' }).boundingBox()
  expect(turnBox!.y).toBeGreaterThan(mapBox!.y + mapBox!.height)
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Easy', exact: true }).click()
  await page.getByRole('button', { name: 'Computer', exact: true }).click()
  await page.getByLabel('Bricks per turn').selectOption('7')
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByText('Computer’s turn')).toBeVisible()
  await expect(page.getByText('Your turn')).toBeVisible()
  await expect(page.getByText('Up to 7 bricks this turn')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Bricks to place' }).getByRole('button')).toHaveCount(7)
  await expect(page.locator('.score.player-1')).toContainText('Easy')
  const double = page.getByRole('button', { name: /^Double Load/ })
  const split = page.getByRole('button', { name: /^Split Build/ })
  await expect(double).toBeEnabled()
  await split.click()
  await expect(place(page, 7)).toHaveCount(0)
  expect(await page.locator('body').evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(320)
  await split.click()
  await expect(page.getByRole('button', { name: /^Map site A, House/ })).toBeInViewport()
  await place(page, 7).click()
  await expect(site(page, 'House')).toContainText('Finish with 4')
  await page.getByRole('button', { name: /^Map site A, House/ }).click()
  await expect(page.locator('.score.player-0')).toContainText('2 stars')
  await expect(page.locator('.score.player-0')).toContainText('26 / 30 bricks')
})

test('cools the other House and enforces two penalized skips per player', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Pass & play' }).click()
  await page.getByRole('button', { name: 'Add House' }).click()
  await page.getByRole('button', { name: 'Start game' }).click()

  await place(page, 1).click()
  const houses = site(page, 'House')
  await expect(houses.first()).toContainText('Next can finish')
  await houses.first().click()
  await place(page, 3).click()
  await expect(houses.first()).toBeEnabled()
  await expect(houses.first()).toContainText('Finish now')
  await expect(houses.last()).toBeDisabled()
  await expect(houses.last()).toContainText('Cooldown · 1 turn')
  await expect(page.getByRole('button', { name: /^Map site A, House/ })).toBeEnabled()
  await expect(page.getByRole('button', { name: /^Map site B, House/ })).toBeDisabled()

  const skip = page.getByRole('button', { name: 'Skip turn' })
  await skip.click()
  await place(page, 1).click()
  await expect(houses.first()).toBeEnabled()
  await expect(houses.last()).toBeEnabled()
  await expect(skip).toContainText('−15 bricks')
  await skip.click()
  await expect(skip).toContainText('−8 bricks')
  await skip.click()
  await skip.click()
  await expect(skip).toBeDisabled()
  await expect(page.locator('.score.player-0')).toContainText('7 / 30 bricks')
  await expect(page.locator('.score.player-0 .score-skips')).toHaveText('0 skips')
  await expect(page.locator('.score.player-0 .score-bonus')).toHaveText('2/2 cards ready')
})

test('keeps reopening and cooldown labels inside their own site tiles without resizing the rows', async ({ page }) => {
  const widths = [320, 625, 834, 1440]
  await page.setViewportSize({ width: widths[0], height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Pass & play' }).click()
  await page.getByRole('button', { name: '6', exact: true }).click()
  await page.getByRole('button', { name: 'Add House' }).click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await page.evaluate(() => document.fonts.ready)

  const houses = site(page, 'House')
  const rowHeights = new Map<number, number[]>()
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    rowHeights.set(width, await houses.evaluateAll(cards => cards.map(card => card.getBoundingClientRect().height)))
  }

  await place(page, 4).click()
  await houses.first().click()
  await expect(houses.first()).toHaveAccessibleDescription('Reopens in 6 turns')
  await expect(houses.last()).toHaveAccessibleDescription('Cooldown · 1 turn')

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    const geometry = await houses.evaluateAll(cards => cards.map(card => {
      const tile = card.getBoundingClientRect()
      const status = card.querySelector('.site-status')!.getBoundingClientRect()
      const value = card.querySelector('.site-value')!.getBoundingClientRect()
      return {
        height: tile.height,
        containsStatus: status.left > tile.left && status.right < value.left &&
          status.top > tile.top && status.bottom < tile.bottom,
      }
    }))
    expect(geometry.map(tile => tile.height)).toEqual(rowHeights.get(width))
    expect(geometry.every(tile => tile.containsStatus)).toBe(true)
    expect(await page.locator('body').evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test('gives each player both cards once per round with a shared turn limit', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Pass & play' }).click()
  await page.getByRole('button', { name: '3', exact: true }).click()
  await page.getByRole('button', { name: 'Start game' }).click()

  const split = page.getByRole('button', { name: /^Split Build/ })
  const double = page.getByRole('button', { name: /^Double Load/ })
  const house = page.getByRole('button', { name: /^Map site A, House/ })
  await split.click()
  await expect(place(page, 10)).toHaveCount(0)
  await place(page, 3).click()
  await house.click()
  await expect(page.getByText('Site A · 3 bricks queued')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Player 1’s turn' })).toBeVisible()
  await expect(page.locator('.score.player-0')).toContainText('30 / 30 bricks')
  await expect(page.locator('.activity')).toBeEmpty()
  await page.getByRole('button', { name: 'Undo first site' }).click()
  await expect(page.getByText('Site A · 3 bricks queued')).toHaveCount(0)
  await place(page, 3).click()
  await house.click()
  await expect(place(page, 8)).toHaveCount(0)
  await place(page, 5).click()
  await expect(house).toBeDisabled()
  await expect(site(page, 'House')).toBeDisabled()
  await site(page, 'Workshop').click()
  await expect(page.getByRole('heading', { name: 'Player 1’s turn' })).toBeVisible()
  await expect(page.getByText('2 bricks left this turn')).toBeVisible()
  await expect(page.locator('.score.player-0')).toContainText('22 / 30 bricks')
  await expect(page.locator('.score.player-0 .score-bonus')).toHaveText('1/2 cards ready')
  await expect(split).toBeDisabled()
  await expect(split).toContainText('Used this round')
  await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()

  await double.click()
  await expect(place(page, 3)).toHaveCount(0)
  await place(page, 2).click()
  await site(page, 'Tower').click()
  await expect(page.getByRole('heading', { name: 'Player 2’s turn' })).toBeVisible()
  await expect(page.locator('.activity')).toContainText('Used Split Build and Double Load.')
  await expect(page.locator('.score.player-0')).toContainText('20 / 30 bricks')
  await expect(page.locator('.score.player-0 .score-bonus')).toHaveText('0/2 cards ready')
  await expect(split).toBeEnabled()
  await expect(double).toBeEnabled()

  await double.click()
  await place(page, 5).click()
  await expect(page.getByText('Place up to 10 bricks using 5 bricks from your supply.')).toBeVisible()
  await site(page, 'Tower').click()
  await expect(page.getByRole('heading', { name: 'Player 2’s turn' })).toBeVisible()
  await expect(double).toBeDisabled()
  await expect(split).toBeEnabled()
  await page.getByRole('button', { name: 'End turn' }).click()
  await expect(page.getByRole('heading', { name: 'Player 3’s turn' })).toBeVisible()
  await expect(page.locator('.activity')).toContainText('finished site C (tower). Used Double Load.')
  await expect(page.locator('.score.player-1')).toContainText('25 / 30 bricks')
  await expect(page.locator('.score.player-1 .score-bonus')).toHaveText('1/2 cards ready')
  await expect(split).toBeEnabled()
  await expect(double).toBeEnabled()
  await page.getByRole('button', { name: 'Skip turn' }).click()
  await expect(page.getByRole('heading', { name: 'Player 1’s turn' })).toBeVisible()
  await expect(page.getByText('Round 2 of 6')).toBeVisible()
  for (const score of await page.locator('.score-bonus').all()) await expect(score).toHaveText('2/2 cards ready')
  await expect(split).toBeEnabled()
  await expect(double).toBeEnabled()
})
