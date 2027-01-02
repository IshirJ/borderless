// WORDS - what the shops of each city call themselves: the first four columns of the sign sheet (the others are other scripts). Invented, ordinary words; no firm's name.
// Rows follow the ground kinds of facade.js, lobby to gallery; a row left out keeps the English of the sheet.
const es = (en1, es1, en2, es2) => [en1, es1, en2, es2];
const LATIN = {
  grocery: es('GROCERY', 'BODEGA', 'MARKET', 'FRUTERÍA'), cafe: es('COFFEE', 'CAFÉ CUBANO', 'CAFE', 'CAFETERÍA'), eat: es('GRILL', 'TAQUERÍA', 'DINER', 'COCINA'), wear: es('SHOES', 'MODA', 'OUTLET', 'ZAPATERÍA'),
  tech: es('PHONES', 'CELULARES', 'CAMERAS', 'ELECTRÓNICA'), pharmacy: es('PHARMACY', 'FARMACIA', 'DRUGS', 'BOTICA'), bakery: es('BAKERY', 'PANADERÍA', 'PASTRIES', 'DULCERÍA'), hair: es('BARBER', 'BARBERÍA', 'NAILS', 'PELUQUERÍA'),
  shop: es('GIFTS', 'FERRETERÍA', 'HARDWARE', 'DISCOUNTS'), bank: es('BANK', 'BANCO', 'EXCHANGE', 'ENVÍOS'),
};
export const LOCAL = {
  miami: LATIN, la: LATIN,
  beach: { cafe: es('CAFE', 'CAFÉ', 'SORBET', 'CAFETERÍA'), eat: es('OYSTER BAR', 'COCINA', 'GRILL', 'MARISCOS'), wear: es('SWIMWEAR', 'MODA', 'SURF', 'SUNGLASSES'), shop: es('SOUVENIRS', 'REGALOS', 'BEACH GOODS', 'GIFTS') },
  london: { grocery: ['OFF LICENCE', 'GROCER', 'FOOD & WINE', 'GREENGROCER'], eat: ['FISH & CHIPS', 'KITCHEN', 'CURRY HOUSE', 'GRILL'], pharmacy: ['CHEMIST', 'PHARMACY', 'CHEMIST', 'PHARMACY'], shop: ['NEWSAGENT', 'IRONMONGER', 'HOMEWARES', 'STATIONERS'], bar: ['THE CROWN', 'PUB', 'ALE HOUSE', 'TAVERN'] },
  bangalore: {
    lobby: ['COMPLEX', 'TOWERS', 'CHAMBERS', 'ARCADE'], shutter: ['TO LET', 'FOR RENT', 'GODOWN', 'TO LET'], grocery: ['PROVISIONS', 'KIRANA STORE', 'SUPER BAZAAR', 'VEGETABLES'], cafe: ['FILTER COFFEE', 'TIFFIN CENTRE', 'JUICE CENTRE', 'BAKES & TEA'],
    eat: ['DARSHINI', 'TIFFIN ROOM', 'BIRYANI HOUSE', 'MESS'], wear: ['SILKS', 'TEXTILES', 'TAILORS', 'FOOTWEAR'], tech: ['MOBILES', 'ELECTRICALS', 'XEROX & DTP', 'COMPUTERS'], pharmacy: ['MEDICALS', 'PHARMA', 'MEDICAL HALL', 'CLINIC'],
    bakery: ['BAKERY', 'SWEETS', 'CONDIMENTS', 'SWEET STALL'], hair: ['SALOON', 'BEAUTY PARLOUR', 'HAIR STYLES', 'SALOON'], bank: ['CO-OP BANK', 'FINANCE', 'GOLD LOANS', 'CHIT FUNDS'], shop: ['STORES', 'HARDWARES', 'FANCY STORE', 'STATIONERY'], gallery: ['ARTS', 'FRAME WORKS', 'HANDICRAFTS', 'ARTS'],
  },
};
