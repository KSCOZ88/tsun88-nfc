'use strict';

const TAG_PRICE_CENTS = 29900;
const LEGACY_CHARM_PRICE_CENTS = 300;
const BACK_CHARMS_DESIGN_VERSION = 2;
const BACK_CHARM_KEYS = new Set(['heart', 'star', 'cloud', 'flower', 'stud', 'ribbon']);

function hasIncludedBackCharms(item) {
  return item?.designVersion === BACK_CHARMS_DESIGN_VERSION;
}

function validateIncludedBackCharms(item) {
  if (!hasIncludedBackCharms(item)) return;
  const {front, back} = item.decorItems || {};
  const slots = new Set();
  if (Array.isArray(back)) {
    for (const charm of back) {
      const slot = charm?.slot;
      if (Number.isInteger(slot) && slot >= 1 && slot <= 6 && BACK_CHARM_KEYS.has(charm.key)) {
        slots.add(slot);
      }
    }
  }
  if (!Array.isArray(front) || front.length !== 0 || !Array.isArray(back) ||
      back.length !== 6 || slots.size !== 6) {
    throw Object.assign(new Error('新版狗牌正面不設配飾，背面須有六個配飾。'), {status: 422});
  }
}

function charmCount(item) {
  return ['front', 'back'].reduce((count, side) => {
    const charms = item?.decorItems?.[side];
    return count + (Array.isArray(charms) ? charms.length : 0);
  }, 0);
}

function billableCharmCount(item) {
  return hasIncludedBackCharms(item) ? 0 : charmCount(item);
}

module.exports = {
  TAG_PRICE_CENTS, LEGACY_CHARM_PRICE_CENTS, hasIncludedBackCharms,
  validateIncludedBackCharms, charmCount, billableCharmCount
};
