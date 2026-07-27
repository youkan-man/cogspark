const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const htmlPath = path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

function textNode(value) {
  let text = String(value);
  return Object.defineProperty({}, 'textContent', {
    enumerable: true,
    get() { return text; },
    set(nextValue) { text = String(nextValue); }
  });
}

function runGameScript() {
  const count = textNode('0');
  const speed = textNode('8');
  const status = textNode('The workshop hums quietly.');
  const workbench = {
    appended: [],
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    append(node) { this.appended.push(node); }
  };
  const buttons = Array.from({ length: 3 }, () => ({ listener: null, addEventListener(type, listener) {
    assert.equal(type, 'click');
    this.listener = listener;
  }}));
  const rootStyle = { values: {}, setProperty(name, value) { this.values[name] = value; } };
  const document = {
    querySelector(selector) {
      return {
        '#gear-count': count,
        '#speed-count': speed,
        '#status': status,
        '#workbench': workbench
      }[selector];
    },
    querySelectorAll(selector) {
      assert.equal(selector, '.gear-button');
      return buttons;
    },
    createElement(tag) {
      return {
        tagName: tag,
        className: '',
        textContent: '',
        style: {},
        addEventListener() {},
        remove() { this.removed = true; }
      };
    },
    documentElement: { style: rootStyle }
  };

  const script = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(script, 'the game script should be embedded in index.html');
  vm.runInNewContext(script[1], { document });
  return { count, speed, status, workbench, buttons, rootStyle };
}

test('index.html is a standalone browser document with multiple 3D-styled gears', () => {
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<meta[^>]+name=["']viewport["']/i);
  assert.match(html, /class=["'][^"']*gear-button/);
  assert.equal((html.match(/class=["'][^"']*gear-button/g) || []).length, 3);
  assert.match(html, /<svg[^>]+class=["'][^"']*gear/);
  assert.match(html, /radialGradient/);
  assert.match(html, /drop-shadow/);
  assert.match(html, /@keyframes\s+turn/);
  assert.match(html, /animation:\s*turn/);
});

test('clicking any gear increases the displayed gear count and RPM', () => {
  const game = runGameScript();
  assert.ok(game.buttons.every(button => button.listener), 'every gear must be clickable');

  game.buttons[0].listener({ clientX: 10, clientY: 20 });
  assert.equal(game.count.textContent, '1');
  assert.equal(game.speed.textContent, '10');
  assert.equal(game.rootStyle.values['--speed'], '6s');
  assert.equal(game.status.textContent, 'More brass, more power.');

  game.buttons[2].listener({ clientX: 30, clientY: 40 });
  assert.equal(game.count.textContent, '2');
  assert.equal(game.speed.textContent, '12');
  assert.equal(game.rootStyle.values['--speed'], '5s');
  assert.equal(game.workbench.appended.length, 2);
  assert.ok(game.workbench.appended.every(pop => pop.textContent === '+1 GEAR'));
});
