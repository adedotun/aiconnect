// The open panel, popup and full page under the visitor's reduced motion setting, in React and in the Web
// Components. Each opens in the browser's top layer (topLayer.ts) and plays its opening animation on its own
// element, which the reduced motion rule of base.css matched only for the elements inside it. The test reads the
// computed styles of the layer and of every element in it, pseudo-elements included, and the animations running in
// them: none may last longer than 0.01 seconds. Reading the computed style catches a later rule that wins in the
// cascade.

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

// The longest motion the reduced motion setting allows, in seconds. Some sites shorten motion to 0.01 seconds in
// place of removing it, and such a rule passes too.
const LIMIT = 0.01;

const element = (variant: string) => (page: Page) => page.locator(`aiconnect-chat[variant="${variant}"]`);

const LAYERS: { name: string; path: string; opener: (page: Page) => Locator; layer: (page: Page) => Locator }[] = [
  { name: 'React panel', path: '/?module=panel', opener: (page) => page.locator('.aic-launcher'),
    layer: (page) => page.locator('.aic-panel') },
  { name: 'React popup', path: '/?module=popup', opener: (page) => page.locator('.aic-fab'),
    layer: (page) => page.locator('.aic-popup') },
  { name: 'React page', path: '/?module=page', opener: (page) => page.locator('.aic-launcher'),
    layer: (page) => page.locator('.aic-page') },
  { name: 'element panel', path: '/elements.html', opener: (page) => element('panel')(page).locator('.aic-launcher'),
    layer: (page) => element('panel')(page).locator('.aic-panel') },
  { name: 'element popup', path: '/elements.html', opener: (page) => element('popup')(page).locator('.aic-fab'),
    layer: (page) => element('popup')(page).locator('.aic-popup') },
  { name: 'element page', path: '/elements.html', opener: (page) => element('page')(page).locator('.aic-launcher'),
    layer: (page) => element('page')(page).locator('.aic-page') },
];

// Every animation and transition longer than the limit that the layer or an element in it carries, named by the
// element's first class, the pseudo-element and the animation or the property, with its length in seconds.
function longMotions(layer: Element, limit: number) {
  const seconds = (value: string) => (parseFloat(value) || 0) / (value.endsWith('ms') ? 1000 : 1);
  const pairs = (names: string, lengths: string) => {
    const times = lengths.split(', ');
    return names.split(', ').map((name, index) => [name, seconds(times[index % times.length])] as const);
  };
  const found: string[] = [];
  for (const node of [layer, ...layer.querySelectorAll('*')]) {
    const label = node.getAttribute('class')?.split(' ')[0] || node.localName;
    for (const pseudo of ['', '::before', '::after']) {
      const style = getComputedStyle(node, pseudo || null);
      const motions = [...pairs(style.animationName, style.animationDuration),
        ...pairs(style.transitionProperty, style.transitionDuration)];
      found.push(...motions.filter(([name, length]) => name !== 'none' && length > limit)
        .map(([name, length]) => `${label}${pseudo} ${name} ${length}s`));
    }
  }
  for (const animation of layer.getAnimations({ subtree: true })) {
    const length = Number(animation.effect?.getComputedTiming().activeDuration ?? 0) / 1000;
    if (length > limit) {
      const motion = animation as CSSAnimation & CSSTransition;
      found.push(`running ${motion.animationName ?? motion.transitionProperty} ${length}s`);
    }
  }
  return found;
}

for (const { name, path, opener, layer } of LAYERS) {
  test(`under reduced motion the ${name} opens with no animation and no transition`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    await opener(page).click();
    await expect(layer(page)).toBeVisible();
    expect(await layer(page).evaluate((node) => node.matches(':popover-open'))).toBe(true);
    expect(await layer(page).evaluate(longMotions, LIMIT)).toEqual([]);
  });
}
