import { GAME_STATES, MAX_PAUSES_PER_LEVEL, TOTAL_LEVELS, THEME_CONFIG } from '../core/constants.js';
import { OBJECTIVE_TYPES, getLevelConfig } from '../levels/levelConfigs.js';

/**
 * Manages DOM screens, real-time HUD updates, Level Select cards,
 * and post-match summary panels.
 */
export class UIManager {
  constructor({ engine, store, audio = null, bgm = null, onExitApp = null }) {
    this.engine = engine;
    this.store = store;
    this.audio = audio;
    this.bgm = bgm;
    this.onExitApp = onExitApp;

    this.hudEl = document.getElementById('hud');
    this.touchEl = document.getElementById('touch-controls');
    this.levelEl = document.getElementById('hud-level');
    this.objectiveEl = document.getElementById('hud-objective');
    this.enemyStatusEl = document.getElementById('hud-enemy-status');
    this.timerEl = document.getElementById('hud-timer');
    this.scoreEl = document.getElementById('hud-score');
    this.comboEl = document.getElementById('hud-combo');
    this.hpBarsEl = document.getElementById('hud-hp');
    this.muteBtn = document.getElementById('btn-mute');
    this.bgmMuteBtn = document.getElementById('btn-bgm-mute');
    this.fullscreenBtn = document.getElementById('btn-fullscreen');
    this.pauseBtn = document.getElementById('btn-pause');

    this.screens = {
      [GAME_STATES.MENU]: document.getElementById('screen-menu'),
      [GAME_STATES.LEVEL_SELECT]: document.getElementById('screen-levels'),
      [GAME_STATES.PLAYING]: null,
      [GAME_STATES.PAUSED]: document.getElementById('screen-pause'),
      [GAME_STATES.EXIT_CONFIRM]: document.getElementById('screen-exit-confirm'),
      [GAME_STATES.EXITED]: document.getElementById('screen-exited'),
      [GAME_STATES.LEVEL_COMPLETE]: document.getElementById('screen-complete'),
      [GAME_STATES.GAME_OVER]: document.getElementById('screen-gameover'),
      [GAME_STATES.VICTORY]: document.getElementById('screen-victory'),
    };

    this.#bindButtons();
    this.#bindSettings();
    this.syncMuteButton();
    this.syncBgmStatus();
    this.syncFullscreenButton();
    this.#syncSettings();
  }

  #bindSettings() {
    const avatarInput = document.getElementById('pref-avatar');
    const effectsInput = document.getElementById('pref-effects');
    const volumeInput = document.getElementById('pref-sfx-volume');
    const bgmEnabledInput = document.getElementById('pref-bgm-enabled');
    const bgmVolumeInput = document.getElementById('pref-bgm-volume');
    const themeInput = document.getElementById('pref-theme');
    const backgroundInput = document.getElementById('pref-background');
    const robotNameInput = document.getElementById('pref-robot-name');

    avatarInput?.addEventListener('change', () => {
      this.store.setGameSettings({ avatar: avatarInput.value });
    });
    effectsInput?.addEventListener('change', () => {
      this.store.setAudioSettings({ effectsEnabled: effectsInput.checked });
    });
    volumeInput?.addEventListener('input', () => {
      this.store.setAudioSettings({ sfxVolume: Number(volumeInput.value) });
    });
    bgmEnabledInput?.addEventListener('change', () => {
      if (this.bgm) {
        this.bgm.setEnabled(bgmEnabledInput.checked);
      } else {
        this.store.setAudioSettings({ bgmEnabled: bgmEnabledInput.checked });
      }
      this.syncBgmStatus();
    });
    bgmVolumeInput?.addEventListener('input', () => {
      const vol = Number(bgmVolumeInput.value);
      if (this.bgm) {
        this.bgm.setVolume(vol);
      } else {
        this.store.setAudioSettings({ bgmVolume: vol });
      }
    });
    themeInput?.addEventListener('change', () => {
      this.store.setGameSettings({ theme: themeInput.value });
      this.#applyPreferences();
    });
    backgroundInput?.addEventListener('input', () => {
      this.store.setGameSettings({ backgroundColor: backgroundInput.value });
      this.#applyPreferences();
    });
    robotNameInput?.addEventListener('input', () => {
      this.store.setGameSettings({ robotName: robotNameInput.value });
    });
  }

  #syncSettings() {
    const save = this.store.getSnapshot();
    const avatarInput = document.getElementById('pref-avatar');
    const effectsInput = document.getElementById('pref-effects');
    const volumeInput = document.getElementById('pref-sfx-volume');
    const bgmEnabledInput = document.getElementById('pref-bgm-enabled');
    const bgmVolumeInput = document.getElementById('pref-bgm-volume');
    const themeInput = document.getElementById('pref-theme');
    const backgroundInput = document.getElementById('pref-background');
    const robotNameInput = document.getElementById('pref-robot-name');
    if (avatarInput) avatarInput.value = save.settings.avatar;
    if (effectsInput) effectsInput.checked = save.audio.effectsEnabled;
    if (volumeInput) volumeInput.value = String(save.audio.sfxVolume);
    if (bgmEnabledInput) bgmEnabledInput.checked = save.audio.bgmEnabled !== false;
    if (bgmVolumeInput) bgmVolumeInput.value = String(save.audio.bgmVolume);
    if (themeInput) themeInput.value = save.settings.theme;
    if (backgroundInput) backgroundInput.value = save.settings.backgroundColor;
    if (robotNameInput) robotNameInput.value = save.settings.robotName;
    this.#applyPreferences();
  }

  #applyPreferences() {
    const settings = this.store.getSnapshot().settings;
    const colors = THEME_CONFIG[settings.theme] || THEME_CONFIG.cyber;
    document.documentElement.style.setProperty('--theme-accent', colors.accent);
    document.documentElement.style.setProperty('--theme-bg-top', settings.backgroundColor);
    document.documentElement.style.setProperty('--theme-bg-bottom', colors.bgBottom);
    document.documentElement.style.setProperty('--theme-panel-border', `${colors.accent}42`);
  }

  #bindButtons() {
    const click = (id, handler) => {
      document.getElementById(id)?.addEventListener('click', () => {
        this.audio?.unlock();
        this.bgm?.unlock();
        this.audio?.playUiClick();
        handler();
      });
    };

    click('btn-start', () => {
      this.#requestMobileFullscreen();
      const latestUnlocked = this.store.getSnapshot().unlockedUpTo;
      this.engine.startLevel(latestUnlocked);
    });
    click('btn-levels', () => this.engine.openLevelSelect());
    click('btn-menu-exit', () => {
      if (typeof this.onExitApp === 'function') {
        this.onExitApp();
      } else {
        this.engine.exitApp();
      }
    });
    click('btn-levels-continue', () => {
      this.#requestMobileFullscreen();
      const latestUnlocked = this.store.getSnapshot().unlockedUpTo;
      this.engine.startLevel(latestUnlocked);
    });
    click('btn-levels-back', () => this.engine.openMenu());

    click('btn-pause', () => this.engine.togglePause());
    click('btn-exit', () => this.engine.openExitPrompt());
    click('btn-exit-back', () => this.engine.cancelExitPrompt());
    click('btn-exit-front', () => this.engine.openMenu());
    click('btn-exit-confirm', () => {
      if (typeof this.onExitApp === 'function') {
        this.onExitApp();
      } else {
        this.engine.exitApp();
      }
    });
    click('btn-relaunch', () => this.engine.startLevel(1));
    click('btn-resume', () => this.engine.resume());
    click('btn-pause-restart', () => this.engine.restartLevel());
    click('btn-pause-levels', () => this.engine.openLevelSelect());
    click('btn-pause-menu', () => this.engine.openMenu());

    click('btn-next-level', () => {
      const next = Math.min(TOTAL_LEVELS, this.engine.currentLevelNumber + 1);
      this.engine.startLevel(next);
    });
    click('btn-complete-replay', () => this.engine.restartLevel());
    click('btn-complete-levels', () => this.engine.openLevelSelect());

    click('btn-retry', () => this.engine.restartLevel());
    click('btn-gameover-levels', () => this.engine.openLevelSelect());
    click('btn-gameover-menu', () => this.engine.openMenu());

    click('btn-victory-levels', () => this.engine.openLevelSelect());
    click('btn-victory-menu', () => this.engine.openMenu());

    document.getElementById('btn-mute')?.addEventListener('click', () => {
      if (this.audio) {
        this.audio.toggleMute();
        this.syncMuteButton();
      }
    });

    document.getElementById('btn-bgm-mute')?.addEventListener('click', () => {
      this.audio?.unlock();
      if (this.bgm) {
        this.bgm.unlock();
        this.bgm.toggleMute();
        this.syncBgmStatus();
      }
    });

    document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
      this.audio?.unlock();
      this.audio?.playUiClick();
      void this.#toggleFullscreen();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', () => this.syncFullscreenButton());
      document.addEventListener('webkitfullscreenchange', () => this.syncFullscreenButton());
    }
  }

  #getFullscreenElement() {
    if (typeof document === 'undefined') return null;
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  #requestMobileFullscreen() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const isTouchDevice =
      Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    if (!isTouchDevice || this.#getFullscreenElement()) return;

    const target = document.getElementById('app') || document.documentElement;
    const req = target?.requestFullscreen || target?.webkitRequestFullscreen;
    if (typeof req === 'function') {
      try {
        const res = req.call(target);
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore fullscreen rejection on browsers like iOS Safari without standard Fullscreen API
      }
    }
  }

  async #toggleFullscreen() {
    if (typeof document === 'undefined') return;
    try {
      if (this.#getFullscreenElement()) {
        const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (typeof exitFn === 'function') {
          await exitFn.call(document);
        }
      } else {
        const target = document.getElementById('app') || document.documentElement;
        const req = target?.requestFullscreen || target?.webkitRequestFullscreen;
        if (typeof req === 'function') {
          await req.call(target);
        }
      }
    } catch {
      // Gracefully ignore browser-enforced fullscreen restrictions
    } finally {
      this.syncFullscreenButton();
    }
  }

  syncFullscreenButton() {
    if (!this.fullscreenBtn) return;
    const isFs = Boolean(this.#getFullscreenElement());
    this.fullscreenBtn.textContent = isFs ? '🗗' : '⛶';
    this.fullscreenBtn.title = isFs ? 'Exit Fullscreen' : 'Enter Fullscreen';
  }

  syncMuteButton() {
    if (!this.muteBtn) return;
    const muted = this.store.getSnapshot().audio.muted;
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.title = muted ? 'Unmute Sound Effects' : 'Mute Sound Effects';
  }

  syncBgmStatus() {
    if (this.bgmMuteBtn) {
      const bgmMuted = this.store.getSnapshot().audio.bgmMuted || !this.bgm?.isEnabled();
      this.bgmMuteBtn.textContent = bgmMuted ? '🚫🎵' : '🎵';
      this.bgmMuteBtn.title = bgmMuted ? 'Unmute Background Music' : 'Mute Background Music';
    }
  }

  onStateChange(snap) {
    Object.values(this.screens).forEach((el) => el?.classList.remove('active'));
    this.screens[snap.state]?.classList.add('active');

    const inArena =
      snap.state === GAME_STATES.PLAYING ||
      snap.state === GAME_STATES.PAUSED ||
      snap.state === GAME_STATES.EXIT_CONFIRM;
    this.hudEl?.classList.toggle('hidden', !inArena);
    this.touchEl?.classList.toggle('hidden', snap.state !== GAME_STATES.PLAYING);

    const summary = document.getElementById('menu-progress-summary');
    if (summary) {
      const prog = snap.progression;
      summary.textContent = `Unlocked: Level ${prog.unlockedUpTo} / ${TOTAL_LEVELS} • Completed: ${prog.completedLevels.length} / ${TOTAL_LEVELS} • Best Total: ${prog.totalScore}`;
    }

    const startBtn = document.getElementById('btn-start');
    if (startBtn) {
      startBtn.textContent = `START GAME (LEVEL ${snap.progression.unlockedUpTo})`;
    }

    if (snap.state === GAME_STATES.LEVEL_SELECT) {
      this.#renderLevelGrid();
      const continueBtn = document.getElementById('btn-levels-continue');
      if (continueBtn) {
        const latest = snap.progression.unlockedUpTo;
        continueBtn.textContent = `CONTINUE (LEVEL ${latest})`;
      }
    } else if (snap.state === GAME_STATES.PAUSED) {
      const pauseName = document.getElementById('pause-level-name');
      if (pauseName) {
        pauseName.textContent = `Level ${snap.currentLevelNumber}: ${snap.levelTitle}`;
      }
      const pauseLimit = document.getElementById('pause-limit');
      if (pauseLimit) {
        pauseLimit.textContent = `Pauses remaining: ${MAX_PAUSES_PER_LEVEL - snap.run.pauseCount} / ${MAX_PAUSES_PER_LEVEL}`;
      }
    } else if (snap.state === GAME_STATES.EXIT_CONFIRM) {
      const exitName = document.getElementById('exit-level-name');
      if (exitName) {
        exitName.textContent = `Level ${snap.currentLevelNumber} (${snap.levelTitle}) — Go back to the fight or exit to the front menu?`;
      }
    } else if (snap.state === GAME_STATES.LEVEL_COMPLETE) {
      this.#renderCompleteStats(snap);
    } else if (snap.state === GAME_STATES.GAME_OVER) {
      this.#renderGameOverStats(snap);
      const restartNote = document.getElementById('gameover-restart-note');
      if (restartNote) {
        restartNote.textContent = snap.secondChanceUsed
          ? 'Second chance used. All other levels locked. Restarting from Level 1...'
          : 'You have one second chance to retry this level.';
        restartNote.classList.remove('hidden');
      }
      const retryBtn = document.getElementById('btn-retry');
      if (retryBtn) {
        retryBtn.textContent = snap.secondChanceUsed
          ? 'RESTART FROM LEVEL 1'
          : `SECOND CHANCE: RETRY LEVEL ${snap.currentLevelNumber}`;
      }
    } else if (snap.state === GAME_STATES.VICTORY) {
      this.#renderVictoryStats(snap);
    }

    this.updateHUD(snap);
  }

  updateHUD(snap) {
    if (!this.hudEl || this.hudEl.classList.contains('hidden')) return;
    const { run, levelConfig, enemies, boss } = snap;

    if (this.levelEl) {
      this.levelEl.textContent = `${String(snap.currentLevelNumber).padStart(2, '0')} / ${TOTAL_LEVELS}`;
    }

    const playerNameEl = document.getElementById('hud-player-name');
    if (playerNameEl) {
      playerNameEl.textContent = snap.preferences.robotName;
    }

    if (this.objectiveEl && levelConfig) {
      if (levelConfig.objectiveType === OBJECTIVE_TYPES.QUOTA) {
        this.objectiveEl.textContent = `KO ${run.defeatedCount} / ${levelConfig.targetCount}`;
      } else if (levelConfig.objectiveType === OBJECTIVE_TYPES.WAVES) {
        this.objectiveEl.textContent = `WAVE ${Math.max(1, run.waveIndex)} / ${run.totalWaves}`;
      } else if (levelConfig.objectiveType === OBJECTIVE_TYPES.SURVIVAL) {
        this.objectiveEl.textContent = 'SURVIVE';
      } else if (levelConfig.objectiveType === OBJECTIVE_TYPES.BOSS && boss) {
        this.objectiveEl.textContent = `OMEGA ${boss.hp}/${boss.maxHp}`;
      }
    }

    if (this.enemyStatusEl) {
      const activeBots = enemies.filter((e) => e.isAlive()).length;
      if (boss && boss.isAlive()) {
        this.enemyStatusEl.textContent = `PH ${boss.phase} • ${activeBots} BOTS`;
      } else {
        this.enemyStatusEl.textContent = `${activeBots} ACTIVE`;
      }
    }

    if (this.timerEl) {
      const t = Math.max(0, run.timeRemaining);
      this.timerEl.textContent = t >= 60
        ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
        : `${t.toFixed(1)}s`;
      this.timerEl.classList.toggle(
        'danger-text',
        t <= 10 && levelConfig?.objectiveType !== OBJECTIVE_TYPES.SURVIVAL
      );
    }

    if (this.pauseBtn) {
      const pausesLeft = MAX_PAUSES_PER_LEVEL - run.pauseCount;
      this.pauseBtn.disabled = pausesLeft <= 0;
      this.pauseBtn.title = pausesLeft > 0
        ? `Pause Game (${pausesLeft} pause${pausesLeft === 1 ? '' : 's'} left)`
        : 'No pauses remaining this level';
      this.pauseBtn.setAttribute('aria-label', this.pauseBtn.title);
    }

    if (this.scoreEl) {
      this.scoreEl.textContent = String(run.score).padStart(5, '0');
    }

    if (this.comboEl) {
      this.comboEl.textContent = `${run.combo}x`;
    }

    if (this.hpBarsEl) {
      this.hpBarsEl.innerHTML = '';
      for (let i = 0; i < run.maxHp; i++) {
        const pip = document.createElement('span');
        pip.className = `hp-pip ${i < run.hp ? '' : 'lost'}`;
        this.hpBarsEl.appendChild(pip);
      }
    }
  }

  #renderLevelGrid() {
    const grid = document.getElementById('level-grid');
    if (!grid) return;
    grid.innerHTML = '';

    for (let i = 1; i <= TOTAL_LEVELS; i++) {
      const unlocked = this.store.isLevelUnlocked(i);
      const completed = this.store.isLevelCompleted(i);
      const cfg = getLevelConfig(i);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-card ${unlocked ? '' : 'locked'} ${completed ? 'completed' : ''}`;
      btn.disabled = !unlocked;
      btn.title = unlocked ? cfg.description : `Complete Level ${i - 1} to unlock`;
      btn.innerHTML = `
        <span class="level-card-num">LVL ${String(i).padStart(2, '0')}</span>
        <span class="level-card-name">${cfg?.shortName || `ARENA ${i}`}</span>
        <span class="level-card-status">${completed ? `★ ${this.store.getBestScore(i)}` : unlocked ? 'READY' : 'LOCKED'}</span>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          this.audio?.unlock();
          this.bgm?.unlock();
          this.audio?.playUiClick();
          this.#requestMobileFullscreen();
          this.engine.startLevel(i);
        });
      }
      grid.appendChild(btn);
    }
  }

  #renderStatsInto(elementId, rows) {
    const container = document.getElementById(elementId);
    if (!container) return;
    container.innerHTML = rows
      .map(
        ([label, value]) => `
        <div class="stat-box">
          <div class="stat-label">${label}</div>
          <div class="stat-val">${value}</div>
        </div>`
      )
      .join('');
  }

  #renderCompleteStats(snap) {
    const titleEl = document.getElementById('complete-title');
    if (titleEl) {
      titleEl.textContent = `LEVEL ${snap.currentLevelNumber}: ${snap.levelTitle.toUpperCase()}`;
    }
    this.#renderStatsInto('complete-stats', [
      ['TOTAL SCORE', snap.run.score],
      ['CLEAR BONUS', `+${snap.run.completionBonus}`],
      ['NEXT LEVEL TIME BONUS', snap.run.timeBonusAwarded ? '+3:00' : '—'],
      ['PERFECT / GOOD', `${snap.run.perfectHits} / ${snap.run.goodHits}`],
      ['MAX COMBO', `${snap.run.maxCombo}x`],
    ]);
  }

  #renderGameOverStats(snap) {
    const reasonEl = document.getElementById('gameover-reason');
    if (reasonEl) {
      reasonEl.textContent = snap.run.failReason || 'Training bots breached defense.';
    }
    this.#renderStatsInto('gameover-stats', [
      ['LEVEL', `${snap.currentLevelNumber} / ${TOTAL_LEVELS}`],
      ['SCORE', snap.run.score],
      ['BOTS DEFEATED', snap.run.defeatedCount],
      ['MAX COMBO', `${snap.run.maxCombo}x`],
    ]);
  }

  #renderVictoryStats(snap) {
    this.#renderStatsInto('victory-stats', [
      ['BOSS SCORE', snap.run.score],
      ['CAMPAIGN TOTAL', snap.progression.totalScore],
      ['PERFECT HITS', snap.run.perfectHits],
      ['MAX COMBO', `${snap.run.maxCombo}x`],
    ]);
  }
}
