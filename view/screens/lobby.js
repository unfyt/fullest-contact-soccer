// What the lobby says: who's in which seat, and what you're waiting for. What its buttons do is in friends.js.
import { $, app, sim } from '../base/setup.js';
import { dressAll } from './pages.js';
import { NEXT_MATCH_IN, prizeText, results } from './results.js';

// Side by side: the blue seats are 0 and 1, the yellow ones 2 and 3
const ORDER = [0, 2, 1, 3];
const seatButton = (seat) => {
  const isBlue = seat < 2;
  return `<button data-i="${seat}" class="${isBlue ? 'b' : 'y'}"><b></b><small>${isBlue ? 'Blue' : 'Yellow'}</small></button>`;
};
$('seats').innerHTML = ORDER.map(seatButton).join('');

// title: only when a match has just ended
export function drawLobby(title) {
  if (!app.net) {
    return;
  }
  const { isOpen } = app.net;
  const isHost = app.net.role === 'host' && !isOpen; // with strangers, nobody's in charge
  const isOver = !!results.overAt;
  for (const button of $('seats').children) {
    drawSeat(button, isOver);
  }
  if (!app.lineup) {
    dressAll();
  }
  if (title) {
    $('lobbyTitle').textContent = title;
  } else if (!isOver) {
    $('lobbyTitle').textContent = 'Match ' + app.net.code;
  }
  $('lobbyMsg').textContent = message(isHost, isOver);
  $('lobby').classList.toggle('open', isOpen);
  $('startNet').disabled = !isHost;
  $('startNet').textContent = startLabel(isHost, isOver);
}

function drawSeat(button, isOver) {
  const seat = +button.dataset.i;
  const peer = app.net.seats[seat]; // who's in it. Nobody means a bot
  const isYou = !!peer && peer === app.net.me;
  let name = 'Bot';
  if (isYou) {
    name = 'You';
  } else if (peer) {
    name = app.net.names[seat] || 'Player';
  }
  button.firstChild.textContent = name;
  button.classList.toggle('you', isYou);
  button.classList.toggle('bot', !peer);
  button.disabled = !!peer || isOver;
}

function message(isHost, isOver) {
  if (app.net.waiting) {
    return 'Waiting for the host. Check the code if this takes a while.';
  }
  if (isOver) {
    return `${Math.max(...sim.rounds)} rounds to ${Math.min(...sim.rounds)}. ${prizeText()}`;
  }
  return isHost
    ? 'Send friends the link. Tap an empty spot to switch. Bots fill the rest, and friends can join mid-match.'
    : 'Tap an empty spot to switch. The host starts the match.';
}

function startLabel(isHost, isOver) {
  if (app.net.isOpen) {
    const secondsLeft = NEXT_MATCH_IN - (performance.now() - results.overAt) / 1000;
    return secondsLeft > 0 ? 'Next match in ' + Math.ceil(secondsLeft) : 'Starting';
  }
  if (isHost) {
    return isOver ? 'Rematch' : 'Kick off';
  }
  return isOver ? 'Waiting for a rematch' : 'Waiting for the host';
}
