'use strict';

/*
 * 꼬리잡기 끝말잇기 – 두음법칙 테스트
 * 표준 두음법칙(받침 유지) · 화면에 보여 줄 이어 글자 · 한방 단어 판정 · 봇 · 두음법칙 끄기까지 확인합니다.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const WC = require('../public/wordchain-engine.js');

function game2(options) {
  return new WC.Game([
    { id: 'a', name: '가온' },
    { id: 'b', name: '나래' }
  ], Object.assign({ options: { seconds: 20 } }, options || {}));
}

/** 앞 낱말을 이미 낸 상태로 만들고 b 의 차례로 넘깁니다. (규칙 판정만 따로 볼 때) */
function after(word, options) {
  const game = game2(options);
  game.chain.push({ word: word, playerId: 'a', name: '가온', at: Date.now(), no: 1 });
  game.used.add(word);
  game.turnNo = 1;
  game.turn = 1;
  return game;
}

/* ---------------- 표준 두음법칙 ---------------- */

test('끝말잇기 두음법칙: 첫소리만 바꾸고 받침은 그대로 둔다', function () {
  // ㄹ + ㅑㅕㅛㅠㅣㅖ → ㅇ
  [['력', '역'], ['량', '양'], ['료', '요'], ['류', '유'], ['리', '이'], ['례', '예'],
    // ㄹ + 그 밖의 모음 → ㄴ
    ['락', '낙'], ['란', '난'], ['라', '나'], ['로', '노'], ['래', '내'], ['레', '네'], ['뢰', '뇌'],
    // ㄴ + ㅑㅕㅛㅠㅣ → ㅇ
    ['녀', '여'], ['뇨', '요'], ['뉴', '유'], ['니', '이'], ['림', '임'], ['률', '율']
  ].forEach(function (pair) {
    assert.equal(WC.sameSound(pair[0], pair[1]), true, pair[0] + ' ↔ ' + pair[1]);
    assert.equal(WC.sameSound(pair[1], pair[0]), true, pair[1] + ' ↔ ' + pair[0], '반대 방향도 같음');
  });
});

test('끝말잇기 두음법칙: ㄴ·ㄹ·ㅇ 을 무조건 같은 소리로 보지 않는다', function () {
  // 받침이 다르면 다른 글자 (란 ↔ 나 아님)
  [['란', '나'], ['락', '라'], ['량', '야']].forEach(function (pair) {
    assert.equal(WC.sameSound(pair[0], pair[1]), false, pair[0] + ' ≠ ' + pair[1] + ' (종성 다름)');
  });
  // 소리 나는 대로 바뀌지 않는 짝은 그대로 다른 글자
  [['낙', '악'], ['난', '안'], ['나', '아'], ['로', '오'], ['레', '에'], ['래', '애'], ['락', '악'], ['력', '악']]
    .forEach(function (pair) {
      assert.equal(WC.sameSound(pair[0], pair[1]), false, pair[0] + ' ≠ ' + pair[1]);
    });
});

test('끝말잇기 두음법칙: 이어지는 글자 안내에 쓸 첫소리 목록이 맞다', function () {
  assert.deepEqual(WC.allowedStarts('력'), ['력', '역']);
  assert.deepEqual(WC.allowedStarts('락'), ['락', '낙']);
  assert.deepEqual(WC.allowedStarts('란'), ['란', '난']);
  assert.deepEqual(WC.allowedStarts('리'), ['리', '이']);
  // 사전에 ㄴ·ㄹ 로 시작하는 낱말이 없는 글자는 자기 자신만 안내합니다.
  assert.deepEqual(WC.allowedStarts('악'), ['악']);
  assert.deepEqual(WC.allowedStarts('여'), ['여'], '사전에 ‘녀·려’로 시작하는 낱말 없음');
  assert.deepEqual(WC.allowedStarts('력', false), ['력']);

  assert.equal(WC.syllableLabel('력'), '력(역)');
  assert.equal(WC.syllableLabel('락'), '락(낙)');
  assert.equal(WC.syllableLabel('란'), '란(난)');
  assert.equal(WC.syllableLabel('악'), '악');
  assert.equal(WC.syllableLabel('과'), '과');
  assert.equal(WC.syllableLabel('력', false), '력');
});

/* ---------------- 실제 낱말 잇기 ---------------- */

test('끝말잇기 두음법칙: 받침이 있는 글자도 소리 나는 대로 이어 말할 수 있다', function () {
  [['실력', '역사'], ['계란', '난로'], ['가락', '낙서'], ['손녀', '여행'], ['법률', '율동']].forEach(function (pair) {
    const game = game2();
    const first = game.say('a', { text: pair[0] });
    assert.equal(first.ok, true, pair[0] + ' 내기: ' + JSON.stringify(first));
    const second = game.say('b', { text: pair[1] });
    assert.equal(second.ok, true, '“' + pair[0] + '” 다음에 “' + pair[1] + '”: ' + JSON.stringify(second));
  });
});

test('끝말잇기 두음법칙: 받침을 떼어 낸 다른 낱말은 거절한다 (전에는 통과하던 것)', function () {
  [
    ['음악', '낙서'],      // 악 ≠ 낙
    ['난로', '오리'],      // 로 ≠ 오
    ['하나', '아이스크림'], // 나 ≠ 아
    ['계란', '안경']       // 란 ≠ 안
  ].forEach(function (pair) {
    const game = after(pair[0]);
    const result = game.say('b', { text: pair[1] });
    assert.equal(result.ok, false, '“' + pair[0] + '” 다음에 “' + pair[1] + '”는 안 됨');
    assert.equal(result.reason, 'wrong_start');
    assert.equal(result.required, pair[0].charAt(pair[0].length - 1));
  });
});

test('끝말잇기 두음법칙: 화면에 이어 글자와 함께 바뀐 첫소리를 보여 준다', function () {
  const game = game2();
  game.say('a', { text: '실력' });
  const state = game.stateFor('b');
  assert.equal(state.required, '력');
  assert.equal(state.requiredLabel, '력(역)');
  assert.deepEqual(state.starts, ['력', '역']);
  assert.equal(state.allowDueum, true);
  assert.match(game.log.map(function (row) { return row.text; }).join(' '), /두음법칙 인정/);

  const bad = game.say('b', { text: '노래' });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'wrong_start');
  assert.equal(bad.required, '력');
  assert.deepEqual(bad.starts, ['력', '역'], '거절 안내에도 이어 글자를 함께 보냄');

  // 낸 뒤에도 안내가 이어진다: 음악 → 악
  const g2 = game2();
  const ok = g2.say('a', { text: '음악' });
  assert.equal(ok.nextLabel, '악');
  assert.deepEqual(ok.starts, ['악']);
});

test('끝말잇기 두음법칙: 한방 단어·낼 수 있는 낱말 수도 두음법칙을 따른다', function () {
  // 가락은 ‘락’으로 끝나고 사전에 락… 낱말은 없지만 낙… 낱말이 있어 이어 말할 수 있습니다.
  assert.equal(WC.isPlayable('가락', new Set()), true);
  assert.equal(WC.isPlayable('가락', new Set(), false), false, '두음법칙을 끄면 이을 낱말 없음');
  assert.equal(WC.playableCount('락', new Set()) > 0, true);
  assert.equal(WC.playableCount('락', new Set(), false), 0);
  // 두음법칙 묶음이 다른 글자를 섞지 않는다
  assert.ok(WC.followers('악', new Set()).every(function (w) { return w.charAt(0) === '악'; }));
  assert.ok(WC.followers('락', new Set()).every(function (w) { return w.charAt(0) === '락' || w.charAt(0) === '낙'; }));
});

/* ---------------- 설정 끄기 ---------------- */

test('끝말잇기 두음법칙: 방장이 끄면 끝 글자를 그대로 시작해야 한다', function () {
  const off = after('실력', { options: { seconds: 20, allowDueum: false } });
  assert.equal(off.allowDueum, false);
  assert.equal(off.stateFor('b').requiredLabel, '력', '바뀐 첫소리 없이 보여 줌');
  assert.deepEqual(off.stateFor('b').starts, ['력']);
  const blocked = off.say('b', { text: '역사' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'wrong_start');

  // 글자 그대로 이어지는 낱말은 그대로 됩니다.
  const plain = game2({ options: { seconds: 20, allowDueum: false } });
  assert.equal(plain.say('a', { text: '음악' }).ok, true);
  assert.equal(plain.say('b', { text: '악기' }).ok, true);

  // 화면·서버가 보내는 문자열·숫자도 꺼짐으로 알아듣습니다.
  assert.equal(game2({ options: { seconds: 20, allowDueum: 'false' } }).allowDueum, false);
  assert.equal(game2({ options: { seconds: 20, allowDueum: 0 } }).allowDueum, false);
  assert.equal(game2({ options: { seconds: 20, allowDueum: true } }).allowDueum, true);
  assert.equal(game2().allowDueum, true, '기본값은 허용');
});

/* ---------------- 봇 ---------------- */

test('끝말잇기 두음법칙: 봇은 켜든 끄든 규칙에 맞는 낱말만 낸다', function () {
  [true, false].forEach(function (allowDueum) {
    const game = new WC.Game([
      { id: 'a', name: '봇1', isBot: true },
      { id: 'b', name: '봇2', isBot: true },
      { id: 'c', name: '봇3', isBot: true }
    ], { options: { seconds: 20, allowDueum: allowDueum } });
    const driver = new WC.BotDriver(game);
    let guard = 0;
    let dueumHits = 0;
    while (game.status === 'playing' && guard < 200) {
      guard += 1;
      const action = driver.tick();
      if (!action) break;
      if (action.action !== 'say') {
        game.giveUp(action.playerId);
        continue;
      }
      const required = game.requiredSyllable();
      const word = action.payload.text;
      if (required !== null) {
        assert.equal(WC.sameSound(word.charAt(0), required, allowDueum), true,
          '봇 낱말 “' + word + '” 이어 글자 “' + required + '” (두음법칙 ' + allowDueum + ')');
        if (word.charAt(0) !== required) dueumHits += 1;
      }
      const result = game.say(action.playerId, action.payload);
      assert.equal(result.ok, true, JSON.stringify(result));
    }
    assert.equal(game.status, 'finished', '봇끼리 끝까지 둠 (두음법칙 ' + allowDueum + ')');
    assert.ok(guard < 200);
    if (allowDueum === false) assert.equal(dueumHits, 0, '끄면 첫 글자를 바꾸지 않음');
  });
});
