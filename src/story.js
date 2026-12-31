// story.js - new missions, street lines and shop signs for Port Calder. Data only.
// MISSIONS uses the same shape as STORY in missions.js, and only places already listed in its AT table.
// They follow on from 'Low Water'. The one new field is `fails`: lines to show instead of the stock failure text.
// d drive to · p deliver · s steal a vehicle · c chase · f shootout · e lose the police

export const MISSIONS = [
  { id: 'newpaint', title: 'New Paint', pay: 4000, start: 'mile',
    brief: '"Stagg is painting his own cars in Marr colours and overcharging widows. Fetch me one before the paint dries."',
    outro: '"He spelled Marr with one R. I am almost flattered."',
    steps: [
      { k: 'd', at: 'cannery', text: 'Find the false cab by the cannery', radius: 30 },
      { k: 's', at: 'cannery', car: 'taxi', text: 'Take the false cab' },
      { k: 'e', level: 1, text: 'Lose the police' },
      { k: 'p', at: 'rank', text: 'Bring the false cab to the rank', slack: 24, car: 'taxi', careful: true },
    ],
    fails: { wrecked: 'That was evidence. Now it is scrap.', late: 'The paint dried. So did Dilys\'s patience.', lost: 'You left it with the engine running. Someone said thank you.', dead: 'Dilys has put your mug at the back of the shelf.' } },

  { id: 'nettle', title: 'Nettle Goes North', pay: 6500, start: 'bank',
    brief: '"Nettle has stopped keeping Stagg\'s books and started keeping copies. Get to her flat in Meridian before his lads finish climbing the stairs."',
    outro: '"She has asked for a window seat and a new surname. I gave her both."',
    steps: [
      { k: 'd', at: 'meridian', text: 'Get to Nettle\'s flat', radius: 26 },
      { k: 'f', at: 'meridian', count: 4, arms: ['bat', 'pistol', 'bat', 'pistol'], text: 'Clear Stagg\'s lads off the steps' },
      { k: 'p', at: 'upper', text: 'Drive Nettle to Upper Calder', slack: 24, car: true, careful: true },
    ],
    fails: { wrecked: 'Nettle would like to walk from here.', late: 'The last coach left. Nettle was not on it.', lost: 'Nettle counts seconds for a living. You ran out of them.', dead: 'Four on the stairs, one on the pavement.' } },

  { id: 'fares', title: 'Exact Change', pay: 8000, start: 'station',
    brief: '"Every driver on the south rank pays Stagg a tin of coins a week. The tins go out in one van, and today I would like them back."',
    outro: '"I am returning every coin by hand. It may take until spring."',
    steps: [
      { k: 'd', at: 'ropeyard', text: 'Wait for the van in Ropeyard', radius: 45 },
      { k: 'c', from: 'ropeyard', at: 'saltgate', type: 'van', speed: 15, text: 'Stay on the van until it gives up' },
      { k: 'f', at: 'saltgate', count: 3, arms: ['pistol', 'bat', 'smg'], text: 'Take the tins from the crew' },
      { k: 'p', at: 'station', text: 'Carry the tins back to the station rank', slack: 26, car: true },
    ],
    fails: { wrecked: 'Forty tins of change, all over the road.', late: 'The drivers gave up and went home. So did the money.', lost: 'It rattled the whole way, and you still lost it.', dead: 'You were short by one driver.' } },

  { id: 'goodchair', title: 'The Good Chair', pay: 13000, start: 'mile',
    brief: '"Stagg has bought the licence board a dinner, and tomorrow they close Marr Cabs. Borrow his car, with the envelope still under the seat."',
    outro: '"Six names, six amounts, and a receipt. The man kept a receipt."',
    steps: [
      { k: 's', at: 'upper', car: 'coupe', text: 'Take Stagg\'s car from Upper Calder' },
      { k: 'e', level: 3, text: 'Lose the police' },
      { k: 'd', at: 'bank', text: 'Meet Dilys outside the bank' },
      { k: 'p', at: 'chapel', text: 'Get the envelope to the board member with a conscience', slack: 22, car: true },
    ],
    fails: { wrecked: 'The envelope burned. So did the dinner jacket.', late: 'The board has voted. You were not invited.', lost: 'You parked the only proof in the city and walked off.', dead: 'Tomorrow came early.' } },

  { id: 'lastfare', title: 'Last Fare', pay: 20000, start: 'rank',
    brief: '"Stagg is leaving tonight with everyone\'s money and my late husband\'s watch. Stop his car, then ask him for both."',
    outro: '"It still runs four minutes slow. Leave it. Go home, love, the meter is off."',
    steps: [
      { k: 'd', at: 'yard', text: 'Get to Stagg\'s yard', radius: 45 },
      { k: 'c', from: 'yard', at: 'lot', type: 'sedan', speed: 14, text: 'Run Stagg down before the docks' },
      { k: 'f', at: 'lot', count: 4, arms: ['pistol', 'bat', 'pistol', 'smg'], text: 'Get through his last loyal men' },
      { k: 'e', level: 2, text: 'Lose the police' },
      { k: 'p', at: 'pier', text: 'Bring Dilys the watch', slack: 30, car: true },
    ],
    fails: { wrecked: 'The watch survived. The cab did not.', late: 'Dilys waited until the lamps came on. Then she stopped.', lost: 'His boat has a head start and your fare in it.', dead: 'Stagg tipped his hat as he passed.' } },
];

export const STREET_LINES = {
  calm: [
    'Look at that light. You could butter it.', 'Tide\'s going out. So am I.', 'I had the soup. I regret the soup.', 'She says the crane waves back.',
    'Marr Cabs? They still have two cars?', 'My knee says rain. My knee is a liar.', 'Best hour of the day, this.', 'He proposed on the pier. The gull ate the ring box.',
    'Is it Friday, or does it just feel like it?', 'I only came out for bread.', 'You can smell the salt from the fourth floor.', 'They painted the lighthouse again. Same white.',
    'Save me a bench if you get there first.', 'I like the city better from the water.',
  ],
  annoyed: [
    'That was my foot. It still is.', 'The pavement is this bit.', 'Do you drive like that sober?', 'Oh, take your time. I live here now.',
    'Horn works, then. Shame about the brakes.', 'I have had that hat longer than you have had a licence.', 'Lovely. Sand in my coffee.', 'Were you raised in a car park?',
    'Mind the bench! People sit on that!', 'I am writing down your number. I need a pen.', 'Somebody has to fix that lamp, you know.', 'One nice evening. I asked for one.', 'Do that again and I will tut louder.',
  ],
  scared: [
    'Get down! Get down!', 'Not the car, please, my shopping is in it!', 'Somebody ring somebody!', 'Behind the wall, now!',
    'I did not see anything! I have terrible eyes!', 'He has a gun!', 'Run for the beach!', 'Take it! The clutch sticks!',
    'Is it over? Tell me it is over.', 'Keep your head down and hold my hand.', 'They are coming back!', 'I am too old to run and I am running!', 'Leave the bags! Leave them!',
  ],
};

export const SHOPS = [
  { name: 'Gannet & Daughters', slogan: 'Fish, mostly', type: 'food' },
  { name: 'The Damp Page', slogan: 'Used books, dried', type: 'books' },
  { name: 'Brine Street Barbers', slogan: 'Shorter than before', type: 'barber' },
  { name: 'Mister Lantern', slogan: 'Bulbs and bright ideas', type: 'hardware' },
  { name: 'Oddfellow Keys', slogan: 'Locked out? Come in', type: 'locksmith' },
  { name: 'Tern & Tide Travel', slogan: 'Leave for a bit', type: 'travel' },
  { name: 'Second Wind Cycles', slogan: 'Wheels, twice loved', type: 'cycles' },
  { name: 'Mrs Pell\'s Pies', slogan: 'Hot until three', type: 'food' },
  { name: 'The Quiet Drum', slogan: 'Instruments and apologies', type: 'music' },
  { name: 'Anchor & Ivy Florist', slogan: 'Say it by six', type: 'florist' },
  { name: 'Low Sun Opticians', slogan: 'Squint no more', type: 'optician' },
  { name: 'Ferrier Marine Paint', slogan: 'Every blue there is', type: 'marine' },
  { name: 'Cold Comfort Ices', slogan: 'Two scoops minimum', type: 'food' },
  { name: 'Threadneedle Bay', slogan: 'Hems while you wait', type: 'tailor' },
  { name: 'Barnacle Loans', slogan: 'We hold on', type: 'pawn' },
  { name: 'The Copper Ladle', slogan: 'Soup. Bread. Leave happy', type: 'food' },
  { name: 'Harbour Radio Repair', slogan: 'We hear you', type: 'repair' },
  { name: 'Pilchard\'s Toys', slogan: 'Batteries sold separately', type: 'toys' },
  { name: 'Long Shadow Photo', slogan: 'Golden hour, daily', type: 'photo' },
  { name: 'Mooring Mattresses', slogan: 'Drop anchor here', type: 'furniture' },
  { name: 'Salt & Vellum', slogan: 'Letters worth keeping', type: 'stationery' },
  { name: 'The Tin Pelican', slogan: 'Open when lit', type: 'bar' },
  { name: 'Quill & Rudder', slogan: 'Maps, charts, arguments', type: 'maps' },
  { name: 'Clement\'s Clocks', slogan: 'Nearly right', type: 'clocks' },
  { name: 'Gullwing Laundrette', slogan: 'Nothing stays spotless', type: 'laundry' },
];
