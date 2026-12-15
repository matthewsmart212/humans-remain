// Dedicated copies are filtered at build time for tiny, rotating field draws.
// Inventory, crafting, portraits and the reference renderer retain the originals.
const dir='/survival/field-gear/';
export const FIELD_GEAR_IMAGES={
 woodenAxe:dir+'wooden-axe.webp',campAxe:dir+'camp-axe.webp',
 woodenPickaxe:dir+'wooden-pick.webp',metalPickaxe:dir+'metal-pick.webp',
 woodenKnife:dir+'wooden-knife.webp',scrapKnife:dir+'scrap-knife.webp',
 woodenSword:dir+'wooden-sword.webp',metalSword:dir+'metal-sword.webp',
 woodenSpear:dir+'wooden-spear.webp',metalSpear:dir+'metal-spear.webp',
 repairHammer:dir+'repair-hammer.webp',torch:dir+'torch.webp',
 bowCarry:dir+'bow.webp',bowArrow:dir+'arrow.webp',
} as const;
