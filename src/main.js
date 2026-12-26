import '@fontsource/league-gothic/latin-400.css';
import '@fontsource/special-elite/latin-400.css';
import '@fontsource/old-standard-tt/latin-400.css';
import '@fontsource/old-standard-tt/latin-700.css';
import './ui/styles.css';
import { Game } from './core/game.js';

const game = new Game();
window.__game = game;           // handy for the automated tests
game.boot();

// Save the whole game for offline play. Only in the built version.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
