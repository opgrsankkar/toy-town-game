/** The town itself: what stands where, what it costs. Used by the server, the tablet and the phones. */
export type SpaceKind = 'gate' | 'shop' | 'post' | 'wind' | 'well' | 'toll' | 'picnic';
export type DistrictId = 'crumb' | 'stitch' | 'pond' | 'orchard' | 'tinker' | 'lantern';
export interface Space {
  id: string;
  kind: SpaceKind;
  /** Whose it is: the small line on the board. */
  who: string;
  /** The one big word, readable from across a table. */
  sign: string;
  /** The full name, for deeds and announcements. */
  name: string;
  district?: DistrictId;
  price: number;
  /** Rent for the plain shop, then for each of three improvements. */
  rent: number[];
  /** Cost of one improvement. */
  build: number;
}
export const DISTRICTS: Record<DistrictId, { name: string; color: string; dark: string }> = {
  crumb: { name: 'Crumb Lane', color: '#f0b540', dark: '#a86f14' },
  stitch: { name: 'Stitch Row', color: '#e88f9d', dark: '#a84c60' },
  pond: { name: 'Pond Side', color: '#5fb4c4', dark: '#23707f' },
  orchard: { name: 'Orchard End', color: '#4f8f5c', dark: '#2c5c3b' },
  tinker: { name: 'Tinker Street', color: '#e2694a', dark: '#99381f' },
  lantern: { name: 'Lantern Hill', color: '#845488', dark: '#54305a' },
};
const shop = (district: DistrictId, id: string, who: string, sign: string, name: string, price: number, rent: number[], build: number): Space => ({ id, kind: 'shop', who, sign, name, district, price, rent, build });
const place = (kind: SpaceKind, id: string, who: string, sign: string, name: string): Space => ({ id, kind, who, sign, name, price: 0, rent: [], build: 0 });

export const SPACES: Space[] = [
  place('gate', 'gate', "Tuppenny", 'GATE', "Tuppenny Gate"),
  shop('crumb', 'buns', "Bunty's", 'BUNS', "Bunty's Buns", 4, [1, 3, 6, 10], 3),
  shop('crumb', 'jam', "Sticky Pip's", 'JAM', "Sticky Pip's Jam", 5, [1, 4, 7, 11], 3),
  place('post', 'post1', "Dotty's", 'POST', "Dotty's Post"),
  shop('stitch', 'hats', "Lady Brim's", 'HATS', "Lady Brim's Hats", 6, [2, 5, 9, 14], 4),
  shop('stitch', 'socks', "Mr Oddly's", 'SOCKS', "Mr Oddly's Socks", 6, [2, 5, 9, 14], 4),
  shop('stitch', 'yarn', "Granny Purl's", 'YARN', "Granny Purl's Yarn", 7, [2, 6, 10, 16], 4),
  place('wind', 'wind', "Blowaway", 'CORNER', "Blowaway Corner"),
  shop('pond', 'boats', "Cap'n Leaky's", 'BOATS', "Cap'n Leaky's Boats", 8, [2, 7, 12, 18], 5),
  shop('pond', 'ducks', "Old Waddle's", 'DUCKS', "Old Waddle's Ducks", 8, [2, 7, 12, 18], 5),
  shop('pond', 'fish', "Salty Finn's", 'FISH', "Salty Finn's Fish", 9, [3, 8, 14, 20], 5),
  place('post', 'post2', "Dotty's", 'POST', "Dotty's Post"),
  shop('orchard', 'apples', "Old Pippin's", 'FARM', "Old Pippin's Farm", 10, [3, 9, 15, 22], 6),
  shop('orchard', 'honey', "Bumble's", 'HONEY', "Bumble's Honey", 10, [3, 9, 15, 22], 6),
  shop('orchard', 'seeds', "Ma Sprout's", 'SEEDS', "Ma Sprout's Seeds", 11, [3, 10, 17, 24], 6),
  place('toll', 'toll', "Grumble's", 'TOLL', "Grumble's Toll"),
  shop('tinker', 'clocks', "Cranky's", 'YARD', "Cranky's Yard", 12, [4, 11, 18, 26], 7),
  shop('tinker', 'kites', "Gusty Gail's", 'KITES', "Gusty Gail's Kites", 12, [4, 11, 18, 26], 7),
  shop('tinker', 'toys', "Wobbly Bob's", 'TOYS', "Wobbly Bob's Toys", 13, [4, 12, 20, 28], 7),
  place('post', 'post3', "Dotty's", 'POST', "Dotty's Post"),
  place('well', 'well', "Penny-drop", 'WELL', "Penny-drop Well"),
  place('picnic', 'picnic', "Lazy Daisy's", 'PICNIC', "Lazy Daisy's Picnic"),
  shop('lantern', 'stars', "Prof Twinkle's", 'STARS', "Prof Twinkle's Stars", 15, [5, 14, 23, 32], 8),
  shop('lantern', 'inn', "Snoozy Moon", 'INN', "The Snoozy Moon Inn", 17, [6, 16, 26, 36], 8),
];
export const SHOPS = SPACES.map((s, i) => ({ s, i })).filter((x) => x.s.kind === 'shop');
export const districtOf = (d: DistrictId) => SHOPS.filter((x) => x.s.district === d).map((x) => x.i);

export type PieceId = 'fox' | 'whale' | 'teapot' | 'cactus' | 'balloon' | 'toadstool' | 'owl' | 'van';
export const PIECES: { id: PieceId; name: string; color: string; dark: string }[] = [
  { id: 'fox', name: 'Fox', color: '#ee8434', dark: '#9c4a10' },
  { id: 'whale', name: 'Whale', color: '#3f7fc4', dark: '#1f4a80' },
  { id: 'toadstool', name: 'Toadstool', color: '#d8413a', dark: '#8a1f1c' },
  { id: 'cactus', name: 'Cactus', color: '#5da04a', dark: '#2f6424' },
  { id: 'balloon', name: 'Balloon', color: '#f4c032', dark: '#8f6605' },
  { id: 'owl', name: 'Owl', color: '#8a62b0', dark: '#54357a' },
  { id: 'teapot', name: 'Teapot', color: '#2fa39a', dark: '#12645e' },
  { id: 'van', name: 'Ice-cream van', color: '#ee8fb0', dark: '#a8476b' },
];
export const pieceOf = (id: PieceId) => PIECES.find((p) => p.id === id)!;
