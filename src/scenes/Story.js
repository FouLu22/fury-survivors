// Сюжетная сцена (src/data/story.js) поверх экрана: бюст героини слева, босс справа (его реплика), табличка
// с именем и текст внизу. Текст печатается; Enter / Space / клик / A — допечатать или следующая строка,
// Esc / B / кнопка Skip — закрыть сразу. Сцена отмечается показанной при открытии (пропуск тоже считается).
//
// data: { id, replay?: повтор из кодекса (не отмечать), resume?: ключ сцены, которую снять с паузы после,
//         onResume?: вызвать после resume (Game: мир стоит SIM.resumeDelay), next?: { key, data } — запустить
//         после (экран победы) }
import { t } from '../i18n/index.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../data/constants.js';
import { STORY, STORY_UI } from '../data/story.js';
import { BOSSES } from '../data/bosses.js';
import { readPad } from '../ui/focus.js';
import { addPanel } from '../ui/panel.js';
import { addHeroArt } from '../ui/hero-art.js';
import { textStyle, bgTextStyle, COLORS } from '../ui/style.js';
import { playSfx } from '../audio/sfx.js';
import { fadeOutAndStop, resetFade } from '../ui/fade.js';
import { markStorySeen } from '../services/story.js';

// Раскладка 640×360: окно текста по низу, табличка имени над его левым краем, Skip в правом верхнем углу.
const BOX = { x: 10, y: 262, w: GAME_WIDTH - 20, h: 88 };
const PAD = 10;
const NAME = { h: 18, y: BOX.y - 9 };
const SKIP = { w: 64, h: 20, x: GAME_WIDTH - 10 - 32, y: 10 + 10 };
const BUST = { x: 150, maxW: 300, maxH: 300 };
const BOSS_X = GAME_WIDTH - 150;
const BOSS_SCALE = 0.75;
// Кто не говорит — темнее (тинт, не прозрачность: сквозь арт не просвечивает экран под сценой).
const DIM = 0x707070;

export class StoryScene extends Phaser.Scene {
  constructor() {
    super('Story');
  }

  init(data) {
    this.opts = data || {};
    this.def = STORY[this.opts.id] || null;
    this.closed = false;
  }

  create() {
    resetFade(this);
    if (!this.def) { this.close(); return; }
    if (!this.opts.replay) markStorySeen(this.opts.id);
    const def = this.def;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setOrigin(0, 0);

    this.bust = addHeroArt(this, def.hero, 'bust',
        { x: BUST.x, y: BOX.y + 24, maxW: BUST.maxW, maxH: BUST.maxH, origin: [0.5, 1], fade: true });
    this.bossSprite = null;
    const bossKey = def.boss && BOSSES[def.boss] && BOSSES[def.boss].sprite;
    if (bossKey && this.textures.exists(bossKey)) {
      this.bossSprite = this.add.sprite(BOSS_X, BOX.y + 12, bossKey, 0).setOrigin(0.5, 1).setScale(BOSS_SCALE);
    }

    addPanel(this, BOX.x + BOX.w / 2, BOX.y + BOX.h / 2, BOX.w, BOX.h);
    this.namePanel = this.add.graphics();
    this.nameText = this.add.text(0, NAME.y, '', textStyle(12, '#ffd84a')).setOrigin(0, 0.5);
    this.textBody = this.add.text(BOX.x + PAD, BOX.y + PAD + 4, '',
        textStyle(12, '#ffffff', { wordWrap: { width: BOX.w - 2 * PAD }, lineSpacing: 2 })).setOrigin(0, 0);
    this.add.text(BOX.x + BOX.w - PAD, BOX.y + BOX.h - 6, t('story.next_hint'), textStyle(8, COLORS.dim))
        .setOrigin(1, 1);
    this.more = this.add.text(BOX.x + BOX.w - PAD, BOX.y + BOX.h - 18, '▼', textStyle(10, '#ffd84a'))
        .setOrigin(1, 1).setVisible(false);
    this.tweens.add({ targets: this.more, alpha: 0.2, duration: 450, yoyo: true, repeat: -1 });

    addPanel(this, SKIP.x, SKIP.y, SKIP.w, SKIP.h);
    this.add.text(SKIP.x, SKIP.y, t('story.skip'), bgTextStyle(11)).setOrigin(0.5);

    // Каждое событие клавиши — один раз (Phaser отдаёт очередь повторно до конца кадра, ui/focus.js).
    const seen = new WeakSet();
    this.input.keyboard.on('keydown', (ev) => {
      if (seen.has(ev) || ev.repeat) return;
      seen.add(ev);
      if (ev.code === 'Escape') this.skip();
      else if (ev.code === 'Enter' || ev.code === 'Space' || ev.code === 'NumpadEnter') this.advance();
    });
    this.input.on('pointerdown', (p) => {
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      const onSkip = Math.abs(w.x - SKIP.x) <= SKIP.w / 2 && Math.abs(w.y - SKIP.y) <= SKIP.h / 2;
      if (onSkip) this.skip();
      else this.advance();
    });
    this.padPrev = readPad() || { a: false, b: false };

    this.lineIdx = -1;
    this.showLine(0);
  }

  // Строка i: имя, кто ярче, печать текста с начала.
  showLine(i) {
    const line = this.def.lines[i];
    this.lineIdx = i;
    const boss = line.speaker === 'boss';
    const name = boss ? t(`boss.${line.boss}.name`) : t(`hero.${line.speaker}.name`);
    this.nameText.setText(name);
    const nx = boss ? BOX.x + BOX.w - PAD - this.nameText.width - 8 : BOX.x + PAD;
    this.nameText.setX(nx + 8);
    this.namePanel.clear();
    this.namePanel.fillStyle(0x000000, 0.45).fillRect(nx + 2, NAME.y - NAME.h / 2 + 2, this.nameText.width + 16, NAME.h);
    this.namePanel.fillStyle(COLORS.stroke, 1).fillRect(nx, NAME.y - NAME.h / 2, this.nameText.width + 16, NAME.h);
    this.namePanel.fillStyle(COLORS.panel, 1)
        .fillRect(nx + 1, NAME.y - NAME.h / 2 + 1, this.nameText.width + 14, NAME.h - 2);
    if (this.bust) this.bust.setTint(boss ? DIM : 0xffffff);
    if (this.bossSprite) this.bossSprite.setTint(boss ? 0xffffff : DIM);
    // перенос строк заранее: при печати слово не перескакивает на следующую строку
    this.full = this.textBody.getWrappedText(t(line.key)).join('\n');
    this.shownChars = 0;
    this.typing = true;
    this.textBody.setText('');
    this.more.setVisible(false);
  }

  advance() {
    if (this.closed) return;
    if (this.typing) {
      this.shownChars = this.full.length;
      this.textBody.setText(this.full);
      this.typing = false;
      this.more.setVisible(true);
      return;
    }
    playSfx(this, 'ui_move');
    if (this.lineIdx + 1 < this.def.lines.length) this.showLine(this.lineIdx + 1);
    else this.close();
  }

  skip() {
    if (this.closed) return;
    playSfx(this, 'ui_back');
    this.close();
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    const o = this.opts;
    if (o.resume && this.scene.isPaused(o.resume)) {
      this.scene.resume(o.resume);
      if (o.onResume) o.onResume();
    }
    // следующий экран чуть позже: клавиша, закрывшая сцену, не должна нажать кнопку на нём
    if (o.next) this.time.delayedCall(120, () => this.scene.launch(o.next.key, o.next.data));
    fadeOutAndStop(this);
  }

  update(time, delta) {
    if (this.closed || !this.def) return;
    if (this.typing) {
      this.shownChars = Math.min(this.full.length, this.shownChars + (STORY_UI.charsPerSec * delta) / 1000);
      const n = Math.floor(this.shownChars);
      if (n !== this.textBody.text.length) this.textBody.setText(this.full.slice(0, n));
      if (n >= this.full.length) { this.typing = false; this.more.setVisible(true); }
    }
    const p = readPad();
    if (p) {
      if (p.a && !this.padPrev.a) this.advance();
      else if (p.b && !this.padPrev.b) this.skip();
      this.padPrev = p;
    }
  }
}
