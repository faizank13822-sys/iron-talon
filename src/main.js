import '@fontsource/league-gothic/latin-400.css';
import '@fontsource/special-elite/latin-400.css';
import '@fontsource/old-standard-tt/latin-400.css';
import '@fontsource/old-standard-tt/latin-700.css';
import './ui/styles.css';
import { Game } from './core/game.js';

const game = new Game();
window.__game = game;           // handy for the automated tests
game.boot();
