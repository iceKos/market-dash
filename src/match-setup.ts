import { STAGE_ART, artUrl } from './art.ts';
import { CHARACTERS } from '../shared/characters.ts';
import { ARENAS } from '../shared/game.ts';
import { MATCH_STAGES, STAGE_REVEAL_CUE_MS, STAGE_REVEAL_MS } from '../shared/match-setup.ts';
import type { SetupPhase, SetupSnapshot } from '../shared/match-setup.ts';
import type { StageId } from '../shared/game.ts';

function stagePreview(stage: StageId) {
  return artUrl(STAGE_ART[stage].preview);
}

export function createMatchSetup(root: HTMLElement, pick: (index: number) => void, playReveal: () => void) {
  const title = root.querySelector<HTMLElement>('#setup-title')!;
  const selectedStage = root.querySelector<HTMLElement>('#setup-stage')!;
  const selectedPreview = root.querySelector<HTMLImageElement>('#setup-stage-preview')!;
  const stageName = root.querySelector<HTMLElement>('#setup-stage-name')!;
  const status = root.querySelector<HTMLElement>('#setup-status')!;
  const roster = root.querySelector<HTMLUListElement>('#setup-roster')!;
  const reveal = root.querySelector<HTMLElement>('#stage-reveal')!;
  const revealArt = reveal.querySelector<HTMLImageElement>('#stage-reveal-art')!;
  const revealName = reveal.querySelector<HTMLElement>('#stage-reveal-name')!;
  const revealPanel = reveal.querySelector<HTMLElement>('.stage-reveal-panel')!;
  const revealLight = reveal.querySelector<HTMLElement>('.stage-reveal-light')!;
  const revealCaption = reveal.querySelector<HTMLElement>('.stage-reveal-caption')!;
  const select = root.querySelector<HTMLElement>('#character-select')!;
  const grid = root.querySelector<HTMLElement>('#match-characters')!;
  const error = root.querySelector<HTMLElement>('#pick-error')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let snapshot: SetupSnapshot | undefined;
  let deadline = 0;
  let lastPhase: SetupPhase | undefined;
  let animations: Animation[] = [];
  let revealTimer: number | undefined;
  // Warm the same images used in character select while the party assembles.
  const previews = MATCH_STAGES.map(stage => {
    const image = new Image();
    image.src = stagePreview(stage);
    return image;
  });

  function stopReveal() {
    window.clearTimeout(revealTimer);
    animations.forEach(animation => animation.cancel());
    animations = [];
  }

  function openReveal(stage: StageId, remainingMs: number) {
    stopReveal();
    const elapsed = Math.max(0, STAGE_REVEAL_MS - remainingMs);
    const duration = STAGE_REVEAL_MS;
    const cue = STAGE_REVEAL_CUE_MS / duration;
    const name = ARENAS[stage].name;
    reveal.dataset.stage = stage;
    revealArt.src = previews[MATCH_STAGES.indexOf(stage)].src;
    revealName.textContent = name;
    function showDestination(withSound: boolean) {
      title.textContent = 'Next stop: ' + name;
      if (withSound) playReveal();
    }
    if (reducedMotion.matches || elapsed >= STAGE_REVEAL_CUE_MS) {
      showDestination(elapsed <= STAGE_REVEAL_CUE_MS + 150 && remainingMs > 0);
    } else {
      revealTimer = window.setTimeout(() => showDestination(true), STAGE_REVEAL_CUE_MS - elapsed);
    }
    if (reducedMotion.matches) return;

    function animate(element: HTMLElement, keyframes: Keyframe[]) {
      const animation = element.animate(keyframes, { duration, fill: 'both' });
      animation.currentTime = elapsed;
      animations.push(animation);
    }
    animate(revealPanel, [
      { clipPath: 'inset(0 100% 0 0)', opacity: 1, offset: 0 },
      { clipPath: 'inset(0 100% 0 0)', opacity: 1, offset: cue, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { clipPath: 'inset(0)', opacity: 1, offset: .29 },
      { clipPath: 'inset(0)', opacity: 1, offset: .91 },
      { clipPath: 'inset(0)', opacity: .46, offset: 1 },
    ]);
    animate(revealArt, [{ transform: 'scale(1)' }, { transform: 'scale(1.055)' }]);
    animate(revealCaption, [
      { opacity: 0, transform: 'translateY(12px)', offset: 0 },
      { opacity: 0, transform: 'translateY(12px)', offset: .23, easing: 'ease-out' },
      { opacity: 1, transform: 'translateY(0)', offset: .37 },
      { opacity: 1, transform: 'translateY(0)', offset: 1 },
    ]);
    animate(revealLight, [
      { opacity: 0, transform: 'rotate(-6deg)' },
      { opacity: .36, transform: 'rotate(2deg)', offset: .5 },
      { opacity: .16, transform: 'rotate(-2deg)' },
    ]);
  }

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
      const revealing = next.phase === 'spinning' && next.stage !== null;
      reveal.hidden = !revealing;
      root.classList.toggle('revealing-stage', revealing);
      if (!revealing && lastPhase === 'spinning') stopReveal();
      select.hidden = !selecting;
      selectedStage.hidden = !selecting;

      if (waiting) {
        title.textContent = 'Waiting for your party';
        status.textContent = next.players.filter(player => player.online).length + '/' + next.players.length + ' connected';
        roster.replaceChildren(...next.players.map(player => {
          const item = document.createElement('li');
          item.textContent = player.name + (player.online ? ' · Connected' : ' · Joining');
          return item;
        }));
      } else if (revealing && next.stage) {
        if (lastPhase !== 'spinning') {
          title.textContent = 'Selecting a map…';
          status.textContent = '';
          openReveal(next.stage, next.remainingMs);
        }
      } else if (selecting && next.stage) {
        title.textContent = 'Choose your character';
        const preview = stagePreview(next.stage);
        if (selectedPreview.getAttribute('src') !== preview) selectedPreview.src = preview;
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
      stopReveal();
      root.classList.remove('revealing-stage');
      reveal.hidden = select.hidden = roster.hidden = selectedStage.hidden = true;
      title.textContent = 'Match cancelled';
      status.setAttribute('role','status');
      status.textContent = message;
      root.hidden = false;
    },
    close() {
      root.hidden = true;
      lastPhase = undefined;
      snapshot = undefined;
      stopReveal();
      root.classList.remove('revealing-stage');
    },
  };
}
