import { BusStandSpec, GameMapId, InteractablePoint } from '../types';

export interface MapCatalogEntry {
  id: GameMapId;
  title: string;
  bnTitle: string;
  badge: string;
  subtitle: string;
  highlights: string[];
}

export const MAP_CATALOG: MapCatalogEntry[] = [
  {
    id: 'dhaka',
    title: 'Greater Dhaka Open World',
    bnTitle: 'ঢাকা ওপেন ওয়ার্ল্ড (ডিফল্ট)',
    badge: 'Default Map',
    subtitle: 'Mirpur 1–14, Uttara, Gulshan, Farmgate, Dhanmondi, Motijheel, Puran Dhaka & Sadarghat.',
    highlights: ['MRT-6 Metro Rail', '20 Bus Stands', '58 Footpath Hawkers', 'High Traffic Jam'],
  },
  {
    id: 'airport',
    title: 'Hazrat Shahjalal Int. Airport',
    bnTitle: 'হজরত শাহজালাল আন্তর্জাতিক বিমানবন্দর',
    badge: 'New Map 2',
    subtitle: 'Terminal 1/2/3, Airport Road, VIP Gate, ATC Control Tower, Runway 14/32 & live airplanes flying/landing.',
    highlights: ['Live Takeoff & Landing Jets', 'Walkable Terminal & Apron', 'Airport Road Traffic', 'Bus Stand & Hawkers'],
  },
  {
    id: 'kamalapur',
    title: 'Kamalapur → Chattogram Rail Corridor',
    bnTitle: 'কমলাপুর থেকে চট্টগ্রাম রেলপথ (সব স্টেশন)',
    badge: 'New Map 3',
    subtitle: '46km 24-station route (2km apart) from Kamalapur to Chattogram: N1 Highway on one side and 20–40 story towers on the other!',
    highlights: ['24 Stations (2km Apart)', 'Local + Intercity Trains', 'Highway One Side · Traffic', '20–40 Story Skyline'],
  },
];

export interface RailStationSpec {
  id: string;
  name: string;
  bnName: string;
  x: number;
  isIntercityStop: boolean;
  isJunction?: boolean;
  hasLevelCrossing?: boolean;
  landmark?: 'kamalapur' | 'chattogram' | 'meghna_west' | 'meghna_east' | 'hills';
}

export const RAIL_STATIONS: RailStationSpec[] = [
  { id: 'st_kamalapur', name: 'Kamalapur (Dhaka)', bnName: 'কমলাপুর (ঢাকা)', x: 0, isIntercityStop: true, isJunction: true, landmark: 'kamalapur' },
  { id: 'st_tejgaon', name: 'Tejgaon', bnName: 'তেজগাঁও', x: 2000, isIntercityStop: false, hasLevelCrossing: true },
  { id: 'st_banani', name: 'Banani', bnName: 'বনানী', x: 4000, isIntercityStop: false },
  { id: 'st_cantt', name: 'Dhaka Cantonment', bnName: 'ঢাকা ক্যান্টনমেন্ট', x: 6000, isIntercityStop: false, hasLevelCrossing: true },
  { id: 'st_bimanbondor', name: 'Bimanbondor (Airport)', bnName: 'বিমানবন্দর', x: 8000, isIntercityStop: true, isJunction: true },
  { id: 'st_tongi', name: 'Tongi Junction', bnName: 'টঙ্গী জংশন', x: 10000, isIntercityStop: true, isJunction: true, hasLevelCrossing: true },
  { id: 'st_pubail', name: 'Pubail', bnName: 'পুবাইল', x: 12000, isIntercityStop: false },
  { id: 'st_ghorashal', name: 'Ghorashal Flag', bnName: 'ঘোড়াশাল', x: 14000, isIntercityStop: false, hasLevelCrossing: true },
  { id: 'st_narsingdi', name: 'Narsingdi', bnName: 'নরসিংদী', x: 16000, isIntercityStop: true, isJunction: true, hasLevelCrossing: true },
  { id: 'st_methikanda', name: 'Methikanda', bnName: 'মেথিকান্দা', x: 18000, isIntercityStop: false },
  { id: 'st_bhairab', name: 'Bhairab Bazar Jn', bnName: 'ভৈরব বাজার জংশন', x: 20000, isIntercityStop: true, isJunction: true, landmark: 'meghna_west' },
  { id: 'st_ashuganj', name: 'Ashuganj', bnName: 'আশুগঞ্জ', x: 22000, isIntercityStop: false, landmark: 'meghna_east' },
  { id: 'st_brahmanbaria', name: 'Brahmanbaria', bnName: 'ব্রাহ্মণবাড়িয়া', x: 24000, isIntercityStop: true, hasLevelCrossing: true },
  { id: 'st_akhaura', name: 'Akhaura Junction', bnName: 'আখাউড়া জংশন', x: 26000, isIntercityStop: true, isJunction: true },
  { id: 'st_quasba', name: 'Quasba', bnName: 'কসবা', x: 28000, isIntercityStop: false },
  { id: 'st_cumilla', name: 'Cumilla', bnName: 'কুমিল্লা', x: 30000, isIntercityStop: true, isJunction: true, hasLevelCrossing: true },
  { id: 'st_laksam', name: 'Laksam Junction', bnName: 'লাকসাম জংশন', x: 32000, isIntercityStop: true, isJunction: true },
  { id: 'st_nangolkot', name: 'Nangolkot', bnName: 'নাঙ্গলকোট', x: 34000, isIntercityStop: false },
  { id: 'st_hasanpur', name: 'Hasanpur', bnName: 'হাসানপুর', x: 36000, isIntercityStop: false },
  { id: 'st_feni', name: 'Feni Junction', bnName: 'ফেনী জংশন', x: 38000, isIntercityStop: true, isJunction: true, hasLevelCrossing: true },
  { id: 'st_mirsharai', name: 'Mirsharai (Chinki Astana)', bnName: 'মিরসরাই', x: 40000, isIntercityStop: false, landmark: 'hills' },
  { id: 'st_sitakunda', name: 'Sitakunda', bnName: 'সীতাকুণ্ড', x: 42000, isIntercityStop: true, hasLevelCrossing: true, landmark: 'hills' },
  { id: 'st_pahartali', name: 'Pahartali', bnName: 'পাহাড়তলী', x: 44000, isIntercityStop: true, hasLevelCrossing: true, landmark: 'hills' },
  { id: 'st_chattogram', name: 'Chattogram Station', bnName: 'চট্টগ্রাম রেলওয়ে স্টেশন', x: 46000, isIntercityStop: true, isJunction: true, landmark: 'chattogram' },
];

export const AIRPORT_INTERACTABLES: InteractablePoint[] = [
  {
    id: 'airport_departure_cafe',
    type: 'shop',
    title: 'HSIA Terminal 2 Lounge Cafe',
    subtitle: 'Airside Espresso, Snacks & Duty-Free Drinks',
    bnTitle: 'টার্মিনাল ২ লাউঞ্জ ক্যাফে',
    position: { x: 24, y: 0.25, z: 36 },
    radius: 4.5,
    actionLabel: 'Airport Cafe',
    items: [
      {
        id: 'hsia_espresso',
        name: 'Departure Espresso & Croissant',
        bnName: 'এয়ারপোর্ট কফি ও ক্রোসাঁ',
        price: 140,
        energyRestore: 55,
        description: 'Freshly brewed coffee overlooking Runway 14/32.',
      },
      {
        id: 'hsia_water',
        name: 'Chilled Mineral Water',
        bnName: 'ঠান্ডা পানি',
        price: 30,
        energyRestore: 20,
        description: 'Traveler hydration bottle.',
      },
      {
        id: 'hsia_biryani',
        name: 'Biman Executive Biryani Box',
        bnName: 'বিমান এক্সিকিউটিভ বিরিয়ানি',
        price: 220,
        energyRestore: 90,
        description: 'Warm Dhaka spiced biryani before boarding.',
      },
    ],
  },
  {
    id: 'airport_vip_cha',
    type: 'shop',
    title: 'Airport Gate Tong & Jhalmuri',
    subtitle: 'Arrival Gate Road Footpath Hawker & Tea',
    bnTitle: 'বিমানবন্দর গেট চা ও ঝালমুড়ি',
    position: { x: -22, y: 0.16, z: 108 },
    radius: 4.2,
    actionLabel: 'Order Tea',
    items: [
      {
        id: 'airport_dudh_cha',
        name: 'Arrival Gate Dudh Cha',
        bnName: 'দুধ চা',
        price: 15,
        energyRestore: 25,
        description: 'Hot milk tea for drivers & waiting relatives.',
      },
      {
        id: 'airport_jhalmuri',
        name: 'Spicy Footpath Jhalmuri',
        bnName: 'মসলাদার ঝালমুড়ি',
        price: 20,
        energyRestore: 25,
        description: 'Crunchy street snack outside Airport Terminal Gate.',
      },
    ],
  },
  {
    id: 'airport_police_post',
    type: 'police',
    title: 'Airport Traffic & Aviation Security',
    subtitle: 'HSIA Forecourt Control Post',
    bnTitle: 'বিমানবন্দর ট্রাফিক পুলিশ বক্স',
    position: { x: 26, y: 0.16, z: 112 },
    radius: 4.4,
    actionLabel: 'Security Post',
  },
];

export const AIRPORT_BUS_STANDS: BusStandSpec[] = [
  {
    id: 'bs_hsia_arrival',
    title: 'HSIA Terminal Arrival Bus Bay',
    bnTitle: 'বিমানবন্দর এরাইভাল বাস বে',
    x: -28,
    z: 96,
    yaw: Math.PI / 2,
  },
  {
    id: 'bs_hsia_highway',
    title: 'Airport Road Foot-Overbridge Stand',
    bnTitle: 'বিমানবন্দর সড়ক বাসস্ট্যান্ড',
    x: 42,
    z: 185,
    yaw: -Math.PI / 2,
  },
  {
    id: 'bs_hsia_cargo',
    title: 'HSIA Domestic & Cargo Village Stand',
    bnTitle: 'ডমেস্টিক ও কার্গো বাসস্ট্যান্ড',
    x: -95,
    z: 145,
    yaw: Math.PI / 2,
  },
];

export const KAMALAPUR_INTERACTABLES: InteractablePoint[] = [
  ...RAIL_STATIONS.map((st): InteractablePoint => ({
    id: `gate_${st.id}`,
    type: 'train',
    title: `${st.name} Platform`,
    subtitle: st.isIntercityStop
      ? 'Intercity Express + Local Commuter Train Stop'
      : 'Local & Commuter Train Stop (লোকাল ট্রেন স্টেশন)',
    bnTitle: st.bnName,
    position: { x: st.x, y: 0.85, z: -4 },
    radius: 8.5,
    actionLabel: 'Board Train',
    items: [
      {
        id: `ticket_ic_${st.id}`,
        name: 'Intercity Snigdha AC Ticket',
        bnName: 'আন্তঃনগর স্নিগ্ধা টিকিট',
        price: 380,
        energyRestore: 25,
        description: `Intercity express ticket from ${st.name} along Dhaka–Chattogram route.`,
      },
      {
        id: `ticket_local_${st.id}`,
        name: 'Local / Commuter Pass',
        bnName: 'লোকাল ও কমিউটার টিকিট',
        price: 45,
        energyRestore: 20,
        description: `Affordable all-stop local train ticket at ${st.name}.`,
      },
    ],
  })),
  {
    id: 'kamalapur_ticket_canteen',
    type: 'shop',
    title: 'Kamalapur Rail Canteen & Tea Stall',
    subtitle: 'Platform Singara, Tea & Biriyani Packet',
    bnTitle: 'কমলাপুর স্টেশন ক্যান্টিন ও চা',
    position: { x: 24, y: 0.45, z: 30 },
    radius: 4.5,
    actionLabel: 'Rail Canteen',
    items: [
      {
        id: 'rail_cha',
        name: 'Platform Ginger Dudh Cha',
        bnName: 'স্টেশন আদা দুধ চা',
        price: 15,
        energyRestore: 25,
        description: 'Classic paper-cup platform tea before departure.',
      },
      {
        id: 'rail_singara',
        name: 'Hot Rail Singara & Samucha',
        bnName: 'গরম সিঙ্গারা',
        price: 25,
        energyRestore: 30,
        description: 'Freshly fried station snacks.',
      },
      {
        id: 'rail_tehari',
        name: 'Kamalapur Rail Tehari Box',
        bnName: 'রেল স্টেশন তেহারি',
        price: 110,
        energyRestore: 75,
        description: 'Hot foil-packed beef tehari from station bazar.',
      },
    ],
  },
  {
    id: 'cumilla_rasmalai_stall',
    type: 'shop',
    title: 'Cumilla Matri Bhander Rasmalai',
    subtitle: 'Cumilla Station Special Sweet & Tea',
    bnTitle: 'কুমিল্লা রসমালাই স্টল',
    position: { x: 30000, y: 0.45, z: 24 },
    radius: 5.0,
    actionLabel: 'Buy Rasmalai',
    items: [
      {
        id: 'cumilla_rasmalai',
        name: 'Cumilla Original Rasmalai',
        bnName: 'কুমিল্লার আসল রসমালাই',
        price: 180,
        energyRestore: 85,
        description: 'Famous creamy Cumilla dessert sold at Cumilla Station.',
      },
      {
        id: 'rail_cha_cumilla',
        name: 'Malai Cha',
        bnName: 'মালাই চা',
        price: 25,
        energyRestore: 30,
        description: 'Rich milk tea with creamy malai.',
      },
    ],
  },
  {
    id: 'chattogram_mejban_canteen',
    type: 'shop',
    title: 'Chattogram Terminal Mezban Express',
    subtitle: 'Port City Beef Mezban & Kala Bhuna',
    bnTitle: 'চট্টগ্রাম মেজবান ক্যান্টিন',
    position: { x: 46000, y: 0.45, z: 26 },
    radius: 5.5,
    actionLabel: 'Mezban Food',
    items: [
      {
        id: 'ctg_mezban',
        name: 'Chattogram Mezban Beef Box',
        bnName: 'চট্টগ্রাম মেজবানি গোশত',
        price: 240,
        energyRestore: 100,
        description: 'Authentic spicy Port City Mezban platter at Chattogram Station.',
      },
      {
        id: 'ctg_tea',
        name: 'Pahartali Lemon Tea',
        bnName: 'পাহাড়তলী লেবু চা',
        price: 20,
        energyRestore: 25,
        description: 'Refreshing citrus tea overlooking Chattogram Terminal.',
      },
    ],
  },
  {
    id: 'kamalapur_grp_police',
    type: 'police',
    title: 'GRP Railway Police Post',
    subtitle: 'Kamalapur Station Forecourt Control',
    bnTitle: 'রেলওয়ে পুলিশ বক্স',
    position: { x: 26, y: 0.16, z: 70 },
    radius: 4.4,
    actionLabel: 'Police Post',
  },
];

export const KAMALAPUR_BUS_STANDS: BusStandSpec[] = [
  ...RAIL_STATIONS.filter((s) => s.isIntercityStop).map((s) => ({
    id: `bs_${s.id}`,
    title: `${s.name} Highway Bus Stand`,
    bnTitle: `${s.bnName} বাসস্ট্যান্ড`,
    x: s.x,
    z: 74,
    yaw: Math.PI / 2,
  })),
  {
    id: 'bs_kamalapur_ttpara',
    title: 'Kamalapur TT Para Highway Stand',
    bnTitle: 'টিটি পাড়া বাসস্ট্যান্ড',
    x: 120,
    z: 109,
    yaw: -Math.PI / 2,
  },
];
