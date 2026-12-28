import { SPACES } from './town.ts';

/** What can come in the post. Each letter does one thing. */
export interface Letter {
  text: string;
  /** Pennies to the player. Less than nothing goes in the well. */
  n?: number;
  /** Every other player gives this many. Less than nothing: the player gives it to each of them. */
  each?: number;
  /** Pennies for every place the player owns. */
  per?: number;
  /** Go straight to this place. */
  go?: string;
  /** The next visit to somebody's place is free. */
  ticket?: true;
  /** Roll again. */
  again?: true;
}
export const LETTERS: Letter[] = [
  { text: 'Your pumpkin won a ribbon at the fair.', n: 4 },
  { text: 'You mended the baker’s wheelbarrow.', n: 2 },
  { text: 'A goat ate your best scarf.', n: -2 },
  { text: 'You found a penny behind the sofa. Then another.', n: 2 },
  { text: 'The brass band needs a new trombone.', n: -3 },
  { text: 'Great-aunt Hem sends her love, and a little extra.', n: 5 },
  { text: 'Your umbrella blew over the hill.', n: -2 },
  { text: 'You guessed how many beans were in the jar.', n: 3 },
  { text: 'The ducks have sent you a bill.', n: -1 },
  { text: 'Somebody bought your painting of a turnip.', n: 3 },
  { text: 'Your snail came first. The others are still racing.', n: 4 },
  { text: 'You helped a hedgehog across the road.', n: 2 },
  { text: 'You sat on somebody’s cake.', n: -3 },
  { text: 'Your sneeze broke a window.', n: -4 },
  { text: 'It’s your birthday! Everyone gives you a penny.', each: 1 },
  { text: 'You told the best joke in town. Everyone pays you 2.', each: 2 },
  { text: 'You lost the egg-and-spoon race. Give everyone a penny.', each: -1 },
  { text: 'It’s pancake day, and it’s your treat. Give everyone a penny.', each: -1 },
  { text: 'The chimney sweep has been. Pay a penny for each of your places.', per: -1 },
  { text: 'A coach full of visitors! Get a penny for each of your places.', per: 1 },
  { text: 'You dropped your shoe down Plink Well. Go and fetch it!', go: 'well' },
  { text: 'Norman the duck wants a word. Go to Norman’s Roof.', go: 'ducks' },
  { text: 'You look tired. Go and lie down at the Snoring Moon.', go: 'inn' },
  { text: 'You left your hat at Hatbox Hall. Run and get it!', go: 'hats' },
  { text: 'Cranky says you’re late. Hurry to Cranky’s Yard!', go: 'clocks' },
  { text: 'Hold on to your hat. You’re off to Whoosh Mill!', go: 'wind' },
  { text: 'It’s pay day somewhere. Go to Tuppenny Gate.', go: 'gate' },
  { text: 'The mayor likes your socks. Your next visit is free.', ticket: true },
  { text: 'You know the back way in. Your next visit is free.', ticket: true },
  { text: 'There’s a spring in your step. Roll again!', again: true },
  { text: 'You had two breakfasts. Roll again!', again: true },
];
export const spaceOf = (id: string) => SPACES.findIndex((s) => s.id === id);
