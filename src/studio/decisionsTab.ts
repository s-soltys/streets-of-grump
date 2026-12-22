import { DECISIONS, DECISION_GROUPS, type Decision, type DecisionGroup } from './decisions';

const STORAGE_KEY = 'streets-of-grump-owner-decisions-v1';

interface Answer {
  choice?: string;
  note?: string;
}

type Answers = Record<string, Answer>;

function loadAnswers(): Answers {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as unknown;
    return saved && typeof saved === 'object' ? (saved as Answers) : {};
  } catch {
    return {};
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text: string, onClick: () => void, className = 'studio-btn'): HTMLButtonElement {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export function initDecisionsTab(): void {
  const root = document.getElementById('decisions-root');
  const badge = document.getElementById('tab-decisions-badge');
  if (!root || !badge) return;

  const answers = loadAnswers();
  const chosen = (d: Decision) => d.options.find((o) => o.id === answers[d.id]?.choice);
  const refreshers: Array<() => void> = [];

  const save = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
    } catch {
      // Private windows refuse. The answers still live until the page closes.
    }
    for (const refresh of refreshers) refresh();
  };

  const summary = (): string => {
    const lines = ['Streets of Grump: my decisions', ''];
    for (const d of DECISIONS) {
      const option = chosen(d);
      const note = answers[d.id]?.note?.trim();
      if (!option && !note) continue;
      lines.push(`- ${d.id}: ${option ? `${option.label} (${option.id})` : 'no choice yet'}${note ? `. Note: ${note}` : ''}`);
    }
    if (lines.length === 2) lines.push('Nothing decided yet.');
    return lines.join('\n');
  };

  // ------------------------------------------------------------ head
  const count = el('strong');
  const result = el('textarea', 'decisions-result');
  result.readOnly = true;
  result.rows = 8;
  result.setAttribute('aria-label', 'My decisions as text');
  const copied = el('span', 'toolbar-hint');
  copied.setAttribute('role', 'status');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary());
      copied.textContent = 'Copied. Paste it into the chat.';
    } catch {
      result.closest('details')!.open = true;
      result.select();
      copied.textContent = 'Copy the selected text below.';
    }
  };

  const head = el('div', 'decisions-head');
  const intro = el(
    'p',
    '',
    'Everything from the review that changes how the game plays, looks or sounds waits here for you. Pick an answer per card, add a note if you like, then copy the result into the chat. Answers stay in this browser.'
  );
  const actions = el('div', 'controls-row');
  actions.append(
    count,
    button('COPY MY DECISIONS', () => void copy(), 'studio-btn studio-btn--primary'),
    button('TAKE THE RECOMMENDED ONES FOR ALL OPEN CARDS', () => {
      for (const d of DECISIONS) {
        if (!chosen(d)) answers[d.id] = { ...answers[d.id], choice: d.options.find((o) => o.recommended)!.id };
      }
      save();
    }),
    copied
  );
  const asText = el('details', 'decisions-text');
  asText.append(el('summary', '', 'Show the result as text'), result);
  head.append(intro, actions, asText);
  root.append(head);

  refreshers.push(() => {
    const open = DECISIONS.filter((d) => !chosen(d)).length;
    count.textContent = `${DECISIONS.length - open} of ${DECISIONS.length} decided`;
    badge.textContent = String(open);
    badge.hidden = open === 0;
    result.value = summary();
    copied.textContent = '';
  });

  // ------------------------------------------------------------ cards
  const card = (d: Decision): HTMLElement => {
    const box = el('article', 'decision-card');
    box.id = `decision-${d.id}`;
    const title = el('h3', '', d.title);
    title.id = `${box.id}-title`;
    box.append(title, el('p', 'decision-now', d.now));

    if (d.picture) {
      const figure = el('figure', 'decision-picture');
      const img = el('img');
      Object.assign(img, { src: d.picture.src, alt: d.picture.alt, loading: 'lazy' });
      img.classList.toggle('is-crisp', Boolean(d.picture.crisp));
      const full = el('a');
      Object.assign(full, { href: d.picture.src, target: '_blank', rel: 'noopener' });
      full.append(img);
      figure.append(full, el('figcaption', '', d.picture.caption));
      box.append(figure);
    }

    const list = el('fieldset', 'decision-options');
    list.setAttribute('aria-labelledby', title.id);
    for (const option of d.options) {
      const label = el('label', 'decision-option');
      const radio = el('input');
      Object.assign(radio, { type: 'radio', name: box.id, value: option.id });
      radio.addEventListener('change', () => {
        answers[d.id] = { ...answers[d.id], choice: option.id };
        save();
      });
      const words = el('span');
      words.append(el('b', '', option.label));
      if (option.recommended) words.append(el('span', 'decision-pick', 'RECOMMENDED'));
      words.append(el('span', 'decision-text', option.text));
      label.append(radio, words);
      list.append(label);
      refreshers.push(() => {
        radio.checked = chosen(d) === option;
        label.classList.toggle('is-chosen', radio.checked);
      });
    }
    refreshers.push(() => box.classList.toggle('is-decided', Boolean(chosen(d))));

    const why = el('p', 'decision-why');
    why.append(el('b', '', 'Why the recommended one: '), d.why);

    const note = el('input', 'decision-note');
    Object.assign(note, { type: 'text', placeholder: 'Your note (optional)', value: answers[d.id]?.note ?? '' });
    note.setAttribute('aria-label', `Note about: ${d.title}`);
    note.addEventListener('input', () => {
      answers[d.id] = { ...answers[d.id], note: note.value };
      save();
    });

    const foot = el('div', 'decision-foot');
    foot.append(el('span', '', `Size ${d.size}`), el('code', '', d.files));
    if (d.tryIt) {
      const link = el('a', '', 'OPEN IN THE GAME');
      Object.assign(link, { href: `../${d.tryIt}`, target: '_blank', rel: 'noopener' });
      foot.append(link);
    }
    foot.append(
      button('CLEAR', () => {
        delete answers[d.id];
        note.value = '';
        save();
      }, 'decision-clear')
    );
    box.append(list, why, note, foot);
    return box;
  };

  for (const group of Object.keys(DECISION_GROUPS) as DecisionGroup[]) {
    const heading = el('h2', 'decisions-group', DECISION_GROUPS[group]);
    const grid = el('div', 'decisions-grid');
    grid.append(...DECISIONS.filter((d) => d.group === group).map(card));
    root.append(heading, grid);
  }

  for (const refresh of refreshers) refresh();
}
