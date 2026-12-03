import { ArrowRight, Layers3, MapPin, ShoppingCart, Star, Truck, UserRound, Users } from 'lucide-react'
import { BRICK_BUDGET, BUILDINGS, DEFAULT_STARTING_BRICKS, MAX_PLAYERS, MIN_PLAYERS, ROUNDS, SKIP_LIMIT, TURN_LIMIT } from '../game/engine'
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
            <div><h4>Pick one building</h4><p>Tap its number on the map or find it under <strong>Building sites</strong>.</p></div>
          </li>
        </ol>
        <p>You start with <strong>{BRICK_BUDGET} bricks</strong> for the whole game. With the usual settings, you can place up to <strong>{DEFAULT_STARTING_BRICKS}</strong> on your first turn and up to <strong>{TURN_LIMIT}</strong> on later turns. You only spend the bricks that fit.</p>
      </section>

      <section className="guide-example">
        <div className="guide-example-art"><BuildingArt type="house" /></div>
        <div>
          <h3>Who gets the stars?</h3>
          <p>A House needs <strong>2 more bricks</strong>. Mia adds one. On the next turn, Leo adds the last one.</p>
          <p className="guide-example-result"><Star size={16} aria-hidden="true" /> <strong>Leo gets both stars.</strong></p>
        </div>
      </section>

      <div className="guide-extra">
        <section>
          <h3>Skip or pass</h3>
          <p>Pick <strong>Skip turn</strong> to end your turn and save your bricks. You can skip up to {SKIP_LIMIT} times in a game.</p>
          <p>If you can’t build, choose <strong>Pass turn</strong>. It doesn’t use up a skip.</p>
        </section>
        <section>
          <h3>When buildings close</h3>
          <p>After you build on a House, the next player can’t build on any other House that turn. They can still build on yours if it needs bricks. This works for every kind of building.</p>
          <p>A finished building reopens empty after everyone, including the player who finished it, takes one more turn. Skips and passes count.</p>
        </section>
      </div>

      <section className="guide-bonuses">
        <h3>Bonus cards</h3>
        <p>You can pick one card before you build. Each card works once per game.</p>
        <div className="guide-cards">
          <div>
            <span className="guide-icon"><Truck size={20} aria-hidden="true" /></span>
            <div><h4>Double Load</h4><p>Double how many bricks you can place this turn. They come from your own pile.</p></div>
          </div>
          <div>
            <span className="guide-icon"><ShoppingCart size={20} aria-hidden="true" /></span>
            <div><h4>Brick Cart</h4><p>Place up to 2 extra bricks this turn. The first 2 bricks you place are free, even if your pile is empty.</p></div>
          </div>
        </div>
      </section>
    </div>
    <footer className="guide-footer"><button type="button" className="button primary" onClick={close}>Back to game <ArrowRight size={16} aria-hidden="true" /></button></footer>
  </Dialog>
}
