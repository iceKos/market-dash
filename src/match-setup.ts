import { CHARACTERS } from '../shared/characters.ts';
import { ARENAS } from '../shared/game.ts';
import { MATCH_STAGES, STAGE_SPIN_MS } from '../shared/match-setup.ts';
import type { SetupPhase, SetupSnapshot } from '../shared/match-setup.ts';

const stageIcons = ['☀', '☾', '🌸'];

export function createMatchSetup(root: HTMLElement, pick: (index: number) => void) {
  const title = root.querySelector<HTMLElement>('#setup-title')!;
  const stageName = root.querySelector<HTMLElement>('#setup-stage-name')!;
  const status = root.querySelector<HTMLElement>('#setup-status')!;
  const roster = root.querySelector<HTMLUListElement>('#setup-roster')!;
  const spin = root.querySelector<HTMLElement>('#stage-spin')!;
  const wheel = root.querySelector<HTMLElement>('#stage-wheel')!;
  const select = root.querySelector<HTMLElement>('#character-select')!;
  const grid = root.querySelector<HTMLElement>('#match-characters')!;
  const error = root.querySelector<HTMLElement>('#pick-error')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let snapshot: SetupSnapshot | undefined;
  let deadline = 0;
  let lastPhase: SetupPhase | undefined;
  let animation: Animation | undefined;

  MATCH_STAGES.forEach((stage, index) => {
    const label = document.createElement('div');
    label.className = 'wheel-label';
    label.style.setProperty('--angle', (index * 120 + 60) + 'deg');
    label.textContent = stageIcons[index] + ' ' + ARENAS[stage].name;
    wheel.append(label);
  });

  const cards = CHARACTERS.map((character, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'character-card';
    button.setAttribute('aria-pressed', 'false');
    const portrait = new Image(84, 84);
    portrait.alt = '';
    portrait.src = import.meta.env.BASE_URL + 'art/portraits/' + character.portrait + '.png';
    const name = document.createElement('span');
    name.className = 'character-name';
    name.textContent = character.name;
    const owner = document.createElement('span');
    owner.className = 'character-owner';
    button.append(portrait, name, owner);
    button.onclick = () => pick(index);
    grid.append(button);
    return { button, owner };
  });

  function clock() {
    if (root.hidden || snapshot?.phase !== 'selecting') return;
    const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
    const chosen = snapshot.players.filter(player => player.character !== null).length;
    const next = chosen + '/' + snapshot.players.length + ' selected · ' + seconds + 's';
    if (status.textContent !== next) status.textContent = next;
  }
  const clockTimer = window.setInterval(clock, 250);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) window.clearInterval(clockTimer);
  });

  return {
    show(next: SetupSnapshot, seat: number) {
      snapshot = next;
      deadline = performance.now() + next.remainingMs;
      root.hidden = false;
      const waiting = next.phase === 'waiting';
      const selecting = next.phase === 'selecting';
      roster.hidden = !waiting;
      spin.hidden = next.phase !== 'spinning';
      select.hidden = !selecting;
      stageName.hidden = !selecting;

      if (waiting) {
        title.textContent = 'Waiting for your party';
        status.textContent = next.players.filter(player => player.online).length + '/' + next.players.length + ' connected';
        roster.replaceChildren(...next.players.map(player => {
          const item = document.createElement('li');
          item.textContent = player.name + (player.online ? ' · Connected' : ' · Joining');
          return item;
        }));
      } else if (!selecting && next.stage) {
        title.textContent = 'Drawing a stage';
        status.textContent = 'One stage for this match';
        if (lastPhase !== 'spinning') {
          const angle = 1800 - (MATCH_STAGES.indexOf(next.stage) * 120 + 60);
          animation = wheel.animate([{transform:'rotate(0deg)'}, {transform:'rotate(' + angle + 'deg)'}], {
            duration: STAGE_SPIN_MS, easing: 'cubic-bezier(.14,.72,.16,1)', fill: 'both',
          });
          animation.currentTime = reducedMotion.matches ? STAGE_SPIN_MS : Math.max(0, STAGE_SPIN_MS - next.remainingMs);
        }
      } else if (selecting && next.stage) {
        title.textContent = 'Choose your character';
        stageName.textContent = ARENAS[next.stage].name;
        for (const [index, {button, owner}] of cards.entries()) {
          const player = next.players.find(candidate => candidate.character === index);
          const own = player?.seat === seat;
          button.disabled = Boolean(player && !own);
          button.setAttribute('aria-pressed', String(own));
          owner.textContent = own ? 'Your pick' : player ? player.name : 'Available';
        }
        error.textContent = '';
        clock();
      }
      lastPhase = next.phase;
    },
    error(message: string) {
      error.textContent = message;
    },
    cancel(message: string) {
      snapshot = undefined;
      lastPhase = undefined;
      animation?.cancel();
      spin.hidden = select.hidden = roster.hidden = stageName.hidden = true;
      title.textContent = 'Match cancelled';
      status.setAttribute('role','status');
      status.textContent = message;
      root.hidden = false;
    },
    close() {
      root.hidden = true;
      lastPhase = undefined;
      snapshot = undefined;
      animation?.cancel();
    },
  };
}
