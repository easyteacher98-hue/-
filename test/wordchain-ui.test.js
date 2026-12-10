'use strict';

/*
 * 꼬리잡기 끝말잇기 – 화면(UI) 테스트 (jsdom)
 * 포털 카드 → 입장 화면 → AI 봇 연습에서 낱말을 입력해 잇기 → 남은 시간 막대까지 확인합니다.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('jsdom');
const { createHub } = require('../server.js');

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

async function waitFor(fn, label, ms) {
  const deadline = Date.now() + (ms || 6000);
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const value = fn();
      if (value) return value;
    } catch (err) {
      lastErr = err;
    }
    await sleep(25);
  }
  throw new Error('대기 실패: ' + label + (lastErr ? ' / ' + lastErr.message : ''));
}

async function openPage(url) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', function (err) {
    if (/Not implemented/.test(String(err && err.message))) return;
    errors.push(err);
  });
  virtualConsole.on('error', function (msg) { errors.push(new Error(String(msg))); });
  const dom = await JSDOM.fromURL(url, {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: virtualConsole
  });
  dom.__errors = errors;
  return dom;
}

async function boot() {
  const hub = createHub({ groupCapacity: 4, store: false, redis: false });
  const info = await hub.start(0, '127.0.0.1');
  return { hub: hub, port: info.port, base: 'http://127.0.0.1:' + info.port };
}

function click(window, selector) {
  const el = window.document.querySelector(selector);
  assert.ok(el, selector + ' 요소가 있어야 한다');
  el.click();
  return el;
}

test('끝말잇기: 포털에 카드가 보이고 학년 필터에도 들어간다', async function () {
  const env = await boot();
  const dom = await openPage(env.base + '/?class=DEMO');
  const window = dom.window;
  try {
    await waitFor(function () { return window.document.querySelector('.game-grid'); }, '게임 포털');
    const card = window.document.querySelector('.game-card[href="#/wordchain"]');
    assert.ok(card, '끝말잇기 카드');
    assert.match(card.textContent, /꼬리잡기 끝말잇기/);
    assert.match(card.textContent, /2~5명/);
    assert.ok(card.querySelector('.grade-badge.g-low'), '저학년 추천 배지');
    assert.ok(card.querySelector('.grade-badge.g-high'), '고학년 추천 배지');

    click(window, '.filter-tab[data-filter="solo"]');
    await sleep(80);
    assert.equal(window.document.querySelector('.game-card[href="#/wordchain"]'), null, '1인용 필터에서는 숨김');

    click(window, '.filter-tab[data-filter="mid"]');
    await sleep(80);
    assert.ok(window.document.querySelector('.game-card[href="#/wordchain"]'), '중학년 추천에 보임');
    assert.deepEqual(dom.__errors.map(String), []);
  } finally {
    window.close();
    await env.hub.close();
  }
});

test('끝말잇기: 입장 화면에 6모둠 방·출석번호·AI 봇 연습이 있다', async function () {
  const env = await boot();
  const dom = await openPage(env.base + '/?class=DEMO');
  const window = dom.window;
  try {
    await waitFor(function () { return window.document.querySelector('.game-grid'); }, '게임 포털');
    window.location.hash = '#/wordchain';
    await waitFor(function () { return window.document.body.dataset.screen === 'mg.wordchain.entry'; }, '끝말잇기 입장');
    assert.equal(window.document.querySelectorAll('.group-grid .group-card').length, 6, '1~6모둠');
    assert.ok(window.document.getElementById('number'), '출석번호 입력');
    assert.ok(window.document.querySelector('[data-action="mini.bot"]'), 'AI 봇 연습');
    assert.match(window.document.querySelector('.screen-head').textContent, /꼬리잡기 끝말잇기/);
    assert.deepEqual(dom.__errors.map(String), []);
  } finally {
    window.close();
    await env.hub.close();
  }
});

test('끝말잇기 화면: 이어 글자가 “력(역)”처럼 바뀐 첫소리와 함께 보인다', async function () {
  const env = await boot();
  const dom = await openPage(env.base + '/?class=DEMO');
  const window = dom.window;
  try {
    await waitFor(function () { return window.BG && window.BG.miniBoards && window.BG.miniBoards.wordchain; }, '끝말잇기 화면 함수');
    const now = Date.now();
    const base = {
      status: 'playing', turnPlayerId: 'me', youId: 'me', turnNo: 1, maxTurns: 40,
      required: '력', requiredLabel: '력(역)', starts: ['력', '역'], allowDueum: true,
      optionsCount: 2, turnSeconds: 20, deadline: now + 20000, serverNow: now,
      chain: [{ word: '실력', playerId: 'a', name: '가온', no: 1 }],
      players: [
        { id: 'me', name: '나', number: 1, lives: 3, eliminated: false, score: 1, isTurn: true, isBot: false },
        { id: 'bot', name: '봇', number: null, lives: 3, eliminated: false, score: 0, isTurn: false, isBot: true }
      ],
      dictionaryCount: 3001, winnerId: null
    };
    const html = window.BG.miniBoards.wordchain(base);
    assert.match(html, /력\(역\)/, '안내 문구에 력(역)');
    assert.match(html, /역도 좋아요/, '바뀐 첫소리 안내');
    assert.match(html, /두음법칙 ON/);

    const off = window.BG.miniBoards.wordchain(Object.assign({}, base, {
      allowDueum: false, requiredLabel: '력', starts: ['력']
    }));
    assert.doesNotMatch(off, /역도 좋아요/);
    assert.match(off, /두음법칙 OFF/);
    assert.doesNotMatch(off, /력\(역\)/);
    assert.deepEqual(dom.__errors.map(String), []);
  } finally {
    window.close();
    await env.hub.close();
  }
});

test('끝말잇기: 대기방에서 두음법칙을 끄면 게임 화면에도 꺼진 채로 보인다', async function () {
  const env = await boot();
  const dom = await openPage(env.base + '/?class=DEMO');
  const window = dom.window;
  try {
    await waitFor(function () { return window.document.querySelector('.game-grid'); }, '게임 포털');
    click(window, '.game-card[href="#/wordchain"]');
    await waitFor(function () { return window.document.querySelector('#number'); }, '출석번호 입력');
    await waitFor(function () { return window.BG.net.connected; }, '서버 연결', 5000);
    const number = window.document.querySelector('#number');
    number.value = '1';
    number.dispatchEvent(new window.Event('input', { bubbles: true }));
    click(window, '.group-card [data-action="mini.enterGroup"]');
    await waitFor(function () { return window.document.querySelector('.seat-list'); }, '끝말잇기 대기방');

    const select = window.document.querySelector('select[data-name="allowDueum"]');
    assert.ok(select, '대기방에 두음법칙 설정이 있다');
    assert.equal(select.value, '1', '기본은 허용');
    select.value = '0';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    await waitFor(function () {
      const now = window.document.querySelector('select[data-name="allowDueum"]');
      return now && now.value === '0';
    }, '두음법칙 끔');

    click(window, '[data-action="mini.addBot"]');
    await waitFor(function () {
      const start = window.document.querySelector('[data-action="mini.start"]');
      return start && !start.disabled;
    }, '게임 시작 버튼');
    click(window, '[data-action="mini.start"]');
    await waitFor(function () { return window.document.querySelector('.mg-board.mg-wordchain'); }, '끝말잇기 게임 화면');
    assert.match(window.document.querySelector('.mg-wc-dueum').textContent, /OFF/);
    assert.match(window.document.querySelector('.mg-wc-foot').textContent, /사용 안 함/);
    assert.deepEqual(dom.__errors.map(String), []);
  } finally {
    window.close();
    await env.hub.close();
  }
});

test('끝말잇기: 연습 화면에서 앞 글자가 다르면 이어 글자를 알려 준다', async function () {
  const env = await boot();
  const dom = await openPage(env.base + '/?class=DEMO');
  const window = dom.window;
  try {
    await waitFor(function () { return window.document.querySelector('.game-grid'); }, '게임 포털');
    window.location.hash = '#/wordchain/bot';
    await waitFor(function () { return window.document.body.dataset.screen === 'mg.wordchain.bot'; }, '끝말잇기 연습 화면');
    click(window, '[data-action="mini.startBot"]');
    await waitFor(function () { return window.document.getElementById('mg-wc-input'); }, '첫 낱말 입력칸');

    const input = window.document.getElementById('mg-wc-input');
    input.value = '사과';
    click(window, '[data-action="mini.wcSay"]');

    // 봇이 답하고 다시 내 차례가 오면, 앞 글자와 다른 낱말을 넣어 봅니다.
    await waitFor(function () { return window.document.getElementById('mg-wc-input'); }, '내 차례 다시', 8000);
    const game = window.BG.mini.state.bot.game;
    const required = game.requiredSyllable();
    assert.ok(required, '이어 글자가 있어야 함');
    const wrong = ['가나다', '나무', '사과', '우유', '하나'].find(function (w) {
      return !window.WordChain.sameSound(w.charAt(0), required);
    }) || '가나다';
    const input2 = window.document.getElementById('mg-wc-input');
    input2.value = wrong;
    click(window, '[data-action="mini.wcSay"]');
    await waitFor(function () {
      const toast = window.document.getElementById('toast');
      return toast && !toast.hidden && /이어지는 글자는/.test(toast.textContent);
    }, '이어 글자 안내', 4000);
    assert.match(window.document.getElementById('toast').textContent, new RegExp(required));
    assert.deepEqual(dom.__errors.map(String), []);
  } finally {
    window.close();
    await env.hub.close();
  }
});

test('끝말잇기: 봇 연습에서 낱말을 입력해 이어 말하고, 남은 시간·목숨이 보인다', async function () {
  const env = await boot();
  const dom = await openPage(env.base + '/?class=DEMO');
  const window = dom.window;
  try {
    await waitFor(function () { return window.document.querySelector('.game-grid'); }, '게임 포털');
    window.location.hash = '#/wordchain/bot';
    await waitFor(function () { return window.document.body.dataset.screen === 'mg.wordchain.bot'; }, '끝말잇기 연습 화면');
    click(window, '[data-action="mini.startBot"]');
    await waitFor(function () { return window.document.querySelector('.mg-board.mg-wordchain'); }, '끝말잇기 보드');

    assert.ok(window.document.getElementById('mg-wc-input'), '낱말 입력칸');
    assert.ok(window.document.querySelector('.mg-wc-timer .mg-wc-timer-fill'), '남은 시간 막대');
    assert.ok(window.document.querySelector('.mg-wc-target'), '시작 글자 표시');
    assert.match(window.document.querySelector('.mg-wc-players').textContent, /❤️/);

    const input = window.document.getElementById('mg-wc-input');
    input.value = '사과';
    click(window, '[data-action="mini.wcSay"]');
    await waitFor(function () {
      const chain = window.document.querySelectorAll('.mg-wc-word .mg-wc-word-text');
      return Array.prototype.some.call(chain, function (el) { return el.textContent === '사과'; });
    }, '사과가 사슬에 남음');
    const state = window.BG.mini.state.bot.game;
    assert.equal(state.chain[0].word, '사과');
    assert.ok(state.requiredSyllable(), '다음 글자 안내');

    // 다음 차례가 되면 입력칸이 “이 글자로 시작” 안내로 바뀌고, 남의 차례에는 입력칸이 없다.
    await waitFor(function () { return window.document.querySelector('.mg-wc-last b'); }, '마지막 낱말 표시');
    assert.match(window.document.querySelector('.mg-wc-last b').textContent, /사과/);
    // 연습 모드도 두음법칙이 켜진 채로 시작합니다.
    assert.match(window.document.querySelector('.mg-wc-dueum').textContent, /ON/);
    assert.deepEqual(dom.__errors.map(String), []);
  } finally {
    window.close();
    await env.hub.close();
  }
});
