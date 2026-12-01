// The HUD is a DOM overlay above the canvas: sharp text, real font files and
// crisp SVG icons. The game pushes state in; nothing here touches the
// simulation. Every panel is plain DOM so it stays legible at any resolution.

import { RECIPES, SHRINE_COST, costChips } from './crafting.js';

const ITEM_LABEL = { ember: 'Ember', glowcap: 'Glowcap', moonwood: 'Moonwood', resin: 'Resin' };

export class Hud {
  constructor() {
    this.q = (id) => document.getElementById(id);
    this.healthFill = this.q('health-fill');
    this.hungerFill = this.q('hunger-fill');
    this.lanternFill = this.q('lantern-fill');
    this.healthValue = this.q('health-value');
    this.hungerValue = this.q('hunger-value');
    this.lanternValue = this.q('lantern-value');
    this.shrineCount = this.q('shrine-count');
    this.nightfall = this.q('nightfall');
    this.timeLabel = this.q('time-label');
    this.threat = this.q('threat');
    this.prompt = this.q('prompt');
    this.promptText = this.prompt.querySelector('.prompt-text');
    this.promptNote = this.q('prompt-note');
    this.promptFill = this.q('prompt-fill');
    this.promptKey = this.prompt.querySelector('.key');
    this.toastEl = this.q('toast');
    this.objectiveSub = this.q('objective-sub');
    this.objectiveTitle = this.q('objective-title');
    this.phaseEl = this.q('location-phase');
    this.ritual = this.q('ritual');
    this.ritualFill = this.q('ritual-fill');
    this.flashEl = this.q('flash');
    this.vignette = this.q('vignette');
    this.buildRows = [...document.querySelectorAll('.build-row')];
    this.pips = [...document.querySelectorAll('#shrine-pips i')];
    this.titleScreen = this.q('title-screen');
    this.endScreen = this.q('end-screen');
    this.pauseScreen = this.q('pause-screen');
    this.endTitle = this.q('end-title');
    this.endKicker = this.q('end-kicker');
    this.endBody = this.q('end-body');
    this.endStats = this.q('end-stats');
    this.toastQueue = [];
    this.toastTimer = 0;
    this.promptTimer = 0;
    this.last = {};
    this.promptSignature = '';
    this.dawnReady = false;
  }

  update(state) {
    const pct = (v, max) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
    this.healthFill.style.width = pct(state.health, state.maxHealth ?? 100);
    this.hungerFill.style.width = pct(state.hunger, state.maxHunger ?? 100);
    this.lanternFill.style.width = pct(state.lantern, state.maxLantern ?? 100);
    this.healthValue.textContent = Math.round(state.health);
    this.hungerValue.textContent = Math.round(state.hunger);
    this.lanternValue.textContent = Math.round(state.lantern);
    for (const [key, value] of [['health', state.health], ['hunger', state.hunger], ['lantern', state.lantern]]) {
      const el = document.querySelector(`.stat[data-stat="${key}"]`);
      if (el) el.classList.toggle('critical', value < 25);
    }
    this.vignette.classList.toggle('low', state.health < 34 || state.hunger < 20);
    this.vignette.classList.toggle('danger', state.threat);
    if (state.shrines !== undefined) {
      this.shrineCount.textContent = state.shrines;
      this.pips.forEach((p, i) => p.classList.toggle('lit', i < state.shrines));
    }
    if (state.nightfall !== undefined) this.nightfall.textContent = state.nightfall;
    if (state.timeLabel) this.timeLabel.textContent = state.timeLabel;
    if (state.phase) this.phaseEl.textContent = state.phase;
    if (state.threat !== undefined) this.threat.classList.toggle('show', !!state.threat);
    if (state.objective) {
      if (this.objectiveSub.textContent !== state.objective) this.objectiveSub.textContent = state.objective;
    }
    if (state.title && this.objectiveTitle.textContent !== state.title) this.objectiveTitle.textContent = state.title;
    if (state.inventory) {
      for (const [item, count] of Object.entries(state.inventory)) {
        const el = this.q(`count-${item}`);
        if (el && this.last[item] !== count) {
          el.textContent = count;
          el.parentElement.classList.toggle('empty', count <= 0);
          if (this.last[item] !== undefined && count > this.last[item]) {
            el.parentElement.classList.remove('bump');
            void el.parentElement.offsetWidth;
            el.parentElement.classList.add('bump');
          }
          this.last[item] = count;
        }
      }
      this.setAffordability(state.inventory);
    }
    if (state.flash !== undefined) this.setFlash(state.flash);
  }

  setAffordability(inv) {
    for (const row of this.buildRows) {
      const recipe = RECIPES.find((r) => r.id === row.dataset.recipe);
      if (!recipe) continue;
      const ok = Object.entries(recipe.cost).every(([item, n]) => (inv[item] || 0) >= n);
      row.classList.toggle('disabled', !ok);
      for (const chip of row.querySelectorAll('.build-cost i')) {
        const item = chip.dataset.item;
        const need = recipe.cost[item] || 0;
        chip.classList.toggle('short', (inv[item] || 0) < need);
      }
    }
  }

  setBuildSelection(id) {
    for (const row of this.buildRows) row.classList.toggle('selected', row.dataset.recipe === id);
  }

  setPrompt(target, progress = 0) {
    if (!target) {
      this.prompt.classList.remove('show');
      this.promptSignature = '';
      return;
    }
    const sig = `${target.kind}:${target.label}:${target.enabled}:${target.costText || ''}`;
    if (sig !== this.promptSignature) {
      this.promptSignature = sig;
      this.promptKey.textContent = target.kind === 'dawn' ? 'E' : 'E';
      let text = `${target.verb} <b>${target.label}</b>`;
      if (target.kind === 'shrine' && !target.enabled) {
        text = `<b>${target.label}</b> needs ${target.costText}`;
      }
      this.promptText.innerHTML = text;
      this.promptNote.textContent = target.kind === 'shrine' && target.enabled ? target.costText : target.kind === 'dawn' ? 'hold to kindle' : '';
      this.prompt.classList.toggle('disabled', !target.enabled);
    }
    this.prompt.classList.add('show');
    this.promptFill.style.width = `${Math.round(progress * 100)}%`;
    this.prompt.classList.toggle('holding', progress > 0);
  }

  clearPrompt() {
    this.prompt.classList.remove('show');
    this.promptSignature = '';
  }

  toast(text, tone = 'info', ms = 2600) {
    this.toastQueue.push({ text, tone, ms });
    if (this.toastQueue.length > 3) this.toastQueue.splice(0, this.toastQueue.length - 3);
    if (!this.toastTimer) this._nextToast();
  }

  _nextToast() {
    const next = this.toastQueue.shift();
    if (!next) {
      this.toastTimer = 0;
      this.toastEl.classList.remove('show');
      return;
    }
    this.toastEl.textContent = next.text;
    this.toastEl.className = `toast show ${next.tone}`;
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
      this.toastTimer = 0;
      setTimeout(() => this._nextToast(), 160);
    }, next.ms);
  }

  setThreat(text, on) {
    const span = this.threat.querySelector('span');
    if (span && text && span.textContent !== text) span.textContent = text;
    this.threat.classList.toggle('show', !!on);
  }

  setRitual(v) {
    this.ritual.classList.toggle('show', v > 0.001);
    this.ritualFill.style.width = `${Math.round(v * 100)}%`;
  }

  setFlash(v) {
    if (v <= 0.01) {
      this.flashEl.style.opacity = '0';
      return;
    }
    this.flashEl.style.opacity = String(Math.min(1, v) * 0.85);
  }

  showTitle(show) {
    this.titleScreen.classList.toggle('show', show);
  }

  showPause(show) {
    this.pauseScreen.classList.toggle('show', show);
  }

  showEnd(win, stats) {
    this.endKicker.textContent = win ? 'DAWN RETURNS' : 'THE LONG NIGHT';
    this.endTitle.textContent = win ? 'The Dawn Signal Burns' : 'The Lantern Gutters Out';
    this.endBody.textContent = win
      ? 'Light climbs the ruined pillars and the wood remembers morning. The watch is kept.'
      : 'The Hollow keeps the wood, and the last lantern goes dark.';
    const rows = [
      ['Shrines raised', `${stats.shrinesLit} of 3`],
      ['Material gathered', String(stats.gathered)],
      ['Structures built', String(stats.built)],
      ['Nights survived', win ? '1' : '0'],
    ];
    this.endStats.innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
    this.endScreen.classList.add('show');
  }

  hideEnd() {
    this.endScreen.classList.remove('show');
  }

  shrineCostLabel() {
    return costChips(SHRINE_COST).map((c) => c.n).join('/');
  }
}
