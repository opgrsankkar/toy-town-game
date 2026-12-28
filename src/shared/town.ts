/** The town itself: what stands where, what it costs. Used by the server, the tablet and the phones. */
export type SpaceKind = 'gate' | 'shop' | 'post' | 'wind' | 'well' | 'toll' | 'rest';
export type DistrictId = 'crumb' | 'stitch' | 'pond' | 'orchard' | 'tinker' | 'lantern' | 'crooked' | 'rumpus' | 'drizzle' | 'story';
export interface Space {
  id: string;
  kind: SpaceKind;
  /** The words on the board, one or two lines, and which of them is larger (2: both the same). */
  lines: string[];
  big: 0 | 1 | 2;
  /** The full name, for deeds and announcements. */
  name: string;
  /** What people in town say about it. */
  story: string;
  district?: DistrictId;
  price: number;
  /** Rent for the plain shop, then for each of three improvements. */
  rent: number[];
  /** Cost of one improvement. */
  build: number;
}
export const DISTRICTS: Record<DistrictId, { name: string; color: string; dark: string }> = {
  crumb: { name: 'Crumb Lane', color: '#d6aa58', dark: '#a86f14' },
  stitch: { name: 'Button Row', color: '#d5929b', dark: '#a84c60' },
  pond: { name: 'Puddleside', color: '#6ba5ae', dark: '#23707f' },
  crooked: { name: 'Crooked Mile', color: '#967052', dark: '#6b4226' },
  drizzle: { name: 'Drizzle Rise', color: '#9aa5b0', dark: '#46586b' },
  orchard: { name: 'Hedgehog Green', color: '#62896a', dark: '#2c5c3b' },
  tinker: { name: 'Clatter Street', color: '#c67459', dark: '#99381f' },
  rumpus: { name: 'Rumpus Row', color: '#5b70a0', dark: '#2c4180' },
  story: { name: 'Long Ago Lane', color: '#944453', dark: '#7a1d34' },
  lantern: { name: 'Tiptoe Hill', color: '#7f638a', dark: '#54305a' },
};
const shop = (district: DistrictId, id: string, words: string, big: 0 | 1 | 2, story: string, price: number, rent: number[], build: number): Space => ({ id, kind: 'shop', lines: words.split('/'), big, name: words.replace('/', ' '), story, district, price, rent, build });
const place = (kind: SpaceKind, id: string, words: string, big: 0 | 1 | 2, story: string): Space => ({ id, kind, lines: words.split('/'), big, name: words.replace('/', ' '), story, price: 0, rent: [], build: 0 });

export const SPACES: Space[] = [
  place('gate', 'gate', 'Tuppenny/Gate', 0, 'Everyone who walks in gets paid. Nobody asks why.'),
  shop('crumb', 'buns', 'Bunfight/Corner', 0, 'Two bakers, one last bun. They still don’t speak.', 4, [1, 3, 4, 5], 3),
  shop('crumb', 'jam', 'Sticky/End', 2, 'A dead end. You may leave, but your shoes won’t.', 5, [1, 3, 4, 5], 3),
  place('post', 'post1', 'Early/Post', 0, 'The letter is here before anyone has written it.'),
  shop('stitch', 'hats', 'Hatbox/Hall', 0, 'The smallest grand house in town. Hats go in first.', 6, [2, 5, 6, 8], 4),
  shop('stitch', 'socks', 'Drippy/Alley', 0, 'The odd socks never dry, and they never match.', 6, [2, 5, 6, 8], 4),
  shop('stitch', 'yarn', 'Tangletop', 0, 'The postman went in on Tuesday. He waves sometimes.', 7, [2, 5, 7, 9], 4),
  place('wind', 'wind', 'Whoosh/Mill', 0, 'Hold on tight! It blows you further down the road.'),
  shop('pond', 'boats', 'Captain’s/Mistake', 1, 'He parked his boat upside down, then moved in.', 8, [2, 5, 7, 9], 5),
  shop('pond', 'ducks', 'Norman’s/Roof', 0, 'It was our roof. Then Norman sat on it.', 8, [2, 5, 7, 9], 5),
  place('post', 'post4', 'Soggy/Post', 0, 'It fell in the pond. The good bits are still readable.'),
  shop('pond', 'fish', 'Tall Tale/Pier', 0, 'The fish was THIS big. By teatime it was bigger.', 9, [3, 7, 9, 11], 5),
  place('toll', 'toll', 'Pay Up/Bridge', 0, 'The troll has retired. His hat still wants a penny.'),
  shop('crooked', 'slipper', 'Left/Slipper', 0, 'The right one is still out looking for it.', 9, [3, 7, 9, 11], 5),
  shop('crooked', 'elbow', 'Grandad’s/Elbow', 1, 'The lane bends here. So does the chimney. So does Grandad.', 9, [3, 7, 9, 11], 5),
  shop('crooked', 'brolly', 'Uncle’s/Umbrella', 1, 'One umbrella, eleven cousins. Everybody squeeze in!', 10, [3, 7, 9, 11], 6),
  shop('drizzle', 'sunny', 'Nearly/Sunny', 0, 'It will be lovely tomorrow. It said so yesterday, too.', 10, [3, 7, 9, 11], 6),
  shop('drizzle', 'cloud', 'Cloud/Parking', 0, 'Clouds only, two hours at most. No raining on the others.', 10, [3, 7, 9, 11], 6),
  shop('drizzle', 'rooster', 'Rooster’s/Opinion', 1, 'He says it’s windy. He says it to everybody.', 11, [3, 7, 9, 12], 6),
  place('post', 'post2', 'Late/Post', 0, 'It’s the birthday card from last year. Still nice!'),
  place('well', 'well', 'Plink/Well', 0, 'Every plink was a wish. Today they’re all yours.'),
  shop('orchard', 'apples', 'Ouch/Orchard', 0, 'Apples fall all day long. Usually on somebody.', 10, [3, 7, 9, 11], 6),
  shop('orchard', 'honey', 'Queenie’s/Court', 1, 'Knock once, and ten thousand bees say come in.', 10, [3, 7, 9, 11], 6),
  shop('orchard', 'seeds', 'Wonky/Shed', 0, 'The sunflower leans, so the shed leans too.', 11, [3, 7, 9, 12], 6),
  place('wind', 'wind2', 'Second/Wind', 0, 'Just when you thought you’d stopped. Off you go again!'),
  shop('tinker', 'clocks', 'Cranky’s/Yard', 0, 'Every clock is right. Cranky says the sun is late.', 12, [4, 9, 11, 13], 7),
  shop('tinker', 'kites', 'Greedy/Chimney', 1, 'It has eaten nine kites and one umbrella.', 12, [4, 9, 11, 13], 7),
  shop('tinker', 'toys', 'Fidget/Works', 0, 'Every toy gets mended. Not one of them sits still.', 13, [4, 9, 12, 14], 7),
  shop('rumpus', 'tuba', 'Oompah/Upstairs', 0, 'She only practises at night. Downstairs has moved out.', 13, [4, 9, 12, 14], 7),
  place('post', 'post3', 'Lost/Post', 0, 'Addressed to somebody else. Open it anyway.'),
  shop('rumpus', 'drum', 'Bang On/Time', 0, 'The drummer is never late. The drummer is always loud.', 14, [4, 10, 13, 15], 8),
  shop('rumpus', 'bell', 'The Quiet/House', 1, 'Nobody believes the sign. Listen, there it goes again!', 14, [4, 10, 13, 15], 8),
  place('rest', 'rest', 'Nowhere/Much', 2, 'Nothing happens here. That’s the best thing about it.'),
  shop('story', 'book', 'One More/Story', 1, 'The last one ended hours ago. So did the one after it.', 14, [4, 10, 13, 15], 8),
  shop('story', 'dragon', 'Dragon’s/Spare Room', 1, 'He only wanted one night. That was in the spring.', 14, [4, 10, 13, 15], 8),
  shop('story', 'wizard', 'Wizard’s/Day Off', 1, 'Please don’t knock. The door is having a rest as well.', 15, [5, 11, 14, 17], 8),
  place('post', 'post5', 'Nosy/Post', 0, 'Somebody has read it already. Twice, and with jam.'),
  place('toll', 'toll2', 'Cough Up/Crossing', 0, 'The troll’s sister. She has not retired.'),
  shop('lantern', 'stars', 'Halfway/to Mars', 2, 'So many stairs that people pack sandwiches.', 15, [5, 11, 14, 17], 8),
  shop('lantern', 'inn', 'Snoring/Moon', 1, 'Guests must whisper. The sign snores all it likes.', 17, [6, 13, 16, 20], 8),
];
export const SHOPS = SPACES.map((s, i) => ({ s, i })).filter((x) => x.s.kind === 'shop');
export const districtOf = (d: DistrictId) => SHOPS.filter((x) => x.s.district === d).map((x) => x.i);

export type PieceId = 'fox' | 'whale' | 'teapot' | 'cactus' | 'balloon' | 'toadstool' | 'owl' | 'van';
/** `cloth` is the quieter shade for anything large, like a player's card. */
export const PIECES: { id: PieceId; name: string; color: string; dark: string; cloth: string }[] = [
  { id: 'fox', name: 'Fox', color: '#ee8434', dark: '#9c4a10', cloth: '#bd7d50' },
  { id: 'whale', name: 'Whale', color: '#3f7fc4', dark: '#1f4a80', cloth: '#547a9c' },
  { id: 'toadstool', name: 'Toadstool', color: '#d8413a', dark: '#8a1f1c', cloth: '#a65650' },
  { id: 'cactus', name: 'Cactus', color: '#5da04a', dark: '#2f6424', cloth: '#6f8b61' },
  { id: 'balloon', name: 'Balloon', color: '#f4c032', dark: '#8f6605', cloth: '#c9a655' },
  { id: 'owl', name: 'Owl', color: '#8a62b0', dark: '#54357a', cloth: '#7f6e96' },
  { id: 'teapot', name: 'Teapot', color: '#2fa39a', dark: '#12645e', cloth: '#558a85' },
  { id: 'van', name: 'Ice-cream van', color: '#ee8fb0', dark: '#a8476b', cloth: '#c48e9e' },
];
export const pieceOf = (id: PieceId) => PIECES.find((p) => p.id === id)!;
