// Tumbleworks bootstrap: wire the canvas, toolbar and challenge picker together,
// then start the loop. A ?shot=cover|build|collapse|vehicle query pre-builds a scene
// (and, for collapse, tips the tower) so screenshots show the game in action.

import { Tumbleworks } from './game.js';

const canvas = document.getElementById('game');
const ui = {
  toolButtons: [...document.querySelectorAll('[data-tool]')],
  heightValue: document.getElementById('height-value'),
  partsValue: document.getElementById('parts-value'),
  breaksValue: document.getElementById('breaks-value'),
  winBanner: document.getElementById('win-banner'),
};

const game = new Tumbleworks(canvas, ui);

for (const btn of ui.toolButtons) {
  btn.addEventListener('click', () => game.setTool(btn.dataset.tool));
}
document.getElementById('challenge').addEventListener('change', (e) => game.setChallenge(e.target.value));
document.getElementById('clear-btn').addEventListener('click', () => {
  game.clearWorld();
  if (game.challenge === 'demolition') game.setChallenge('demolition');
});
document.getElementById('sound-btn').addEventListener('click', (e) => {
  game.sounds.enabled = !game.sounds.enabled;
  e.target.textContent = game.sounds.enabled ? 'Sound: on' : 'Sound: off';
});

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.setupShot(shot);
} else {
  // Free play starts with a small demo tower so the first screen is never empty.
  game.setupShot('build');
}

// Screenshot scenes (cover/build/vehicle) are rendered frozen: one physics step
// to settle the stats, then a single render, so the tower is captured exactly
// as built instead of mid-collapse. The collapse scene runs the loop so the
// tower is caught falling.
if (shot && shot !== 'collapse') {
  game.update();
  game.render();
} else {
  game.loop();
}
