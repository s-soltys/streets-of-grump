import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';
import './feedback.css';
import { readGameState, watchErrors, type GameState } from './gameState';
import { clearNotes, deleteNote, loadNotes, saveNote, TAGS, type Note, type Pin, type Tag } from './notes';
import { drawPins, fromFile, grabFrame } from './picture';

const HIDDEN_KEY = 'streets-of-grump-feedback-hidden';

/**
 * Floating feedback button. A note records where the player is in the game,
 * can carry one marked-up screenshot, and all notes go out as one JSON: copied or as a file.
 *
 * The dialog pauses the game through CabinetPause. The ` key opens it anywhere,
 * also in full screen or after the button was hidden with x.
 *
 * Mount before wireCabinetPause: that one stops key events inside dialogs.
 */
export function mountFeedback(game: Phaser.Game): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  watchErrors(signal);

  const launch = document.createElement('div');
  launch.className = 'fb-launch';
  launch.innerHTML = `
    <button type="button" class="arcade-btn arcade-btn--accent" id="btn-feedback" title="Give feedback (\` key)">
      <span aria-hidden="true">&#128172;</span><span class="fb-label"> FEEDBACK</span><span class="fb-count"></span>
    </button>
    <button type="button" class="arcade-btn" id="btn-feedback-hide" aria-label="Hide the feedback button" title="Hide. The \` key still opens feedback.">&#215;</button>`;

  const dialog = document.createElement('dialog');
  dialog.id = 'feedback-dialog';
  dialog.setAttribute('aria-label', 'Feedback');
  dialog.innerHTML = `
    <div class="fb-panel" data-view="new">
      <div class="fb-row">
        <p class="fb-where fb-grow"></p>
        <button type="button" class="arcade-btn" data-do="list"></button>
        <button type="button" class="arcade-btn" data-do="close" aria-label="Close">&#215;</button>
      </div>
      <div class="fb-tags" role="radiogroup" aria-label="Kind of feedback">
        ${TAGS.map((t) => `<label><input type="radio" name="fb-tag" value="${t}">${t.toUpperCase()}</label>`).join('')}
      </div>
      <textarea aria-label="Your note" placeholder="What should change here?"></textarea>
      <div class="fb-shot" hidden></div>
      <p class="fb-hint" hidden>Click the picture to mark a spot.</p>
      <div class="fb-row">
        <button type="button" class="arcade-btn" data-do="shot"></button>
        <button type="button" class="arcade-btn arcade-btn--accent" data-do="save">SAVE</button>
      </div>
    </div>
    <div class="fb-panel" data-view="list" hidden>
      <div class="fb-row">
        <button type="button" class="arcade-btn" data-do="new">BACK</button>
        <span class="fb-grow"></span>
        <button type="button" class="arcade-btn" data-do="close" aria-label="Close">&#215;</button>
      </div>
      <ul class="fb-list"></ul>
      <div class="fb-row">
        <button type="button" class="arcade-btn" data-do="clear">DELETE ALL</button>
        <button type="button" class="arcade-btn" data-do="export">EXPORT JSON</button>
        <button type="button" class="arcade-btn arcade-btn--accent" data-do="copy">COPY JSON</button>
      </div>
    </div>`;
  document.body.append(launch, dialog);

  const find = <T extends HTMLElement>(selector: string): T => dialog.querySelector<T>(selector)!;
  const views = { new: find('[data-view="new"]'), list: find('[data-view="list"]') };
  const where = find('.fb-where');
  const text = find<HTMLTextAreaElement>('textarea');
  const shot = find('.fb-shot');
  const list = find('.fb-list');
  const count = launch.querySelector<HTMLElement>('.fb-count')!;

  let notes: Note[] = [];
  let state: GameState | null = null;
  let image: string | null = null;
  let pins: Pin[] = [];

  function setHidden(hidden: boolean): void {
    launch.hidden = hidden;
    try {
      if (hidden) localStorage.setItem(HIDDEN_KEY, '1');
      else localStorage.removeItem(HIDDEN_KEY);
    } catch { /* storage is optional */ }
  }

  function show(view: keyof typeof views): void {
    views.new.hidden = view !== 'new';
    views.list.hidden = view !== 'list';
    count.textContent = notes.length ? String(notes.length) : '';
    find('[data-do="list"]').hidden = !notes.length;
    find('[data-do="list"]').textContent = `NOTES ${notes.length}`;
    if (view === 'new') {
      drawShot();
      text.focus();
    } else {
      drawList();
    }
  }

  function drawShot(): void {
    shot.replaceChildren();
    shot.hidden = !image;
    find('.fb-hint').hidden = !image;
    find('[data-do="shot"]').textContent = image ? 'REMOVE PICTURE' : 'ADD SCREENSHOT';
    if (!image) return;
    const img = new Image();
    img.alt = 'Screenshot';
    img.src = image;
    shot.append(img);
    pins.forEach((pin, i) => {
      const dot = document.createElement('b');
      dot.textContent = String(i + 1);
      dot.style.left = `${(pin.at[0] / GAME_WIDTH) * 100}cqw`;
      dot.style.top = `${(pin.at[1] / GAME_WIDTH) * 100}cqw`;
      shot.append(dot);
    });
  }

  function drawList(): void {
    list.replaceChildren(...[...notes].reverse().map((note) => {
      const li = document.createElement('li');
      const pic = note.image ? new Image() : document.createElement('span');
      if (pic instanceof HTMLImageElement) {
        pic.src = note.image!;
        pic.alt = '';
      }
      const body = document.createElement('div');
      const head = document.createElement('p');
      head.className = 'fb-where';
      head.textContent = `${note.tag.toUpperCase()} / ${note.state.summary}`;
      const words = document.createElement('p');
      words.textContent = note.text;
      body.append(head, words);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'arcade-btn';
      remove.dataset.do = 'remove';
      remove.dataset.id = note.id;
      remove.setAttribute('aria-label', 'Delete this note');
      remove.textContent = '\u00d7';
      li.append(pic, body, remove);
      return li;
    }));
  }

  function open(): void {
    if (dialog.open || document.querySelector('dialog[open]')) return;
    // Read the state first: opening the dialog pauses the game.
    state = readGameState(game);
    where.textContent = state.summary;
    image = null;
    pins = [];
    dialog.showModal();
    show('new');
  }

  async function save(): Promise<void> {
    const words = text.value.trim();
    if (!state || (!words && !image)) {
      text.focus();
      return;
    }
    const tag = (find<HTMLInputElement>('input[name="fb-tag"]:checked').value) as Tag;
    const note: Note = {
      id: Date.now().toString(36),
      createdAt: new Date().toISOString(),
      tag,
      text: words,
      state,
      ...(pins.length ? { pins } : {}),
      ...(image ? { image } : {})
    };
    notes.push(note);
    text.value = '';
    count.textContent = String(notes.length);
    dialog.close();
    await saveNote(note);
  }

  async function notesJson(): Promise<string> {
    const out = await Promise.all(notes.map(async (n) => (
      n.image ? { ...n, image: await drawPins(n.image, n.pins ?? [], GAME_WIDTH) } : n
    )));
    // No indentation: with pictures inside nobody reads it raw, and it stays small.
    return JSON.stringify({ game: 'Streets of Grump', exportedAt: new Date().toISOString(), notes: out });
  }

  async function copyNotes(): Promise<void> {
    const button = find('[data-do="copy"]');
    try {
      // Safari only allows this straight from the click, so hand over the promise instead of waiting for it.
      const blob = notesJson().then((json) => new Blob([json], { type: 'text/plain' }));
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
      button.textContent = 'COPIED!';
    } catch {
      button.textContent = 'COPY FAILED';
    }
    window.setTimeout(() => { button.textContent = 'COPY JSON'; }, 1800);
  }

  async function exportNotes(): Promise<void> {
    const url = URL.createObjectURL(new Blob([await notesJson()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `streets-of-grump-feedback-${new Date().toLocaleString('sv').slice(0, 16).replace(/[-:]/g, '').replace(' ', '-')}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function nearestActor(x: number, y: number): string | undefined {
    let best: string | undefined;
    let bestDist = 70;
    for (const actor of state?.actors ?? []) {
      // `at` is the feet. People click on the body.
      const dist = Math.hypot(actor.at[0] - x, actor.at[1] - 45 - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = actor.who;
      }
    }
    return best;
  }

  dialog.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
      return;
    }
    const action = target.closest<HTMLElement>('[data-do]')?.dataset.do;
    if (action === 'close') dialog.close();
    else if (action === 'list') show('list');
    else if (action === 'new') show('new');
    else if (action === 'save') void save();
    else if (action === 'export') void exportNotes();
    else if (action === 'copy') void copyNotes();
    else if (action === 'shot') {
      image = image ? null : grabFrame(game);
      pins = [];
      drawShot();
    } else if (action === 'remove') {
      const id = target.closest<HTMLElement>('[data-id]')!.dataset.id!;
      notes = notes.filter((n) => n.id !== id);
      void deleteNote(id);
      show(notes.length ? 'list' : 'new');
    } else if (action === 'clear' && window.confirm(`Delete all ${notes.length} notes?`)) {
      notes = [];
      void clearNotes();
      show('new');
    }
  }, { signal });

  shot.addEventListener('click', (e) => {
    const r = shot.getBoundingClientRect();
    const k = GAME_WIDTH / r.width;
    const at: [number, number] = [Math.round((e.clientX - r.left) * k), Math.round((e.clientY - r.top) * k)];
    const near = nearestActor(at[0], at[1]);
    pins.push({ at, ...(near ? { near } : {}) });
    drawShot();
    text.focus();
  }, { signal });

  dialog.addEventListener('paste', (e) => {
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    void fromFile(file).then((url) => {
      image = url;
      pins = [];
      drawShot();
    });
  }, { signal });

  window.addEventListener('keydown', (e) => {
    if (dialog.open && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void save();
    } else if (e.code === 'Backquote' && !dialog.open && !e.repeat) {
      e.preventDefault();
      open();
    }
  }, { capture: true, signal });

  launch.querySelector('#btn-feedback')!.addEventListener('click', open, { signal });
  launch.querySelector('#btn-feedback-hide')!.addEventListener('click', () => setHidden(true), { signal });

  find<HTMLInputElement>('input[value="tweak"]').checked = true;
  try {
    const wanted = new URLSearchParams(window.location.search).has('feedback');
    setHidden(!wanted && localStorage.getItem(HIDDEN_KEY) === '1');
  } catch { /* storage is optional */ }
  void loadNotes().then((saved) => {
    notes = [...saved, ...notes];
    count.textContent = notes.length ? String(notes.length) : '';
  });

  return () => {
    controller.abort();
    launch.remove();
    dialog.remove();
  };
}
