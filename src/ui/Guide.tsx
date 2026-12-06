import { ArrowRight, Layers3, MapPin, Split, Star, Truck, UserRound, Users } from 'lucide-react'
import { BRICK_BUDGET, BUILDINGS, DEFAULT_TURN_LIMIT, MAX_PLAYERS, MIN_PLAYERS, ROUNDS, SKIP_LIMIT } from '../game/engine'
import { BuildingArt } from './BuildingArt'
import { Dialog } from './Dialog'

export function Guide({ close }: { close: () => void }) {
  return <Dialog title="How to play" onClose={close} wide>
    <div className="guide-content" role="region" aria-label="Game rules" tabIndex={0}>
      <div className="guide-overview">
        <section className="guide-goal">
          <h3><Star size={22} aria-hidden="true" /> Place the last brick</h3>
          <p>Finish a building to earn all its stars. The player with the most stars after <strong>{ROUNDS} rounds</strong> wins. In each round, everyone gets one turn. If the top scores match, those players tie.</p>
        </section>
        <section className="guide-friends">
          <h3><Users size={20} aria-hidden="true" /> Play with friends</h3>
          <p>Open <strong>New game</strong> and pick <strong>Pass &amp; play</strong>. Choose <strong>{MIN_PLAYERS} to {MAX_PLAYERS} players</strong>, then press <strong>Start game</strong>. Everyone takes turns on the same device.</p>
        </section>
      </div>

      <section className="guide-turn">
        <h3>What to do on your turn</h3>
        <ol className="guide-steps" role="list">
          <li>
            <span className="guide-icon"><UserRound size={20} aria-hidden="true" /></span>
            <div><h4>Check whose turn it is</h4><p>Look for <strong>Current turn</strong> under a player’s name.</p></div>
          </li>
          <li>
            <span className="guide-icon"><Layers3 size={20} aria-hidden="true" /></span>
            <div><h4>Pick a number</h4><p>Under <strong>Choose bricks</strong>, choose how many to place.</p></div>
          </li>
          <li>
            <span className="guide-icon"><MapPin size={20} aria-hidden="true" /></span>
            <div><h4>Pick one building</h4><p>Tap its letter on the map or find the same letter under <strong>Building sites</strong>.</p></div>
          </li>
        </ol>
        <p>Everyone starts with <strong>{BRICK_BUDGET} bricks</strong> for the whole game. You can use up to <strong>{DEFAULT_TURN_LIMIT} per turn</strong> by default. Set a different limit in <strong>New game</strong>. You only spend the bricks that fit.</p>
      </section>

      <section className="guide-example">
        <div className="guide-example-art"><BuildingArt type="house" /></div>
        <div>
          <h3>Who gets the stars?</h3>
          <p>A House needs <strong>{BUILDINGS.house.bricks - BUILDINGS.house.foundation} more bricks</strong>. Mia adds three. On the next turn, Leo adds the last one.</p>
          <p className="guide-example-result"><Star size={16} aria-hidden="true" /> <strong>Leo gets both stars.</strong></p>
        </div>
      </section>

      <div className="guide-extra">
        <section>
          <h3>Skip or pass</h3>
          <p>Pick <strong>Skip turn</strong> to end your turn. You lose half the bricks in your supply, with the loss rounded up. You can skip up to {SKIP_LIMIT} times in a game.</p>
          <p>If you have no legal build, choose <strong>Pass turn</strong> to keep your bricks and skips.</p>
        </section>
        <section>
          <h3>When buildings close</h3>
          <p>Other sites of the same type cool down for one turn after you build. The next player can continue any site you worked on that still needs bricks.</p>
          <p>A finished building reopens empty after everyone, including the player who finished it, takes one more turn. Skips and passes count.</p>
        </section>
      </div>

      <section className="guide-bonuses">
        <h3>Bonus cards</h3>
        <p>Everyone shares one copy of each card. Each player can use one card for the whole game. Select it before you build.</p>
        <div className="guide-cards">
          <div>
            <span className="guide-icon"><Truck size={20} aria-hidden="true" /></span>
            <div><h4>Double Load</h4><p>Each brick you spend places up to two at one site. Choose 5 bricks to place up to 10.</p></div>
          </div>
          <div>
            <span className="guide-icon"><Split size={20} aria-hidden="true" /></span>
            <div><h4>Split Build</h4><p>Choose bricks and a site, then repeat for a second site. The two amounts share your turn limit.</p></div>
          </div>
        </div>
      </section>
    </div>
    <footer className="guide-footer"><button type="button" className="button primary" onClick={close}>Back to game <ArrowRight size={16} aria-hidden="true" /></button></footer>
  </Dialog>
}
