// The nine, their little helpers, and the king. Harder as you go down the page.
// Moves: near/far = the distance it is used at, rate = how often it is picked, wind = how much warning you get.
// Scripts: [who, line], where who is 'king', 'foe' or 'you'.
const over = (o) => ({ style: 'over', ...o }), slash = (o) => ({ style: 'slash', ...o });

export const MINIONS = {
  skeleton: { name: 'Skeleton', size: 0.88, hp: 30, speed: 2.7, poise: 1, weapon: 'bone', power: 0.5, rest: [1.2, 2.4], keep: 1.8, look: { hat: 'skull', skin: 0xd9d0bb, cloth: 0x8d8474, legs: 0xd9d0bb, ribs: 0xd9d0bb, boot: 0xd9d0bb, belt: 0x6b5a45, fat: 0.7 }, moves: [slash({ rate: 2, wind: 0.62 }), over({ rate: 1, wind: 0.75 })] },
  twig: { name: 'Olga’s nephew', size: 0.7, hp: 48, speed: 3.8, poise: 8, weapon: 'club', power: 0.75, rest: [1, 2], keep: 1.6, look: { hat: 'leaf', cloth: 0x7d8560, legs: 0x6b5a45 }, moves: [slash({ rate: 1, wind: 0.5 }), { style: 'charge', rate: 1, wind: 0.6, near: 3, far: 7, lunge: 7.5, swing: 0.6 }] },
  guard: { name: 'Royal guard', size: 0.95, hp: 62, speed: 3.2, poise: 14, weapon: 'sword', power: 0.8, rest: [1, 2], keep: 2, block: 0.3, shield: true, look: { hat: 'pot', cloth: 0x8d4f48, legs: 0x5a4a48, plate: 0x9aa0a4 }, moves: [slash({ rate: 2, wind: 0.5 }), { style: 'thrust', rate: 1, wind: 0.55, lunge: 4 }] },
};

export const FOES = [
  { name: 'Barnaby', voice: { pitch: 135, size: 1.05, rough: 0.1 }, title: 'the Baker', hp: 120, speed: 2.4, poise: 10, power: 0.7, weapon: 'pin', rest: [1.5, 2.5], keep: 2.2,
    look: { hat: 'chef', cloth: 0xcfc4ae, apron: 0xe6dfd0, fat: 1.3, sleeve: 0xcfc4ae, beard: 0x8a5a3a },
    moves: [slash({ rate: 2, wind: 0.75 }), over({ rate: 1, wind: 0.95, damage: 18 })],
    before: [['king', 'So. This is what passes for a gladiator these days.'], ['king', 'Nine fighters stand between you and my throne, little one. Nobody has met the tenth.'], ['you', 'Who is the tenth?'], ['king', 'Eat your breakfast first. Send in the baker!'], ['foe', 'I only came to deliver the bread!']],
    barks: ['My grandmother swings harder than that. She is a portrait.', 'Mind the hat! That is a good hat.', 'He makes a lovely sourdough, you know.', 'Careful! That pin has flattened better men than you!', 'You are losing to breakfast!', 'If he burns my rolls tonight, I am blaming you.', 'He proved that dough for two hours. He can outlast you.'],
    after: [['king', 'You have beaten up a baker. Shall I write you a song?'], ['king', 'Help yourself to his weapon. The dead do not need it. He is not dead, but he is not using it.']] },
  { name: 'Squire Percival', voice: { pitch: 225, size: 0.86, wobble: 0.05 }, title: 'of the Third Row', hp: 175, speed: 3, poise: 16, power: 0.72, weapon: 'sword', shield: true, block: 0.62, rest: [1.1, 2], keep: 2.4,
    look: { hat: 'pot', cloth: 0x6c7f93, plate: 0x9aa0a4, legs: 0x5a6068 },
    moves: [slash({ rate: 2, wind: 0.55 }), { style: 'back', rate: 2, wind: 0.5 }, { style: 'thrust', rate: 1.5, near: 2.4, far: 4.5, wind: 0.6, lunge: 6 }],
    before: [['king', 'Percival has read four books about sword fighting.'], ['foe', 'Five, sire! And I wrote a summary!'], ['king', 'He hides behind that shield. Wait for him to swing, then make him regret literacy.']],
    barks: ['Chapter three, Percival! Chapter THREE!', 'Hit him after he misses. Honestly.', 'That shield was a birthday present.', 'He practises on a scarecrow. The scarecrow is winning.', 'Go round the shield! It only has one front!', 'He has written to his mother about today.', 'Percival, stop bowing and block!'],
    after: [['king', 'Knowledge is power. Power is also power, it turns out.'], ['foe', 'I dropped... my shield...'], ['king', 'Finders keepers. That is the law. I just made it.']] },
  { name: 'Gorefang', title: 'the Lion Nobody Feeds', beast: 'lion', hp: 290, speed: 4.3, poise: 30, power: 0.72, weapon: 'claws', size: 1.42, rest: [0.9, 1.7], keep: 3.4, extra: 'fork', tune: 'beast',
    voice: { beast: 1.25 },
    moves: [{ style: 'claw', rate: 3, wind: 0.52, swing: 0.2, reach: 1.5, damage: 19, arc: 0.95, combo: ['clawL', 'bite'] }, { style: 'bite', rate: 1.6, wind: 0.55, swing: 0.2, reach: 1.65, damage: 23, arc: 0.55, lunge: 4, push: 7 }, { style: 'pounce', rate: 2.4, near: 3.4, far: 10, wind: 0.75, swing: 0.5, lunge: 13, leap: 0.95, reach: 1.3, damage: 27, arc: 0.9, push: 11, heavy: true, rest: 0.8 }, { style: 'roar', rate: 0.8, near: 0, far: 6, wind: 0.8, swing: 0.6, reach: 0, damage: 16, ring: 5, still: true }],
    before: [['king', 'Enough people. People are so... chatty.'], ['king', 'We found Gorefang under the castle. He ate the first eleven keepers. The twelfth left his fork behind.'], ['foe', 'GRRRRRRRRR...'], ['you', 'That is a lion.'], ['king', 'That is a very HUNGRY lion. Roll when he crouches!']],
    barks: ['Watch the crouch! He pounces from the crouch!', 'He is only playing. I think he is only playing.', 'Not the face! His face, I mean. It is a lovely face.', 'He broke that collar on his first day.', 'If he sits, throw nothing! He hates fetch!', 'Every tooth is as long as my attention span!', 'Get to his side! The front half is all knives!'],
    after: [['foe', 'Mrrrow...'], ['king', 'You tamed him? You TAMED him? I have the scars from trying to brush him!'], ['king', 'Take his claws. He grows new ones. It is horrifying.']] },
  { name: 'Bjorn', voice: { pitch: 82, size: 1.18, rough: 0.7, loud: 1.3 }, title: 'Two-Axes', hp: 330, speed: 3.5, poise: 24, power: 0.72, weapon: 'axe', dual: true, rest: [0.8, 1.6], keep: 2.3,
    look: { hat: 'horns', cloth: 0x7a6550, fur: 0xa08a6c, strap: 0x4a3a2e, fat: 1.15 },
    moves: [slash({ rate: 3, wind: 0.46, combo: ['back', 'over'] }), { style: 'spin', rate: 1.5, wind: 0.75, swing: 0.9, turns: 3, lunge: 3.6, steer: 2.5, reach: 2.1, arc: 3.2, rest: 1.0 }, over({ rate: 1.4, near: 3, far: 6, wind: 0.65, lunge: 7, leap: 0.9, damage: 26 })],
    before: [['king', 'Bjorn once asked for a second axe. Nobody was brave enough to say no.'], ['foe', 'ONE AXE FOR YOU. ONE AXE ALSO FOR YOU.'], ['king', 'When he starts spinning, do try to be somewhere else.']],
    barks: ['Round and round he goes!', 'He gets dizzy. We do not talk about it.', 'I am running out of sand for you to fall on.', 'Two axes! I only paid for one!', 'Wait for him to stop. He always stops. Usually.', 'He spun like that at my wedding. We lost a cake.', 'Somebody hold his beard!'],
    after: [['king', 'Nobody gets this far. I had money on you losing by Tuesday.'], ['you', 'I have not even warmed up.'], ['king', 'Oh, I LIKE that. I will hate destroying it.']] },
  { name: 'Ser Clankalot', voice: { pitch: 98, size: 1.15, metal: true }, title: 'the Unreasonably Heavy', hp: 430, speed: 2.3, poise: 46, power: 0.6, weapon: 'hammer', size: 1.2, rest: [1, 1.8], keep: 2.8,
    look: { hat: 'bucket', cloth: 0x7f8589, plate: 0x9aa0a4, legs: 0x7f8589, sleeve: 0x8f9498, glove: 0x6d6a66, boot: 0x6d6a66, fat: 1.2 },
    moves: [slash({ rate: 2, wind: 0.75 }), over({ rate: 2, wind: 0.95, ring: 5.5 }), over({ rate: 1.4, near: 4, far: 9, wind: 0.95, lunge: 11, swing: 0.45, leap: 1.3, ring: 6.5, damage: 28 })],
    before: [['king', 'Nobody knows what is inside the armour.'], ['foe', '...clank.'], ['king', 'When that hammer lands, the FLOOR hits you. Roll through it. Very modern.']],
    barks: ['My floor! That was an expensive floor!', 'Roll, you turnip!', 'He weighs as much as my debts.', 'He takes a week to get into that and you want to rush him?', 'Do NOT block that! Oh, you blocked it.', 'There is a man in there somewhere. I think.', 'Wait for the big swing, then hit the tin!'],
    after: [['king', 'What was in the armour? Somebody look!'], ['foe', '...feelings...'], ['king', 'Put the helmet back on him. Put it BACK.']] },
  { name: 'Mort', voice: { pitch: 158, size: 0.95, rough: 0.35, breath: 0.6 }, title: 'the Necromancer’s Apprentice', hp: 390, speed: 3, poise: 18, power: 0.85, weapon: 'staff', rest: [0.8, 1.6], keep: 6.5, minions: ['skeleton', 'skeleton'],
    look: { hat: 'hood', cloth: 0x4f4a5c, skirt: 0x4f4a5c, sleeve: 0x4f4a5c, skin: 0xb8bfa8, beard: 0x5f5a66, fat: 0.95 },
    moves: [{ style: 'cast', rate: 3, near: 2.5, far: 16, wind: 0.65, shot: 'orb' }, { style: 'cast', rate: 1.6, near: 3, far: 16, wind: 0.85, shot: 'fan' }, slash({ rate: 2.5, wind: 0.5, damage: 18 }), { style: 'roar', rate: 1.8, near: 0, far: 16, wind: 1.1, summon: 'skeleton', most: 3, still: true }],
    before: [['king', 'Mort is still an apprentice. He keeps failing the written exam.'], ['foe', 'They are VERY strict about the footnotes!'], ['king', 'He brings friends. He has to dig them up first.']],
    barks: ['One of those is my uncle!', 'Get close to him! Wizards hate that!', 'He is marking his own homework again.', 'He failed the exam twice, you know. Both times fatally.', 'Hit the glowing thing back at him! I love that one!', 'They are only bones. You have some too. For now.', 'Do not let him start another one. It is crowded enough!'],
    after: [['king', 'Uncle Rupert, go back to bed.'], ['you', 'Three more?'], ['king', 'Three more. You will not hear the next one.']] },
  { name: 'Kage', voice: { pitch: 120, size: 1, breath: 1, loud: 0.7 }, title: 'the Quiet One', hp: 320, speed: 4.4, poise: 20, power: 0.5, weapon: 'katana', rest: [1.1, 1.9], keep: 3.6, evade: 0.2, block: 0.08,
    look: { hat: 'ninja', cloth: 0x3c4350, legs: 0x343a46, sleeve: 0x3c4350, belt: 0x9c5a50, boot: 0x343a46, fat: 0.9 },
    moves: [slash({ rate: 2, wind: 0.36, combo: ['back', 'thrust'] }), { style: 'thrust', rate: 2.4, near: 3.2, far: 9, wind: 0.55, lunge: 16, swing: 0.3, damage: 22 }, { style: 'throw', rate: 1.8, near: 4, far: 14, wind: 0.42, shot: 'stars' }],
    before: [['king', 'Kage has not spoken in fourteen years.'], ['foe', '...'], ['king', 'See? Riveting. Watch the shoulders. When they stop, you should start.']],
    barks: ['Where did he go? Oh. There.', 'He does my accounts, too. Silently.', 'Blink and you are soup!', 'He left his last fight before it started. And won.', 'I tried to give him a bell. He gave it back. While I slept.', 'Listen for him! No, that will not help. Forget I said it.', 'Keep that guard up! He loves a gap.'],
    after: [['foe', 'Ow.'], ['king', 'FOURTEEN YEARS! And that is what he goes with!'], ['king', 'Two left. I hope you like trees.']] },
  { name: 'Big Olga', voice: { pitch: 112, size: 1.22, rough: 0.15, loud: 1.15 }, title: 'the Gardener', hp: 680, speed: 2.7, poise: 70, power: 0.56, weapon: 'trunk', size: 1.62, rest: [0.8, 1.5], keep: 3.4, minions: ['twig', 'twig'],
    look: { hat: 'braids', cloth: 0x6f7d5b, legs: 0x5d5348, strap: 0x5a4334, fat: 1.25, skin: 0xe0b894, boot: 0x5a4334 },
    moves: [slash({ rate: 2.5, wind: 0.7, combo: ['back'] }), over({ rate: 2, wind: 0.9, ring: 7 }), { style: 'charge', rate: 1.6, near: 4, far: 11, wind: 0.8, lunge: 10, swing: 0.9, steer: 0.8, damage: 34 }, { style: 'spin', rate: 1.1, wind: 0.95, swing: 0.8, turns: 2, reach: 3, arc: 3.2, rest: 1.1 }],
    before: [['king', 'Olga does my hedges. She does not use shears.'], ['foe', 'You stepped on flower bed. On way in.'], ['you', 'I am so sorry.'], ['foe', 'You will be mulch.']],
    barks: ['Not the pillars, Olga!', 'She waters the plants with tears. Not hers.', 'I have never felt so safe. Up here.', 'That tree was in my garden this morning!', 'Go under it! You are short, use it!', 'She calls that one a sapling.', 'The nephews are worse. They bite.'],
    after: [['foe', 'You fight good. I plant you nice flower.'], ['king', 'She has never planted ME a flower.'], ['king', 'Clear the pit! Clear the first three rows! Somebody fetch the BIG key!']] },
  { name: 'Vharoth', title: 'the Last Dragon', beast: 'dragon', hp: 860, speed: 3.3, poise: 85, power: 0.8, weapon: 'fang', size: 1.62, rest: [0.75, 1.5], keep: 3.8, tune: 'beast',
    voice: { beast: 0.7 },
    moves: [{ style: 'bite', rate: 2.2, wind: 0.6, swing: 0.22, reach: 1.9, damage: 29, arc: 0.55, lunge: 4, push: 8 }, { style: 'claw', rate: 2, wind: 0.6, swing: 0.22, reach: 1.6, damage: 25, arc: 1, combo: ['clawL'] }, { style: 'tail', rate: 1.5, wind: 0.8, swing: 0.55, reach: 1.95, damage: 28, arc: 3.2, push: 14, heavy: true, rest: 0.9 }, { style: 'breath', rate: 2, near: 2.6, far: 10, wind: 0.95, swing: 1.5, reach: 0, damage: 0, breath: true, steer: 0.85, still: true, rest: 0.9 }, { style: 'spit', rate: 1.6, near: 4.5, far: 16, wind: 0.7, swing: 0.25, reach: 0, damage: 0, shot: 'fire' }, { style: 'pounce', rate: 1.6, near: 4.5, far: 13, wind: 0.95, swing: 0.8, lunge: 9.5, leap: 1.9, late: 0.62, reach: 1.2, damage: 30, arc: 1.2, push: 12, heavy: true, ring: 7, rest: 1 }, { style: 'stomp', rate: 1.2, wind: 0.95, swing: 0.22, reach: 1.5, damage: 28, arc: 0.9, ring: 6.5, rest: 0.8 }],
    before: [['king', 'One left. He came with the castle.'], ['you', 'He?'], ['king', 'We had to take the gate off its hinges. Vharoth! BREAKFAST!'], ['foe', 'RRRAAAAAAAAAAAGH!'], ['you', '...I would like the baker back, please.'], ['king', 'When he breathes in, do not be where he is looking. That is all the wisdom I have.']],
    barks: ['Mind the curtains, Vharoth! They are new!', 'When he breathes in, MOVE!', 'My great-grandfather lost to him. And my grandfather. Father took up painting.', 'The tail! Watch the TAIL!', 'He was this big when we got him. He was always this big.', 'Up close, he cannot burn you! He can bite you, though!', 'I can feel that from HERE! My eyebrows!'],
    after: [['foe', 'Hrrrmmmm.'], ['king', 'No. No, that was the last one. That was ALL of them. That was a DRAGON!'], ['you', 'You said there was a tenth.'], ['king', '...So I did.']] },
];

export const KING = { name: 'King Aldous', voice: { pitch: 124, size: 1.02, wobble: 0.07, nasal: true, loud: 1.1 }, title: 'the Bored', hp: 260, speed: 3.3, poise: 40, power: 0.6, weapon: 'royal', size: 1.12, rest: [0.7, 1.4], keep: 2.8, block: 0.25,
  look: { hat: 'crown', cloth: 0x7a3f3f, legs: 0x4b3b42, fur: 0xe2dccd, cape: 0x8d4f48, sleeve: 0x7a3f3f, belt: 0xc3a058, fat: 1.12, brow: 0xd8d2c6 },
  before: [['king', 'Thirty years I have sat in this chair. Thirty years of watching other people have all the fun.'], ['king', 'Do you know why nobody has met the tenth?'], ['you', 'Because it is you.'], ['king', 'Because it is ME! Oh, you ruined it. Hold my goblet.']],
  landed: [['king', 'Mind the crown. It is load bearing.']],
  after: [['king', 'Ha... ha ha! THAT is what it feels like!'], ['king', 'I was so bored, little gladiator. And you were so... inconvenient.'], ['you', 'You fight well, for a man in slippers.'], ['king', 'Take it. The crown. It pinches at the back. You get used to it.']],
  // three health bars, three moods
  stages: [
    { hp: 470, title: 'the Bored', weapon: 'royal',
      moves: [slash({ rate: 3, wind: 0.5, combo: ['back'] }), { style: 'thrust', rate: 1.8, near: 2.6, far: 5.5, wind: 0.55, lunge: 9 }, over({ rate: 1.5, wind: 0.75, damage: 30 })],
      barks: ['Is this the bit where I am meant to be worried?', 'I used to do this before breakfast.', 'Stand up straight when I am hitting you!', 'My tailor is watching. Look alive!', 'Oh, good parry. Wait. Am I meant to say that?', 'Thirty years on that cushion. My back is killing me.', 'I had a speech for this bit. I left it upstairs.', 'Swing properly! They paid for these seats!'] },
    { hp: 540, title: 'the Amused', weapon: 'royal', speed: 3.9, rest: [0.5, 1.1], poise: 52, nocape: true, call: ['guard', 'guard'],
      script: [['king', 'You cut my cape. That was my FATHER’S cape.'], ['king', 'Good. I hated it. Guards! Come and join in!']],
      moves: [slash({ rate: 3, wind: 0.44, combo: ['back', 'over'] }), { style: 'thrust', rate: 2, near: 3, far: 8, wind: 0.5, lunge: 14, swing: 0.32 }, { style: 'spin', rate: 1.4, wind: 0.7, swing: 0.75, turns: 2, lunge: 4, steer: 2, arc: 3.2, rest: 0.9 }, over({ rate: 1.6, near: 3, far: 8, wind: 0.75, lunge: 10, leap: 1.2, ring: 5.5 })],
      barks: ['Oh, this is much better than chess!', 'I had forgotten I had knees!', 'Again! Do that again!', 'You are the best Tuesday I have ever had.', 'Guards! No, not in front of me! Beside me!', 'Is it warm down here or is that me? It is me!', 'My doctor said gentle exercise. Ha!', 'You hit like someone with somewhere to be!'] },
    { hp: 640, title: 'Unchained', weapon: 'scepter', speed: 4.3, rest: [0.35, 0.9], poise: 75, size: 1.38,
      script: [['king', 'Enough sword. Bring me the BIG one.'], ['king', 'Nine fighters could not wake me up, gladiator. You have. Now finish it, or I will!']],
      moves: [slash({ rate: 2.6, wind: 0.46, combo: ['back', 'over'] }), over({ rate: 2.2, wind: 0.7, ring: 7.5 }), over({ rate: 2, near: 3.5, far: 11, wind: 0.75, lunge: 13, leap: 1.7, swing: 0.4, ring: 8 }), { style: 'spin', rate: 1.4, wind: 0.75, swing: 1.1, turns: 3, lunge: 5, steer: 2.6, arc: 3.2, rest: 1.1 }, { style: 'charge', rate: 1.3, near: 4, far: 12, wind: 0.6, lunge: 12, swing: 0.7, steer: 0.8, damage: 36 }],
      barks: ['I AM NOT BORED! I AM NOT BORED!', 'Is that all? Please say it is not all!', 'Thirty years! THIRTY YEARS!', 'Come on! For the good seats!', 'The crown stays ON! It is load bearing!', 'You will have to do better than nine of my friends!', 'I can feel my ARMS! Both of them!', 'Nobody sits in my chair! NOBODY!'] },
  ] };

// how hard the pit is: multipliers on every opponent's damage, health, speed, wind-up, pause between attacks and
// resistance to being staggered, and the time you have to parry
export const LEVELS = {
  easy: { name: 'Easy', damage: 0.7, hp: 1, speed: 1, wind: 1, rest: 1, poise: 1, parry: 0.2, crowd: 2 },
  medium: { name: 'Medium', damage: 0.95, hp: 1.1, speed: 1.06, wind: 0.92, rest: 0.8, poise: 1.15, parry: 0.18, crowd: 2 },
  hard: { name: 'Hard', damage: 1.2, hp: 1.2, speed: 1.14, wind: 0.84, rest: 0.6, poise: 1.4, parry: 0.15, crowd: 3 },
};
export const YOU = { name: 'You', voice: { pitch: 172, size: 0.94 }, hp: 100, speed: 4.7, team: 'you', poise: 30, weapon: 'wooden', look: { hat: 'gladiator', cloth: 0x4f7f86, skirt: 0x7a5a40, strap: 0x7a5a40, legs: 0xd9a981, boot: 0x7a5a40, belt: 0xb08d57 } };
// The king says each line once before he repeats any (see fresh() in main.js).
export const TAUNTS = [
  'Get up! I have not finished my snack!',
  'Is that it? Somebody poke them.',
  'You are lying on my good sand.',
  'One heart down. I am keeping count, on my fingers.',
  'Up you get! The floor is for the losers!',
  'Was that a tactic? Was it?',
  'I have seen soup stand up faster than that.',
  'Ooh. I felt that from here. Do it to them instead!',
  'Rub some sand on it!',
];
export const KING_TAUNTS = [
  'Up! Up! I am not finished!',
  'No lying down! That is my job!',
  'On your feet! It was only a little tap!',
  'Do not you dare stop now!',
  'Oh, get up, I barely leaned on you!',
  'Is that all your hearts? Check your pockets!',
];
export const LOSSES = [
  'Sweep that up. Then send it back in, I suppose.',
  'Disappointing. Do it again, but better.',
  'Well, that was short. Again!',
  'I looked down for one grape. ONE grape.',
  'Put them back together and open the gate.',
  'The crowd would like its money back. So would I.',
  'So close! No, I am being kind. Again.',
  'I have written that down as a warm-up. Go on.',
];
// when the king himself takes your last heart
export const KING_WINS = [
  'Oh. Oh no. I liked you. Somebody fetch the next one.',
  'And THAT is why I wear the crown!',
  'Thirty years, and I have still got it! Did everyone see?',
  'You got further than any of them. I shall tell people it was close.',
  'Nine friends of mine, and it took me to stop you. Well fought, little gladiator.',
  'Ha! My knees hurt, my back hurts, and I have never been happier!',
  'Bury them with honours. No, wait, they are twitching. Bring them back!',
  'The chair is still mine. It is still not comfortable.',
];
export const CHATTER = [
  'More! No, less talking, more bonking!',
  'Somebody bring me grapes. The good grapes.',
  'I had a bet on this. I will not say on whom.',
  'Is it lunch yet? Carry on, I can do both.',
  'You there, in the third row! Sit DOWN!',
  'In my day we fought uphill. Both ways.',
  'Lovely footwork. Terrible everything else.',
  'I could do that. I choose not to.',
  'Left! No, my left!',
  'Ooh, that is going to be a bruise.',
  'This is why I had the walls padded. They are not padded? Oh.',
  'If you win I will have to learn your name.',
  'Keep going! The bard is running out of rhymes!',
  'Who taught you that? Get them out of my kingdom!',
  'I nearly put my cup down for that one.',
  'Try hitting them more than they hit you. Free advice.',
];
export const PARRIED = [
  'A parry! I saw a parry!',
  'Clang! Best noise in the kingdom!',
  'Oh, very neat. Show-off.',
  'Right on the button! Do another!',
  'Did you see that? Tell me you all saw that!',
  'Now hit them while they are confused!',
];
export const WEAK = [
  'You are wobbling! Block something!',
  'Careful, there is more of you on the sand than in you!',
  'Back off and breathe, you daft turnip!',
  'I can see daylight through you. Shield up!',
  'Do not die yet. My pudding is coming.',
];
export const HALFWAY = [
  'Halfway! I may put my book down.',
  'Oh! You might actually do this.',
  'They are slowing down! So are you, mind.',
  'Finish it! I have a kingdom to neglect!',
  'Half gone! The other half is always angrier.',
  'The odds are shifting. I do not like the odds shifting.',
];
export const ENDING = [['you', 'I hereby decree...'], ['you', '...that nobody has to fight anybody.'], ['king', 'BOO!'], ['you', '...except on Tuesdays.'], ['king', 'Long live the King!']];

// What the light tells you when you fall: what got you, and what to try. how = the kind of hit; '*' = anything else.
const HOW = { slash: 'swing', back: 'backswing', over: 'overhead smash', thrust: 'lunge', charge: 'charge', spin: 'spin', claw: 'claws', clawL: 'claws', bite: 'bite', pounce: 'pounce', stomp: 'stomp', tail: 'tail', orb: 'spell', fan: 'spells', stars: 'throwing stars', flame: 'fire', fire: 'fireball', ring: 'shockwave' };
const TIPS = {
  Barnaby: { over: 'When the pin goes up over his head, step to one side and hit him while he recovers.', '*': ['He swings slowly. Wait for him to miss, then take two hits and back away.', 'Hold right click to block. Block just as the pin arrives and he will be stunned.'] },
  'Squire Percival': { thrust: 'He lunges from a few steps away. Roll sideways, never backwards.', '*': ['His shield only covers his front. Swing right after he does, while it is down.', 'Block at the last moment. A parry leaves him wide open, shield or not.'] },
  Gorefang: { pounce: 'He crouches before he pounces. Roll towards him or to the side, and he will sail past you.', bite: 'The claws come first, then the bite. Do not relax after the second swipe.', ring: 'A roar knocks you down up close. Back away or roll when he lifts his head.', '*': ['Stay beside him, not in front of him. All the knives are at the front.', 'He never lets you rest at a distance. Stay close, and roll through the swipes.'] },
  Bjorn: { spin: 'You cannot out-hit the spin. Keep away until he stops, then he is dizzy and yours.', over: 'When he leaps, roll under him and hit his back.', '*': ['His axes come in threes. Block all three before you answer.', 'Save some stamina. An empty bar means your block breaks.'] },
  'Ser Clankalot': { ring: 'The hammer makes the floor hit you. Roll as the ring reaches your feet.', over: 'Do not block the big hammer. Roll past it and hit him from behind.', '*': ['He is slow to turn. Keep walking around him.', 'He barely notices light hits. Take two, leave, and come back.'] },
  Mort: { orb: 'Block an orb at the last moment and it flies back at him.', fan: 'The spells spread out as they travel. Stand far away and walk through the gaps.', '*': ['Run straight at Mort. He is weak up close and dangerous far away.', 'He will keep calling skeletons. Beat him, not them.'] },
  Kage: { thrust: 'His shoulders go still just before he dashes. Roll the moment they do.', stars: 'The stars fly in a narrow fan. One step sideways is enough.', '*': ['He attacks in threes. Keep your guard up until the third.', 'Do not chase him. Let him come to you, and parry.'] },
  'Big Olga': { ring: 'When the tree lands, roll through the ring it makes.', charge: 'She cannot turn while she charges. Let her get close, then roll sideways.', '*': ['Stay near her knees. The tree is worst at its tip.', 'The nephews go down quickly. Clear them before you turn to her.'] },
  Vharoth: { flame: 'When he pulls his head back, he is breathing in. Run around to his side, not away.', fire: 'The fireball is slow. Roll through it, or block late to send it back.', tail: 'If you stand behind him, the tail comes round. Roll as he starts to turn.', pounce: 'When his wings open he is about to jump. Keep moving, then roll as he lands.', ring: 'Roll through the shockwave as it reaches your feet.', bite: 'His head draws back before a bite. Roll to the side and hit his neck.', '*': ['Stay by his shoulder. He burns what is in front and swats what is behind.', 'A quick weapon gets more hits between his attacks than a heavy one.'] },
  'King Aldous': { spin: 'He spins longer than you can block. Give him room until he stops.', ring: 'Roll through the ring when the sceptre hits the ground.', charge: 'Let him run at you, then roll sideways at the last moment.', thrust: 'He covers a lot of ground with that lunge. Roll to the side, not back.', '*': ['Your health comes back each time he loses a health bar. You only need to outlast one at a time.', 'He leaves a gap after his third swing. That is your moment.', 'The bigger he gets, the slower he recovers. Wait for the big swing.'] },
  helpers: ['The small ones hurt you while you watch the big one. Clear them first.', 'Keep them all on one side of you. Never stand in the middle.'],
};
export function lesson(foe, hit) {
  const by = hit?.by || foe, mine = TIPS[foe.name], how = HOW[hit?.how];
  const who = by.minion ? (by.def.kind === 'twig' ? 'One of Olga’s nephews' : `A ${by.name.toLowerCase()}`) : by.name, a = /^(claws|spells|throwing stars|fire)$/.test(how) ? '' : /^[aeiou]/.test(how) ? 'an ' : 'a ';
  return { what: `${who} got you${how ? ` with ${a}${how}` : ''}.`, tips: by.minion ? [TIPS.helpers, mine['*']] : [[mine[hit?.how]].filter(Boolean), mine['*']] };
}
