import { Game } from './core/game.js';
import './ui/styles.css';

const game = new Game();
window.__game = game;
game.boot();
