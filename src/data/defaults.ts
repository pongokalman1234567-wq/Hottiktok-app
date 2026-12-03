import {
  CategoryItem,
  ChallengeItem,
  HoCoinPackage,
  HoCoinSetting,
  HoEloSetting,
  LiveGiftCatalogItem,
  PublicProfile,
  RankItem,
  SiteRules,
  SystemControlState,
  VideoItem,
} from '../types';

export const ASSET_IMAGES = {
  santaWelcome: '/src/assets/images/hotiktok_santa_welcome_1796243741823.jpg',
  szaloncukor: '/src/assets/images/video_scene_szaloncukor_1796243743500.jpg',
  beigli: '/src/assets/images/video_scene_beigli_1796243742504.jpg',
  szanko: '/src/assets/images/video_scene_szanko_1796243742957.jpg',
  forraltbor: '/src/assets/images/video_scene_forraltbor_1796243744633.jpg',
  profileCover: '/src/assets/images/profile_cover_winter_1796243744075.jpg',
};

export const DEFAULT_RULES: SiteRules = {
  id: 'rules',
  title: 'HóTikTok Közösségi Szabályzat',
  version: '1.0',
  updatedBy: 'Krisztofer (Alapító)',
  content: `1. Közösségi viselkedés
A HóTikTok magyar nyelvű, vidám és családbarát karácsonyi videók közössége. Kérjük, videóidban és hozzászólásaidban viselkedj tiszteletteljesen, támogatóan és ünnepi jókedvvel másokkal szemben.

2. Adatvédelem
Más felhasználók személyes adatait (e-mail-cím, telefonszám, lakcím vagy privát üzenet) tilos engedély nélkül megosztani. A profilbeállításokban bármikor bekapcsolhatod a privát profil módot, hogy csak a követőid lássák a feltöltött videóidat.

3. Videófeltöltés és eredetiség
Csak saját készítésű vagy jogszerűen megosztható videókat tölts fel. A vicces magyar karácsonyi jelenetek, állatos téli pillanatok, ünnepi konyhai bakik és közösségi kihívások különösen támogatottak.

4. Tiltott tartalmak
Szigorúan tilos gyűlöletbeszéd, zaklatás, erőszakos vagy 18+-os tartalom, kártékony linkek, illetve megtévesztő spam közzététele. A szabályszegő tartalmakat eltávolítjuk, a visszaeső fiókokat felfüggesztjük.

5. Moderáció és bejelentések
Ha szabálytalanságot tapasztalsz, használd a videó vagy komment melletti „Jelentés” gombot. Az Adminisztrációs Központ moderátorai minden bejelentést kivizsgálnak, és szükség esetén elrejtik a tartalmat vagy letiltják a szabályszegő fiókot.

6. A szabályzat elfogadása és verziókezelés
A regisztráció előtt minden felhasználónak el kell olvasnia és el kell fogadnia ezt a szabályzatot. Az elfogadás ténye, pontos időpontja és a szabályzat verziószáma biztonságosan rögzítésre kerül az adatbázisban.`,
};

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  {
    id: 'cat-poenok',
    name: 'Karácsonyi poénok',
    slug: 'karacsonyi-poenok',
    description: 'Vicces magyar ünnepi jelenetek és bakik',
    order: 1,
    isActive: true,
  },
  {
    id: 'cat-allatok',
    name: 'Téli állatok',
    slug: 'teli-allatok',
    description: 'Fenyőfaromboló cicák és hóban ugráló kutyusok',
    order: 2,
    isActive: true,
  },
  {
    id: 'cat-konyha',
    name: 'Ünnepi konyha',
    slug: 'unnepi-konyha',
    description: 'Bejgli, halászlé és forralt bor pillanatok',
    order: 3,
    isActive: true,
  },
  {
    id: 'cat-hocsatak',
    name: 'Hócsata & Szánkó',
    slug: 'hocsata-szanko',
    description: 'Havas kalandok, szánkózás és téli sportok',
    order: 4,
    isActive: true,
  },
  {
    id: 'cat-zene',
    name: 'Zene & Tánc',
    slug: 'zene-tanc',
    description: 'Karácsonyi dallamok és ünnepi koreográfiák',
    order: 5,
    isActive: true,
  },
  {
    id: 'cat-kihivasok',
    name: 'Kihívások',
    slug: 'kihivasok',
    description: 'HóTikTok téli közösségi kihívások',
    order: 6,
    isActive: true,
  },
];

export const DEFAULT_RANKS: RankItem[] = [
  { id: 'rank-1', name: 'Hópehely Újonc', minPoints: 0, badgeIcon: 'snowflake', colorHex: '#93c5fd', order: 1 },
  { id: 'rank-2', name: 'Szaloncukor Vadász', minPoints: 100, badgeIcon: 'candy', colorHex: '#60a5fa', order: 2 },
  { id: 'rank-3', name: 'Szánkó Mester', minPoints: 300, badgeIcon: 'sparkles', colorHex: '#38bdf8', order: 3 },
  { id: 'rank-4', name: 'Északi Csillag', minPoints: 700, badgeIcon: 'star', colorHex: '#e2e8f0', order: 4 },
  { id: 'rank-5', name: 'Mikulás Jobbkeze', minPoints: 1500, badgeIcon: 'crown', colorHex: '#fbbf24', order: 5 },
];

export const DEFAULT_CHALLENGES: ChallengeItem[] = [
  {
    id: 'chal-szaloncukor',
    title: 'Eltűnt szaloncukor nyomában',
    description: 'Mutasd meg viccesen, ki dézsmálja meg nálatok a karácsonyfa szaloncukrait már december elején!',
    hashtag: '#SzaloncukorTolvaj',
    rewardPoints: 150,
    isActive: true,
    participantsCount: 42,
  },
  {
    id: 'chal-bejgli',
    title: 'Mákos vagy diós bejgli kihívás',
    description: 'Készíts 15 másodperces szavazós videót az örök magyar karácsonyi kérdésről: mákos vagy diós?',
    hashtag: '#MákosVagyDiós',
    rewardPoints: 120,
    isActive: true,
    participantsCount: 68,
  },
  {
    id: 'chal-szanko',
    title: 'Téli szánkó baki',
    description: 'Oszd meg a legviccesebb havas esést, hógolyócsatát vagy szánkós kanyart!',
    hashtag: '#HóTikTokSzánkó',
    rewardPoints: 200,
    isActive: true,
    participantsCount: 29,
  },
];

export const DEFAULT_CREATORS: PublicProfile[] = [
  {
    uid: 'creator-krisztofer',
    username: 'krisztofer.official',
    displayName: 'Krisztofer',
    avatarUrl: ASSET_IMAGES.santaWelcome,
    coverUrl: ASSET_IMAGES.profileCover,
    bio: 'A HóTikTok alapítója. Boldog karácsonyt és sok nevetést mindenkinek a hóesésben!',
    isPrivate: false,
    points: 1850,
    rankName: 'Mikulás Jobbkeze',
    followersCount: 1240,
    followingCount: 18,
    likesCount: 4820,
    isBanned: false,
  },
  {
    uid: 'creator-cirmi',
    username: 'cirmi.karacsony',
    displayName: 'Bence és Cirmi',
    avatarUrl: ASSET_IMAGES.szaloncukor,
    coverUrl: ASSET_IMAGES.profileCover,
    bio: 'Minden nap egy újabb támadás a kék-ezüst karácsonyfa ellen.',
    isPrivate: false,
    points: 760,
    rankName: 'Északi Csillag',
    followersCount: 890,
    followingCount: 42,
    likesCount: 3190,
    isBanned: false,
  },
  {
    uid: 'creator-nagymama',
    username: 'bejgli.muhely',
    displayName: 'Klári néni konyhája',
    avatarUrl: ASSET_IMAGES.beigli,
    coverUrl: ASSET_IMAGES.profileCover,
    bio: 'Titkos magyar karácsonyi receptek és egy kis konyhai humor.',
    isPrivate: false,
    points: 420,
    rankName: 'Szánkó Mester',
    followersCount: 615,
    followingCount: 25,
    likesCount: 2040,
    isBanned: false,
  },
  {
    uid: 'creator-havasi',
    username: 'matra.szanko',
    displayName: 'Havasi Péter',
    avatarUrl: ASSET_IMAGES.szanko,
    coverUrl: ASSET_IMAGES.profileCover,
    bio: 'Mátrai téli túrák, forralt bor és havas szánkópályák.',
    isPrivate: false,
    points: 340,
    rankName: 'Szánkó Mester',
    followersCount: 430,
    followingCount: 31,
    likesCount: 1410,
    isBanned: false,
  },
];

export const DEFAULT_VIDEOS: VideoItem[] = [
  {
    id: 'vid-szaloncukor-cica',
    authorId: 'creator-cirmi',
    authorUsername: 'cirmi.karacsony',
    authorDisplayName: 'Bence és Cirmi',
    authorAvatar: ASSET_IMAGES.szaloncukor,
    title: 'Amikor még fel sem díszítetted a fát, de a macska már kinézte a kék szaloncukrot',
    description: 'Minden egyes évben megígérjük, hogy idén nem bántja a díszeket. 3 másodperccel később...',
    category: 'Téli állatok',
    tags: ['macska', 'szaloncukor', 'karácsonyfa', 'magyarhumor'],
    videoUrl: 'preset:szaloncukor',
    posterUrl: ASSET_IMAGES.szaloncukor,
    scenePreset: 'szaloncukor',
    captionLines: [
      'Én: Idén végre békén hagyja a karácsonyfát!',
      'Cirmi 0.4 másodperccel később:',
      '„Ez a csillogó kék szaloncukor az enyém!”',
      'Boldog karácsonyt minden macskagazdinak!',
    ],
    durationSec: 16,
    isFeatured: true,
    isPrivateAuthor: false,
    status: 'active',
    likesCount: 1482,
    commentsCount: 84,
    favoritesCount: 319,
    sharesCount: 95,
    viewsCount: 12480,
    challengeId: 'chal-szaloncukor',
  },
  {
    id: 'vid-bejgli-vita',
    authorId: 'creator-nagymama',
    authorUsername: 'bejgli.muhely',
    authorDisplayName: 'Klári néni konyhája',
    authorAvatar: ASSET_IMAGES.beigli,
    title: 'A magyar karácsonyi családi vacsora legfontosabb kérdése: Mákos vagy Diós?',
    description: 'Nálunk két tálca készült, mégis az utolsó szeleten megy a legnagyobb csata!',
    category: 'Ünnepi konyha',
    tags: ['bejgli', 'mákos', 'diós', 'karácsony'],
    videoUrl: 'preset:beigli',
    posterUrl: ASSET_IMAGES.beigli,
    scenePreset: 'beigli',
    captionLines: [
      'Anya: „Ne vágd még fel a bejglit szentestéig!”',
      'Az üres papírlap az ezüsttálcán reggel 7-kor:',
      'Csak egy kóstoló szelet volt... négyszer!',
      'Te melyik csapatban vagy: Mákos vagy Diós?',
    ],
    durationSec: 18,
    isFeatured: true,
    isPrivateAuthor: false,
    status: 'active',
    likesCount: 1120,
    commentsCount: 142,
    favoritesCount: 274,
    sharesCount: 61,
    viewsCount: 9830,
    challengeId: 'chal-bejgli',
  },
  {
    id: 'vid-matrai-szanko',
    authorId: 'creator-havasi',
    authorUsername: 'matra.szanko',
    authorDisplayName: 'Havasi Péter',
    authorAvatar: ASSET_IMAGES.szanko,
    title: '„Nyugi, ez a kanyar sima lesz!” — az utolsó mondat szánkózás előtt',
    description: 'Szakad a hó a Mátrában, és a régi fa szánkó új sebességi rekordot döntött!',
    category: 'Hócsata & Szánkó',
    tags: ['szánkó', 'mátra', 'hóesés', 'tél'],
    videoUrl: 'preset:szanko',
    posterUrl: ASSET_IMAGES.szanko,
    scenePreset: 'szanko',
    captionLines: [
      'Haverom: „Ez a lejtő teljesen biztonságos!”',
      'A fa szánkó 45 km/h-nál a kanyarban:',
      'Szerencsére puha volt a fél méteres hó!',
      'Téli kalandokra fel a HóTikTokon!',
    ],
    durationSec: 15,
    isFeatured: true,
    isPrivateAuthor: false,
    status: 'active',
    likesCount: 945,
    commentsCount: 53,
    favoritesCount: 188,
    sharesCount: 44,
    viewsCount: 7620,
    challengeId: 'chal-szanko',
  },
  {
    id: 'vid-forralt-bor-poen',
    authorId: 'creator-krisztofer',
    authorUsername: 'krisztofer.official',
    authorDisplayName: 'Krisztofer',
    authorAvatar: ASSET_IMAGES.santaWelcome,
    title: 'Adventi vásár tipikus magyar pillanat: „Csak egy forralt borra ugrunk ki”',
    description: 'Aztán 3 órával később még mindig a kék-ezüst fényfüzér alatt nevetünk a hóesésben!',
    category: 'Karácsonyi poénok',
    tags: ['forraltbor', 'vásár', 'hótiktok', 'boldogkarácsonyt'],
    videoUrl: 'preset:forraltbor',
    posterUrl: ASSET_IMAGES.forraltbor,
    scenePreset: 'forraltbor',
    captionLines: [
      '18:00 — „Csak gyorsan iszunk egy teát!”',
      '20:30 — Harmadik fahéjas forralt bor a hóban',
      'Közben szól a csengő és szakad a hó!',
      'Boldog karácsonyt kíván a HóTikTok!',
    ],
    durationSec: 16,
    isFeatured: true,
    isPrivateAuthor: false,
    status: 'active',
    likesCount: 1890,
    commentsCount: 112,
    favoritesCount: 410,
    sharesCount: 138,
    viewsCount: 15920,
  },
];

export function computeRankForPoints(points: number, ranks: RankItem[]): RankItem {
  const sorted = [...ranks].sort((a, b) => a.minPoints - b.minPoints);
  let matched = sorted[0] || DEFAULT_RANKS[0];
  for (const r of sorted) {
    if (points >= r.minPoints) {
      matched = r;
    }
  }
  return matched;
}

export const DEFAULT_HOCOIN_SETTINGS: HoCoinSetting = {
  isEnabled: true,
  disabledMessage: 'A HóCoin rendszer jelenleg karbantartás miatt átmenetileg szünetel. Hamarosan visszatérünk!',
};

export const DEFAULT_HOCOIN_PACKAGES: HoCoinPackage[] = [
  {
    id: 'pkg-hopehely',
    name: 'Hópehely Csomag',
    description: 'Kezdő téli HóCoin csomag az ünnepi támogatásokhoz.',
    coinsAmount: 100,
    bonusCoins: 10,
    priceHuf: 490,
    badgeText: 'Kezdő',
    isActive: true,
    order: 1,
  },
  {
    id: 'pkg-szanko',
    name: 'Ezüst Szánkó Csomag',
    description: 'Népszerű választás extra bónusz HóCoinokkal.',
    coinsAmount: 500,
    bonusCoins: 75,
    priceHuf: 1990,
    badgeText: 'Népszerű',
    isActive: true,
    order: 2,
  },
  {
    id: 'pkg-karacsonyfa',
    name: 'Csillagszóró Csomag',
    description: 'Nagy ünnepi csomag +250 ajándék HóCoinnal.',
    coinsAmount: 1200,
    bonusCoins: 250,
    priceHuf: 4490,
    badgeText: 'Legjobb ár',
    isActive: true,
    order: 3,
  },
  {
    id: 'pkg-mikulas',
    name: 'Mikulás Kincsestár',
    description: 'Exkluzív királyi téli csomag kiemelt bónusszal.',
    coinsAmount: 3000,
    bonusCoins: 800,
    priceHuf: 9990,
    badgeText: 'VIP',
    isActive: true,
    order: 4,
  },
];

export const DEFAULT_SYSTEM_CONTROL: SystemControlState = {
  statusCode: 'operational',
  statusLabel: 'Minden rendszer működik.',
  statusDescription: 'A HóTikTok videófolyam, üzenetküldés és közösségi funkciók zavartalanul üzemelnek.',
  maintenanceEnabled: false,
  maintenanceTitle: 'HóLeállítás — Ünnepi rendszerkarbantartás',
  maintenanceMessage:
    'A HóTikTok jelenleg tervezett karbantartás alatt áll. Hamarosan friss téli élményekkel térünk vissza!',
  countdownEnabled: false,
  countdownTitle: 'Várható újraindulásig hátralévő idő',
  countdownTargetIso: '',
  videoUploadPaused: false,
  messagingPaused: false,
  commentsPaused: false,
  pauseNotice:
    'Ez a funkció jelenleg átmenetileg szünetel karbantartás miatt. Köszönjük a türelmed!',
  incidentActive: false,
  incidentSeverity: 'warning',
  incidentTitle: '',
  incidentMessage: '',
};

export const DEFAULT_HOELO_SETTINGS: HoEloSetting = {
  isLiveEnabled: true,
  requireAdminApprovalToStream: false,
  disabledMessage: 'A HóÉlő közvetítési rendszer jelenleg karbantartás miatt átmenetileg szünetel.',
};

export const HOELO_VIRTUAL_GIFTS: LiveGiftCatalogItem[] = [
  {
    key: 'gift_hopehely',
    name: 'Csillogó Hópehely',
    emoji: '❄️',
    coinCost: 10,
    description: 'Apró jegeskék támogatás az élő adónak.',
  },
  {
    key: 'gift_szaloncukor',
    name: 'Ünnepi Szaloncukor',
    emoji: '🍬',
    coinCost: 25,
    description: 'Édes karácsonyi jókívánság élőben!',
  },
  {
    key: 'gift_mezeskalacs',
    name: 'Mézeskalács Szív',
    emoji: '🍪',
    coinCost: 50,
    description: 'Meleg téli bátorítás az alkotónak.',
  },
  {
    key: 'gift_szanko',
    name: 'Ezüst Szánkó',
    emoji: '🛷',
    coinCost: 150,
    description: 'Kiemelt élő ajándék a hóesésből.',
  },
  {
    key: 'gift_korona',
    name: 'Mikulás Korona',
    emoji: '👑',
    coinCost: 500,
    description: 'A legnagyobb karácsonyi élő szuperajándék!',
  },
];



