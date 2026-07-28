const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const htmlPath = path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

function textNode(value) {
  let text = String(value);
  return {
    get textContent() { return text; },
    set textContent(nextValue) { text = String(nextValue); },
    dataset: {}
  };
}

function styleStub() {
  return {
    values: {},
    setProperty(name, value) { this.values[name] = String(value); }
  };
}

function elementStub(tagName) {
  return {
    tagName,
    className: '',
    type: '',
    textContent: '',
    innerHTML: '',
    disabled: false,
    dataset: {},
    attributes: {},
    children: [],
    listeners: {},
    style: styleStub(),
    addEventListener(type, listener) { this.listeners[type] = listener; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    append(child) { child.parentNode = this; this.children.push(child); },
    contains(child) { return this.children.includes(child); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 240 }; },
    remove() { this.removed = true; },
    closest(selector) {
      return selector === '.gear-button' && this.className === 'gear-button' ? this : null;
    }
  };
}

function runGameScript(options = {}) {
  const nodes = {
    '#currency-count': textNode('0'),
    '#click-income': textNode('1'),
    '#passive-income': textNode('0'),
    '#load-count': textNode('0 / 3'),
    '#gear-count': textNode('1'),
    '#speed-count': textNode('8'),
    '#status': textNode('The workshop hums quietly.'),
    '#momentum-count': textNode('0 / 20'),
    '#momentum-multiplier': textNode('1×'),
    '#momentum-progress': elementStub('progress'),
    '#momentum-progress-text': textNode('5 clicks to 2×'),
    '#momentum-expiry': textNode('Build momentum to prime the flywheel.'),
    '.machine': elementStub('section'),
    '#workbench': elementStub('div'),
    '#gear-assembly': elementStub('div'),
    '#add-gear': elementStub('button'),
    '#gear-cost': textNode('Next gear: 12 brass'),
    '#gear-added': textNode('Added gears: 0'),
    '#add-load': elementStub('button'),
    '#remove-load': elementStub('button'),
    '#load-cost': textNode('Next load: 10 brass'),
    '#evolution-stage': textNode('Foundry spark'),
    '#evolution-description': textNode('A single brass gear starts the line.'),
    '#gear-purchase-card': elementStub('article'), '#gear-purchase-state': textNode('Need 12 more brass.'),
    '#load-purchase-card': elementStub('article'), '#load-purchase-state': textNode('Need 10 more brass.'),
    '#click-upgrade-card': elementStub('article'), '#click-upgrade-level': textNode('Level 0 / 3'), '#click-upgrade-effect': textNode('Current: +0 brass per click'), '#click-upgrade-cost': textNode('Next: 20 brass'), '#click-upgrade-state': textNode('Need 20 more brass.'), '#buy-click-upgrade': elementStub('button'),
    '#passive-upgrade-card': elementStub('article'), '#passive-upgrade-level': textNode('Level 0 / 3'), '#passive-upgrade-effect': textNode('Current: +0 passive brass / sec'), '#passive-upgrade-cost': textNode('Next: 30 brass'), '#passive-upgrade-state': textNode('Need 30 more brass.'), '#buy-passive-upgrade': elementStub('button'),
    '#momentum-upgrade-card': elementStub('article'), '#momentum-upgrade-level': textNode('Level 0 / 3'), '#momentum-upgrade-effect': textNode('Current: 2.0s hold before decay'), '#momentum-upgrade-cost': textNode('Next: 25 brass'), '#momentum-upgrade-state': textNode('Need 25 more brass.'), '#buy-momentum-upgrade': elementStub('button'),
    '#work-order-number': textNode('Order 1 of 4'), '#work-order-title': textNode('Fill the brass bins'), '#work-order-description': textNode('Craft 100 brass from clicks or the workshop line.'), '#work-order-progress': elementStub('progress'), '#work-order-progress-text': textNode('0 / 100 brass crafted'), '#work-order-reward': textNode('Reward: 30 brass'), '#work-order-next': textNode('Next: Set a steady rhythm.'), '#work-order-state': textNode('In progress'), '.orders-panel': elementStub('section'), '#claim-work-order': elementStub('button'), '#total-earned': textNode('0'), '#click-count': textNode('0')
  };
  const assembly = nodes['#gear-assembly'];
  const workbench = nodes['#workbench'];
  workbench.appended = [];
  workbench.append = function append(node) {
    node.parentNode = this;
    this.appended.push(node);
  };
  const rootStyle = styleStub();
  const clock = { now: 0 };
  let intervalCallback;
  const document = {
    querySelector(selector) {
      if (!(selector in nodes)) throw new Error(`Unexpected selector: ${selector}`);
      return nodes[selector];
    },
    createElement(tagName) { return elementStub(tagName); },
    documentElement: { style: rootStyle }
  };
  const window = {
    matchMedia() { return { matches: options.reducedMotion === true }; },
    setInterval(callback, delay) {
      assert.equal(delay, 1000);
      intervalCallback = callback;
      return 1;
    }
  };
  const scriptStart = html.indexOf('<script>');
  const scriptEnd = html.indexOf('</script>', scriptStart);
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, 'the game script should be embedded in index.html');
  vm.runInNewContext(html.slice(scriptStart + '<script>'.length, scriptEnd), {
    document,
    window,
    Date: { now: () => clock.now }
  });

  const controls = {
    addGear: nodes['#add-gear'], addLoad: nodes['#add-load'], removeLoad: nodes['#remove-load'],
    buyClickUpgrade: nodes['#buy-click-upgrade'], buyPassiveUpgrade: nodes['#buy-passive-upgrade'], buyMomentumUpgrade: nodes['#buy-momentum-upgrade'], claimWorkOrder: nodes['#claim-work-order']
  };
  const gears = () => assembly.children.filter(node => node.className === 'gear-button');
  return {
    nodes,
    assembly,
    workbench,
    rootStyle,
    clock,
    controls,
    gears,
    clickGear(index = 0) {
      const gear = gears()[index];
      assert.ok(gear, `gear ${index + 1} should exist`);
      workbench.listeners.click({ target: gear, clientX: 10, clientY: 20 });
    },
    setTime(now) { this.clock.now = now; },
    advanceTime(milliseconds) { this.clock.now += milliseconds; },
    tick() {
      assert.equal(typeof intervalCallback, 'function', 'the passive income timer should be registered');
      intervalCallback();
    }
  };
}

function text(game, selector) {
  return game.nodes[selector].textContent;
}

function numberText(game, selector) {
  return Number(text(game, selector));
}

function purchaseCost(game, selector) {
  const match = text(game, selector).match(/(\d+(?:\.\d+)?) brass/);
  assert.ok(match, `${selector} should advertise a brass cost`);
  return Number(match[1]);
}

function earnUntilAffordable(game, costSelector) {
  const cost = purchaseCost(game, costSelector);
  let clicks = 0;
  while (numberText(game, '#currency-count') < cost) {
    game.clickGear();
    clicks += 1;
    assert.ok(clicks < 1000, `${costSelector} should become affordable`);
  }
  return {
    cost,
    fundedBalance: numberText(game, '#currency-count')
  };
}

test('the standalone document exposes the clicker, load, evolution, and accessible gear structure', () => {
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<meta[^>]+viewport/i);
  assert.match(html, /id=[^>]*currency-count/);
  assert.match(html, /id=[^>]*add-gear/);
  assert.match(html, /id=[^>]*add-load/);
  assert.match(html, /id=[^>]*evolution-stage/);
  assert.ok(html.includes('.gear-button'));
  assert.ok(html.includes('<svg class='));
  assert.ok(html.includes('gear-shape'));
  assert.ok(html.includes('radialGradient'));
  assert.ok(html.includes('drop-shadow'));
  assert.ok(html.includes('@keyframes turn'));
  assert.ok(html.includes('animation: turn var(--duration)'));
  assert.ok(html.includes('prefers-reduced-motion'));
  assert.match(html, /aria-live=[^>]+polite/);
  assert.match(html, /<progress[^>]*id=["']momentum-progress["'][^>]*aria-label=/);
  assert.match(html, /id=["']status["'][^>]*role=["']status["'][^>]*aria-live=["']polite["']/);
  assert.match(html, /<button[^>]+type=["']button["']/);
  assert.match(html, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.pop\s*\{\s*animation:\s*none/);
});

test('the workshop starts with one gear, disabled unfunded purchases, and the first evolution stage', () => {
  const game = runGameScript();
  assert.equal(text(game, '#currency-count'), '0');
  assert.equal(text(game, '#click-income'), '1 brass');
  assert.equal(text(game, '#passive-income'), '0 brass');
  assert.equal(text(game, '#momentum-count'), '0 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '1×');
  assert.equal(game.nodes['#momentum-progress'].max, 5);
  assert.equal(game.nodes['#momentum-progress'].value, 0);
  assert.equal(text(game, '#momentum-progress-text'), '5 clicks to 2×');
  assert.equal(text(game, '#momentum-expiry'), 'Build momentum to prime the flywheel.');
  assert.equal(text(game, '#load-count'), '0 / 3');
  assert.equal(text(game, '#gear-count'), '1');
  assert.equal(text(game, '#speed-count'), '8');
  assert.equal(text(game, '#gear-cost'), 'Next gear: 12 brass');
  assert.equal(text(game, '#load-cost'), 'Next load: 10 brass');
  assert.equal(text(game, '#evolution-stage'), 'Foundry spark');
  assert.equal(game.nodes['.machine'].dataset.stage, 'spark');
  assert.equal(game.nodes['#add-gear'].textContent, 'Add gear · 12 brass');
  assert.equal(game.nodes['#add-gear'].disabled, true);
  assert.equal(game.nodes['#add-load'].disabled, true);
  assert.equal(game.nodes['#remove-load'].disabled, true);
  assert.equal(game.assembly.children.length, 1);
  const gear = game.gears()[0];
  assert.equal(gear.type, 'button');
  assert.equal(gear.dataset.gearIndex, '1');
  assert.equal(gear.style.values['--direction'], 'normal');
  assert.equal(gear.style.values['--duration'], '7.5s');
  assert.equal(game.rootStyle.values['--speed'], '7.5s');
  assert.match(gear.attributes['aria-label'], /Gear 1/);
});

test('momentum changes multiplier at every five-click boundary and stops at 5x', () => {
  const game = runGameScript();
  const boundaries = [
    { clicks: 4, momentum: 4, multiplier: 1, currency: 4 },
    { clicks: 5, momentum: 5, multiplier: 2, currency: 6 },
    { clicks: 9, momentum: 9, multiplier: 2, currency: 14 },
    { clicks: 10, momentum: 10, multiplier: 3, currency: 17 },
    { clicks: 14, momentum: 14, multiplier: 3, currency: 29 },
    { clicks: 15, momentum: 15, multiplier: 4, currency: 33 },
    { clicks: 19, momentum: 19, multiplier: 4, currency: 49 },
    { clicks: 20, momentum: 20, multiplier: 5, currency: 54 }
  ];

  boundaries.forEach(boundary => {
    while (text(game, '#momentum-count') !== `${boundary.momentum} / 20`) game.clickGear();
    assert.equal(numberText(game, '#currency-count'), boundary.currency);
    assert.equal(text(game, '#momentum-multiplier'), `${boundary.multiplier}×`);
    assert.equal(text(game, '#click-income'), `${boundary.multiplier} brass`);
    assert.equal(game.nodes['#momentum-progress'].value, boundary.momentum === 20 ? 5 : boundary.momentum % 5);
  });

  game.clickGear();
  assert.equal(numberText(game, '#currency-count'), 59);
  assert.equal(text(game, '#momentum-count'), '20 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '5×');
  assert.equal(text(game, '#momentum-progress-text'), 'Maximum 5× multiplier reached');
  assert.equal(game.nodes['#momentum-progress'].value, 5);
  assert.equal(game.nodes['#momentum-progress'].max, 5);
  assert.equal(game.nodes['#momentum-progress'].attributes['aria-valuetext'], 'Maximum multiplier reached');
});

test('momentum holds through its grace period, decays one step at a time, and returns to zero', () => {
  const game = runGameScript();
  for (let click = 0; click < 15; click += 1) game.clickGear();

  game.setTime(1999);
  game.tick();
  assert.equal(text(game, '#momentum-count'), '15 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '4×');

  game.setTime(2000);
  game.tick();
  assert.equal(text(game, '#momentum-count'), '14 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '3×');
  assert.equal(text(game, '#momentum-progress-text'), '1 clicks to 4×');

  [3000, 4000, 5000].forEach((now, index) => {
    game.setTime(now);
    game.tick();
    assert.equal(text(game, '#momentum-count'), `${13 - index} / 20`);
    assert.equal(text(game, '#momentum-multiplier'), '3×');
  });

  game.setTime(16000);
  game.tick();
  assert.equal(text(game, '#momentum-count'), '0 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '1×');
  assert.equal(text(game, '#click-income'), '1 brass');
  assert.equal(text(game, '#momentum-progress-text'), '5 clicks to 2×');
  assert.equal(text(game, '#momentum-expiry'), 'Build momentum to prime the flywheel.');
});

test('clicking any installed gear increases brass, refreshes income text, and shows a removable popup', () => {
  const game = runGameScript();
  game.clickGear();
  assert.equal(text(game, '#currency-count'), '1');
  assert.equal(text(game, '#click-income'), '1 brass');
  assert.equal(text(game, '#passive-income'), '0 brass');
  assert.equal(text(game, '#momentum-count'), '1 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '1×');
  assert.equal(game.nodes['#momentum-progress'].value, 1);
  assert.equal(text(game, '#momentum-progress-text'), '4 clicks to 2×');
  assert.equal(text(game, '#momentum-expiry'), 'Momentum holds for 2.0s.');
  assert.equal(text(game, '#status'), '+1 brass at 1× momentum. Keep the flywheel turning.');
  assert.equal(game.workbench.appended.length, 1);
  const popup = game.workbench.appended[0];
  assert.equal(popup.textContent, '+1 BRASS · 1×');
  assert.equal(popup.style.left, '10px');
  assert.equal(popup.style.top, '20px');
  assert.equal(typeof popup.listeners.animationend, 'function');
  popup.listeners.animationend();
  assert.equal(popup.removed, true);
  assert.equal(game.gears()[0].attributes['aria-label'], 'Gear 1. Click to collect 1 brass at 1× momentum.');
});

test('momentum crosses multiplier boundaries and decays from a deterministic clock', () => {
  const game = runGameScript();
  for (let click = 0; click < 4; click += 1) game.clickGear();
  assert.equal(text(game, '#momentum-count'), '4 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '1×');
  assert.equal(text(game, '#click-income'), '1 brass');

  game.clickGear();
  assert.equal(text(game, '#currency-count'), '6');
  assert.equal(text(game, '#momentum-count'), '5 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '2×');
  assert.equal(text(game, '#click-income'), '2 brass');
  assert.equal(game.nodes['#momentum-progress'].value, 0);
  assert.equal(text(game, '#momentum-progress-text'), '5 clicks to 3×');
  assert.equal(game.gears()[0].attributes['aria-label'], 'Gear 1. Click to collect 2 brass at 2× momentum.');

  game.setTime(1999);
  game.tick();
  assert.equal(text(game, '#momentum-count'), '5 / 20');
  game.setTime(2000);
  game.tick();
  assert.equal(text(game, '#momentum-count'), '4 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '1×');
  assert.equal(text(game, '#momentum-progress-text'), '1 clicks to 2×');
  assert.equal(text(game, '#momentum-expiry'), 'Decays in 1.0s.');

  game.setTime(6000);
  game.tick();
  assert.equal(text(game, '#momentum-count'), '0 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '1×');
  assert.equal(text(game, '#momentum-progress-text'), '5 clicks to 2×');
  assert.equal(text(game, '#momentum-expiry'), 'Build momentum to prime the flywheel.');
});

test('load consumes brass, raises click and passive income, slows rotation, and respects its limits', () => {
  const game = runGameScript();
  game.controls.addLoad.listeners.click();
  assert.equal(text(game, '#load-count'), '0 / 3');
  assert.equal(text(game, '#currency-count'), '0');

  const firstPurchase = earnUntilAffordable(game, '#load-cost');
  assert.equal(game.controls.addLoad.disabled, false);
  game.controls.addLoad.listeners.click();
  assert.equal(numberText(game, '#currency-count'), firstPurchase.fundedBalance - firstPurchase.cost);
  assert.equal(text(game, '#load-count'), '1 / 3');
  assert.equal(text(game, '#click-income'), '6 brass');
  assert.equal(text(game, '#passive-income'), '1 brass');
  assert.equal(text(game, '#speed-count'), '6');
  assert.equal(game.rootStyle.values['--speed'], '10s');
  assert.match(text(game, '#status'), /Income is higher; rotation is now 6 RPM/);
  game.tick();
  assert.equal(numberText(game, '#currency-count'), firstPurchase.fundedBalance - firstPurchase.cost + 1);

  const secondPurchase = earnUntilAffordable(game, '#load-cost');
  game.controls.addLoad.listeners.click();
  assert.equal(numberText(game, '#currency-count'), secondPurchase.fundedBalance - secondPurchase.cost);
  assert.equal(text(game, '#load-count'), '2 / 3');
  assert.equal(text(game, '#click-income'), '15 brass');
  assert.equal(text(game, '#passive-income'), '2 brass');
  assert.equal(text(game, '#speed-count'), '4');
  assert.equal(text(game, '#load-cost'), 'Next load: 70 brass');

  const thirdPurchase = earnUntilAffordable(game, '#load-cost');
  game.controls.addLoad.listeners.click();
  assert.equal(numberText(game, '#currency-count'), thirdPurchase.fundedBalance - thirdPurchase.cost);
  assert.equal(text(game, '#load-count'), '3 / 3');
  assert.equal(text(game, '#click-income'), '28 brass');
  assert.equal(text(game, '#passive-income'), '3 brass');
  assert.equal(text(game, '#speed-count'), '2');
  assert.equal(game.controls.addLoad.disabled, true);
  assert.equal(game.controls.addLoad.textContent, 'Maximum load reached');
  assert.equal(text(game, '#load-cost'), 'Load capacity reached');
  const currencyAtLimit = text(game, '#currency-count');
  game.controls.addLoad.listeners.click();
  assert.equal(text(game, '#currency-count'), currencyAtLimit);
  assert.equal(text(game, '#load-count'), '3 / 3');

  game.controls.removeLoad.listeners.click();
  assert.equal(text(game, '#load-count'), '2 / 3');
  assert.equal(text(game, '#speed-count'), '4');
  assert.equal(game.controls.removeLoad.disabled, false);
});

test('momentum compounds load click income, leaves passive income independent, and preserves purchase limits', () => {
  const game = runGameScript();
  for (let click = 0; click < 20; click += 1) game.clickGear();
  assert.equal(numberText(game, '#currency-count'), 54);
  assert.equal(text(game, '#momentum-multiplier'), '5×');

  game.controls.addLoad.listeners.click();
  assert.equal(numberText(game, '#currency-count'), 44);
  assert.equal(text(game, '#load-count'), '1 / 3');
  assert.equal(text(game, '#click-income'), '15 brass');
  assert.equal(text(game, '#passive-income'), '1 brass');

  const balanceBeforePassiveTick = numberText(game, '#currency-count');
  game.tick();
  assert.equal(numberText(game, '#currency-count'), balanceBeforePassiveTick + 1);
  assert.equal(text(game, '#passive-income'), '1 brass');

  const balanceBeforeGear = numberText(game, '#currency-count');
  game.controls.addGear.listeners.click();
  assert.equal(numberText(game, '#currency-count'), balanceBeforeGear - 12);
  assert.equal(text(game, '#gear-count'), '2');
  assert.match(game.gears()[1].attributes['aria-label'], /collect 15 brass at 5× momentum/);

  const firstAdditionalLoad = earnUntilAffordable(game, '#load-cost');
  game.controls.addLoad.listeners.click();
  assert.equal(numberText(game, '#currency-count'), firstAdditionalLoad.fundedBalance - firstAdditionalLoad.cost);
  assert.equal(text(game, '#load-count'), '2 / 3');
  assert.equal(text(game, '#click-income'), '25 brass');
  assert.equal(text(game, '#passive-income'), '2 brass');

  const finalLoad = earnUntilAffordable(game, '#load-cost');
  game.controls.addLoad.listeners.click();
  assert.equal(numberText(game, '#currency-count'), finalLoad.fundedBalance - finalLoad.cost);
  assert.equal(text(game, '#load-count'), '3 / 3');
  assert.equal(text(game, '#click-income'), '35 brass');
  assert.equal(text(game, '#passive-income'), '3 brass');
  assert.equal(game.controls.addLoad.disabled, true);

  const balanceAtLoadLimit = numberText(game, '#currency-count');
  game.controls.addLoad.listeners.click();
  assert.equal(numberText(game, '#currency-count'), balanceAtLoadLimit);
  assert.equal(text(game, '#load-count'), '3 / 3');

  const buyGear = () => {
    const purchase = earnUntilAffordable(game, '#gear-cost');
    game.controls.addGear.listeners.click();
    assert.equal(numberText(game, '#currency-count'), purchase.fundedBalance - purchase.cost);
  };
  buyGear();
  buyGear();
  buyGear();
  assert.equal(text(game, '#gear-count'), '5');
  assert.equal(game.controls.addGear.disabled, true);
  const balanceAtGearLimit = numberText(game, '#currency-count');
  game.controls.addGear.listeners.click();
  assert.equal(numberText(game, '#currency-count'), balanceAtGearLimit);
  assert.equal(text(game, '#gear-count'), '5');
  assert.equal(text(game, '#momentum-count'), '20 / 20');
  assert.equal(text(game, '#momentum-multiplier'), '5×');
});

test('adding a gear spends the advertised cost, installs an adjacent counter-rotating gear, and keeps it clickable', () => {
  const game = runGameScript();
  game.controls.addGear.listeners.click();
  assert.equal(text(game, '#gear-count'), '1');
  assert.equal(text(game, '#currency-count'), '0');
  assert.match(text(game, '#status'), /Need 12 more brass/);

  const purchase = earnUntilAffordable(game, '#gear-cost');
  assert.equal(purchase.cost, 12);
  assert.equal(game.controls.addGear.disabled, false);
  game.controls.addGear.listeners.click();

  assert.equal(numberText(game, '#currency-count'), purchase.fundedBalance - purchase.cost);
  assert.equal(text(game, '#gear-count'), '2');
  assert.equal(text(game, '#gear-added'), 'Added gears: 1');
  assert.equal(text(game, '#gear-cost'), 'Next gear: 36 brass');
  const gears = game.gears();
  assert.equal(gears.length, 2);
  assert.equal(gears[0].style.values['--direction'], 'normal');
  assert.equal(gears[1].style.values['--direction'], 'reverse');
  assert.equal(gears[0].style.values['--x'], '19.74%');
  assert.equal(gears[1].style.values['--x'], '42.09%');
  assert.equal(gears[0].style.values['--y'], gears[1].style.values['--y']);
  assert.ok(Number.parseFloat(gears[1].style.values['--size']) < Number.parseFloat(gears[0].style.values['--size']));
  assert.ok(gears[1].innerHTML.includes('svg'));
  assert.match(gears[1].attributes['aria-label'], /Gear 2.*collect 2 brass at 2× momentum/);

  game.clickGear(1);
  assert.equal(text(game, '#currency-count'), String(purchase.fundedBalance - purchase.cost + 2));
  assert.equal(text(game, '#status'), '+2 brass at 2× momentum. Keep the flywheel turning.');
});

function assertInterlocking(gears) {
  const points = gears.map(gear => ({
    x: Number.parseFloat(gear.style.values['--x']),
    y: Number.parseFloat(gear.style.values['--y']) * 10 / 19,
    radius: Number.parseFloat(gear.style.values['--size']) / 2
  }));
  for (let index = 1; index < points.length; index += 1) {
    const dx = points[index].x - points[index - 1].x;
    const dy = points[index].y - points[index - 1].y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    assert.ok(distance <= points[index].radius + points[index - 1].radius + 0.01, `gears ${index} and ${index + 1} should touch`);
  }
}

test('gear purchases progress through coupled and masterwork evolution while preserving mesh geometry and speed ratios', () => {
  const game = runGameScript();
  const buyNext = () => {
    const purchase = earnUntilAffordable(game, '#gear-cost');
    assert.equal(game.controls.addGear.disabled, false);
    game.controls.addGear.listeners.click();
    assert.equal(numberText(game, '#currency-count'), purchase.fundedBalance - purchase.cost);
  };

  buyNext();
  buyNext();
  assert.equal(text(game, '#gear-count'), '3');
  assert.equal(game.nodes['.machine'].dataset.stage, 'coupled');
  assert.equal(text(game, '#evolution-stage'), 'Coupled drive');
  assert.match(text(game, '#evolution-description'), /linked gears gain stronger rims/);

  buyNext();
  assert.equal(text(game, '#gear-count'), '4');
  assert.equal(game.nodes['.machine'].dataset.stage, 'coupled');

  buyNext();
  assert.equal(text(game, '#gear-count'), '5');
  assert.equal(text(game, '#gear-added'), 'Added gears: 4');
  assert.equal(game.nodes['.machine'].dataset.stage, 'masterwork');
  assert.equal(text(game, '#evolution-stage'), 'Polished works');
  assert.match(text(game, '#evolution-description'), /finished train/);
  assert.equal(text(game, '#speed-count'), '16');
  assert.equal(game.rootStyle.values['--speed'], '3.75s');
  assert.equal(game.controls.addGear.disabled, true);
  assert.equal(game.controls.addGear.textContent, 'Assembly complete');
  assert.equal(text(game, '#gear-cost'), 'All five gear slots are engaged');

  const gears = game.gears();
  assert.equal(gears.length, 5);
  assertInterlocking(gears);
  const firstSize = Number.parseFloat(gears[0].style.values['--size']);
  const firstDuration = Number.parseFloat(gears[0].style.values['--duration']);
  gears.forEach((gear, index) => {
    assert.equal(gear.style.values['--direction'], index % 2 ? 'reverse' : 'normal');
    assert.equal(gear.style.values['--tone'], '#cf8b38');
    assert.equal(gear.attributes['aria-label'], `Gear ${index + 1}. Click to collect 5 brass at 5× momentum.`);
    const size = Number.parseFloat(gear.style.values['--size']);
    const duration = Number.parseFloat(gear.style.values['--duration']);
    assert.ok(Math.abs(duration / firstDuration - size / firstSize) < 0.00001, `gear ${index + 1} duration should follow its diameter`);
  });
});

test('upgrade specialties expose purchase state, escalating prices, and distinct effects', () => {
  const clickGame = runGameScript();
  assert.equal(clickGame.controls.buyClickUpgrade.disabled, true);
  assert.equal(clickGame.nodes['#click-upgrade-card'].dataset.state, 'shortfall');
  assert.match(text(clickGame, '#click-upgrade-state'), /Need 20 more brass/);
  const clickFunding = earnUntilAffordable(clickGame, '#click-upgrade-cost');
  assert.equal(clickGame.controls.buyClickUpgrade.disabled, false);
  assert.equal(clickGame.controls.buyClickUpgrade.dataset.purchaseState, 'ready');
  clickGame.controls.buyClickUpgrade.listeners.click();
  assert.equal(numberText(clickGame, '#currency-count'), clickFunding.fundedBalance - 20);
  assert.equal(text(clickGame, '#click-upgrade-level'), 'Level 1 / 3');
  assert.equal(text(clickGame, '#click-upgrade-effect'), 'Current: +1 brass per click');
  assert.equal(text(clickGame, '#click-upgrade-cost'), 'Next: 50 brass');
  clickGame.setTime(16000); clickGame.tick();
  assert.equal(text(clickGame, '#click-income'), '2 brass');
  const afterReset = numberText(clickGame, '#currency-count'); clickGame.clickGear();
  assert.equal(numberText(clickGame, '#currency-count'), afterReset + 2);

  const passiveGame = runGameScript();
  const passiveFunding = earnUntilAffordable(passiveGame, '#passive-upgrade-cost');
  passiveGame.controls.buyPassiveUpgrade.listeners.click();
  assert.equal(numberText(passiveGame, '#currency-count'), passiveFunding.fundedBalance - 30);
  assert.equal(text(passiveGame, '#passive-upgrade-level'), 'Level 1 / 3');
  assert.equal(text(passiveGame, '#passive-upgrade-effect'), 'Current: +1 passive brass / sec');
  assert.equal(text(passiveGame, '#passive-upgrade-cost'), 'Next: 75 brass');
  const beforePassiveTick = numberText(passiveGame, '#currency-count'); passiveGame.tick();
  assert.equal(numberText(passiveGame, '#currency-count'), beforePassiveTick + 1);
  assert.equal(text(passiveGame, '#passive-income'), '1 brass');
  assert.equal(text(passiveGame, '#click-income'), '4 brass');

  const momentumGame = runGameScript();
  const momentumFunding = earnUntilAffordable(momentumGame, '#momentum-upgrade-cost');
  momentumGame.controls.buyMomentumUpgrade.listeners.click();
  assert.equal(numberText(momentumGame, '#currency-count'), momentumFunding.fundedBalance - 25);
  assert.equal(text(momentumGame, '#momentum-upgrade-level'), 'Level 1 / 3');
  assert.equal(text(momentumGame, '#momentum-upgrade-effect'), 'Current: 2.75s hold before decay');
  assert.equal(text(momentumGame, '#momentum-upgrade-cost'), 'Next: 63 brass');
  const momentumBeforeDecay = numberText(momentumGame, '#momentum-count');
  momentumGame.setTime(2749); momentumGame.tick();
  assert.equal(numberText(momentumGame, '#momentum-count'), momentumBeforeDecay);
  momentumGame.setTime(2750); momentumGame.tick();
  assert.equal(numberText(momentumGame, '#momentum-count'), momentumBeforeDecay - 1);
});

test('work orders show progress and pay each reward once while advancing to the next goal', () => {
  const game = runGameScript();
  assert.equal(text(game, '#work-order-number'), 'Order 1 of 4');
  assert.equal(text(game, '#work-order-title'), 'Fill the brass bins');
  assert.equal(game.nodes['#work-order-progress'].max, 100);
  assert.equal(game.nodes['#work-order-progress'].value, 0);
  assert.equal(game.nodes['#work-order-progress'].attributes['aria-valuetext'], '0 of 100 brass crafted');
  assert.equal(game.controls.claimWorkOrder.disabled, true);
  assert.match(text(game, '#work-order-state'), /100 brass crafted remaining/);
  while (numberText(game, '#total-earned') < 100) game.clickGear();
  assert.equal(game.nodes['#work-order-progress'].value, 100);
  assert.equal(text(game, '#work-order-progress-text'), '100 / 100 brass crafted');
  assert.equal(game.controls.claimWorkOrder.disabled, false);
  const beforeFirstReward = numberText(game, '#currency-count'); game.controls.claimWorkOrder.listeners.click();
  assert.equal(numberText(game, '#currency-count'), beforeFirstReward + 30);
  assert.equal(text(game, '#work-order-number'), 'Order 2 of 4');
  assert.equal(text(game, '#work-order-title'), 'Set a steady rhythm');
  assert.equal(game.nodes['#work-order-progress'].max, 75);
  assert.equal(game.nodes['#work-order-progress'].value, 30);
  const afterFirstReward = numberText(game, '#currency-count'); game.controls.claimWorkOrder.listeners.click();
  assert.equal(numberText(game, '#currency-count'), afterFirstReward);
  while (numberText(game, '#click-count') < 75) game.clickGear();
  assert.equal(game.nodes['#work-order-progress'].value, 75);
  const beforeSecondReward = numberText(game, '#currency-count'); game.controls.claimWorkOrder.listeners.click();
  assert.equal(numberText(game, '#currency-count'), beforeSecondReward + 45);
  assert.equal(text(game, '#work-order-number'), 'Order 3 of 4');
  assert.equal(game.nodes['#work-order-progress'].value, 1);
  game.controls.addGear.listeners.click();
  assert.equal(text(game, '#gear-count'), '2');
  assert.equal(game.nodes['#work-order-progress'].value, 2);
  const beforeThirdReward = numberText(game, '#currency-count'); game.controls.claimWorkOrder.listeners.click();
  assert.equal(numberText(game, '#currency-count'), beforeThirdReward + 65);
  assert.equal(text(game, '#work-order-number'), 'Order 4 of 4');
  assert.equal(text(game, '#work-order-title'), 'Load the line');
  game.controls.addLoad.listeners.click();
  assert.equal(text(game, '#load-count'), '1 / 3');
  assert.equal(game.nodes['#work-order-progress'].value, 1);
  const beforeFinalReward = numberText(game, '#currency-count'); game.controls.claimWorkOrder.listeners.click();
  assert.equal(numberText(game, '#currency-count'), beforeFinalReward + 80);
  assert.equal(text(game, '#work-order-number'), 'All orders complete');
  assert.equal(text(game, '#work-order-progress-text'), 'Complete');
  assert.equal(game.nodes['.orders-panel'].dataset.state, 'complete');
  assert.equal(game.controls.claimWorkOrder.disabled, true);
  const certifiedBalance = numberText(game, '#currency-count'); game.controls.claimWorkOrder.listeners.click();
  assert.equal(numberText(game, '#currency-count'), certifiedBalance);
});

test('purchase states, live progress text, and reduced-motion feedback remain accessible', () => {
  const reducedMotionGame = runGameScript({ reducedMotion: true });
  assert.equal(reducedMotionGame.nodes['#gear-purchase-card'].dataset.state, 'shortfall');
  assert.equal(reducedMotionGame.nodes['#load-purchase-card'].dataset.state, 'shortfall');
  assert.match(text(reducedMotionGame, '#gear-purchase-state'), /Need 12 more brass/);
  assert.match(text(reducedMotionGame, '#load-purchase-state'), /Need 10 more brass/);
  reducedMotionGame.clickGear();
  assert.equal(reducedMotionGame.workbench.appended.length, 0);
  assert.equal(reducedMotionGame.nodes['#status'].dataset.state, 'success');
  assert.equal(reducedMotionGame.nodes['#momentum-progress'].attributes['aria-valuetext'], '4 clicks to 2×');
  assert.equal(reducedMotionGame.nodes['#work-order-progress'].attributes['aria-valuetext'], '1 of 100 brass crafted');
  const normalMotionGame = runGameScript(); normalMotionGame.clickGear();
  const popup = normalMotionGame.workbench.appended[0];
  assert.equal(popup.attributes['aria-hidden'], 'true');
  assert.equal(popup.textContent, '+1 BRASS · 1×');
  assert.equal(normalMotionGame.gears()[0].type, 'button');
  assert.match(normalMotionGame.gears()[0].attributes['aria-label'], /Click to collect 1 brass at 1× momentum/);
});

test('the document exposes stable upgrade, order, focus, and low-motion contracts', () => {
  ['click-upgrade-card', 'passive-upgrade-card', 'momentum-upgrade-card', 'buy-click-upgrade', 'buy-passive-upgrade', 'buy-momentum-upgrade', 'work-order-progress', 'work-order-progress-text', 'claim-work-order', 'gear-purchase-state', 'load-purchase-state'].forEach(id => assert.ok(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"), id + ' should be present'));
  assert.match(html, /<progress[^>]+id=["']work-order-progress["'][^>]+aria-label=/);
  assert.match(html, /<progress[^>]+id=["']momentum-progress["'][^>]+aria-describedby=/);
  assert.match(html, /button:focus-visible/);
  assert.match(html, /role=["']status["'][^>]+aria-live=["']polite["']/);
  assert.ok(html.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(html.includes('.gear, .pop { animation: none'));
  assert.ok(html.includes("matchMedia('(prefers-reduced-motion: reduce)"));
});
