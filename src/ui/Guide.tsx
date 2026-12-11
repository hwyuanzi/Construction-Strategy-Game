import { ArrowRight, Split, Star, Truck } from 'lucide-react'
import { BRICK_BUDGET, BUILDINGS, DEFAULT_TURN_LIMIT, MAX_PLAYERS, MIN_PLAYERS, ROUNDS, SKIP_LIMIT } from '../game/engine'
import { BuildingArt } from './BuildingArt'
import { Dialog } from './Dialog'

export function Guide({ close }: { close: () => void }) {
  const houseBricks = BUILDINGS.house.bricks - BUILDINGS.house.foundation

  return <Dialog title="How to play" onClose={close} wide>
    <div className="guide-content" role="region" aria-label="Game rules" tabIndex={0}>
      <div className="guide-intro">
        <section className="guide-goal">
          <h3>Place the last brick.</h3>
          <p>Finish a building to claim all its stars. Everyone takes one turn per round. After <strong>{ROUNDS} rounds</strong>, the highest score wins. Players who share the top score tie.</p>
        </section>
        <section className="guide-friends">
          <h3>Play with friends</h3>
          <p>Share one device. In <strong>New game</strong>, pick <strong>Pass &amp; play</strong>. Choose {MIN_PLAYERS} to {MAX_PLAYERS} players, then select <strong>Start game</strong>.</p>
        </section>
      </div>

      <section className="guide-turn">
        <h3>Taking a turn</h3>
        <p>Look for <strong>Current turn</strong> on the scoreboard. Each player starts with <strong>{BRICK_BUDGET} bricks</strong> for the game.</p>
        <ol className="guide-steps" role="list">
          <li>
            <span className="guide-step-number" aria-hidden="true">1</span>
            <div><h4>Choose your bricks</h4><p>You can use up to {DEFAULT_TURN_LIMIT} per turn by default. Change the limit in <strong>New game</strong>.</p></div>
          </li>
          <li>
            <span className="guide-step-number" aria-hidden="true">2</span>
            <div><h4>Pick a building site</h4><p>Tap its letter on the map or in <strong>Building sites</strong>. You spend only the bricks that fit.</p></div>
          </li>
        </ol>
      </section>

      <section className="guide-example">
        <div className="guide-example-art" aria-hidden="true">
          <BuildingArt type="house" />
          <span className="example-bricks">{Array.from({ length: houseBricks }, (_, brick) => <i key={brick} />)}</span>
        </div>
        <div>
          <h3>The last brick wins the stars</h3>
          <p>A House needs {houseBricks} more bricks. Mia adds {houseBricks - 1}, then Leo places the last one on the next turn.</p>
          <p className="guide-example-result"><Star size={16} aria-hidden="true" /> <strong>Leo gets both stars.</strong></p>
        </div>
      </section>

      <div className="guide-extra">
        <section>
          <h3>When a site closes</h3>
          <p>When you build, other sites of the same type close for one turn. Unfinished sites you worked on stay open.</p>
          <p>A finished site reopens empty once every player has taken another turn. Skips and passes count.</p>
        </section>
        <section>
          <h3>Skips and passes</h3>
          <p><strong>Skip turn</strong> costs half your remaining bricks, rounded up. You can skip up to {SKIP_LIMIT} times per game.</p>
          <p>If you have no legal build, use <strong>Pass turn</strong> to keep your bricks and skips.</p>
        </section>
      </div>

      <section className="guide-bonuses">
        <h3>Bonus cards</h3>
        <p>Each player gets one of each card every round. Pick a card before you build. Then use the other card with your remaining bricks for that turn, or choose <strong>End turn</strong>.</p>
        <dl className="guide-cards">
          <div>
            <dt><Truck size={18} aria-hidden="true" /> Double Load</dt>
            <dd>Double the bricks placed at one site. Spend 5 to place up to 10, depending on what fits.</dd>
          </div>
          <div>
            <dt><Split size={18} aria-hidden="true" /> Split Build</dt>
            <dd>Pick bricks and a site twice, using two different sites. The two amounts share your turn limit.</dd>
          </div>
        </dl>
      </section>
    </div>
    <footer className="guide-footer"><button type="button" className="button primary" onClick={close}>Back to game <ArrowRight size={16} aria-hidden="true" /></button></footer>
  </Dialog>
}
