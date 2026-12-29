import { ALL_INDONESIA_REGENCIES } from "./regencies";

export type WilayahMap = Record<string, Record<string, string[]>>;
export type DistrictOption = { id: string; name: string };

const EMSIFA_BASE_URL = "https://emsifa.github.io/api-wilayah-indonesia/api";
const districtCache = new Map<string, DistrictOption[]>();
const villageCache = new Map<string, string[]>();

function toTitleCase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b([a-z])/g, (char) => char.toUpperCase());
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;
  try {
    const res = await fetch(url, {
      signal: controller?.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const WILAYAH_INDONESIA: WilayahMap = {
  "Kota Malang": {
    Klojen: [
      "Bareng",
      "Gadingkasri",
      "Kasin",
      "Kauman",
      "Kiduldalem",
      "Klojen",
      "Oro-oro Dowo",
      "Penanggungan",
      "Rampal Celaket",
      "Samaan",
      "Sukoharjo",
    ],
    Lowokwaru: [
      "Dinoyo",
      "Jatimulyo",
      "Ketawanggede",
      "Lowokwaru",
      "Merjosari",
      "Mojolangu",
      "Sumbersari",
      "Tasikmadu",
      "Tlogomas",
      "Tulusrejo",
      "Tunggulwulung",
      "Tunjungsekar",
    ],
    Blimbing: [
      "Arjosari",
      "Balearjosari",
      "Blimbing",
      "Bunulrejo",
      "Jodipan",
      "Kesatrian",
      "Pandanwangi",
      "Polehan",
      "Polowijen",
      "Purwantoro",
      "Purwodadi",
    ],
    Sukun: [
      "Bakalankrajan",
      "Bandulan",
      "Bandungrejosari",
      "Ciptomulyo",
      "Gadang",
      "Karangbesuki",
      "Kebonsari",
      "Mulyorejo",
      "Pisangcandi",
      "Sukun",
      "Tanjungrejo",
    ],
    Kedungkandang: [
      "Arjowinangun",
      "Bumiayu",
      "Buring",
      "Cemorokandang",
      "Kedungkandang",
      "Kotalama",
      "Lesanpuro",
      "Madyopuro",
      "Mergosono",
      "Sawojajar",
      "Tlogowaru",
      "Wonokoyo",
    ],
  },
  "Kabupaten Malang": {
    Dau: [
      "Gadingkulon",
      "Kalisongo",
      "Karangwidoro",
      "Kucur",
      "Landungsari",
      "Mulyoagung",
      "Petungsewu",
      "Selorejo",
      "Sumbersekar",
      "Tegalweru",
    ],
    Karangploso: [
      "Ampeldento",
      "Bocek",
      "Donowarih",
      "Girimoyo",
      "Kepuharjo",
      "Ngenep",
      "Ngijo",
      "Tawangargo",
      "Tegalgondo",
    ],
    Singosari: [
      "Ardimulyo",
      "Banjararum",
      "Baturetno",
      "Candirenggo",
      "Dengkol",
      "Gunungrejo",
      "Klampok",
      "Lang-lang",
      "Losari",
      "Pagentan",
      "Purwoasri",
      "Randuagung",
      "Tamanharjo",
      "Toyomarto",
      "Tunjungtirto",
      "Watugede",
      "Wonorejo",
    ],
    Pakis: [
      "Ampeldento",
      "Asrikaton",
      "Banjarejo",
      "Bunutwetan",
      "Kedungrejo",
      "Mangliawan",
      "Pakisjajar",
      "Pakiskembar",
      "Pucangsongo",
      "Saptorenggo",
      "Sekarpuro",
      "Sukowilangun",
      "Sumberkradenan",
      "Sumberpasir",
      "Tirtomoyo",
    ],
    Kepanjen: [
      "Ardirejo",
      "Cepokomulyo",
      "Curungrejo",
      "Dilem",
      "Jatirejoyoso",
      "Jenggolo",
      "Kedungpedaringan",
      "Kemiri",
      "Kepanjen",
      "Mangunrejo",
      "Mojosari",
      "Ngadilangkung",
      "Panggungrejo",
      "Penarukan",
      "Sengguruh",
      "Sukoraharjo",
      "Talangagung",
      "Tegalsari",
    ],
    Lawang: [
      "Bedali",
      "Kalirejo",
      "Ketindan",
      "Lawang",
      "Mulyoarjo",
      "Sidodadi",
      "Sidoluhur",
      "Srigading",
      "Sumberngepoh",
      "Sumberporong",
      "Turirejo",
      "Wonorejo",
    ],
  },
  "Kota Batu": {
    Batu: [
      "Ngaglik",
      "Oro-oro Ombo",
      "Pesanggrahan",
      "Sidomulyo",
      "Sisir",
      "Songgokerto",
      "Sumberejo",
      "Temas",
    ],
    Bumiaji: [
      "Bulukerto",
      "Bumiaji",
      "Giripurno",
      "Gunungsari",
      "Pandanrejo",
      "Punten",
      "Sumber Brantas",
      "Sumbergondo",
      "Tulungrejo",
    ],
    Junrejo: [
      "Beji",
      "Dadaprejo",
      "Junrejo",
      "Mojorejo",
      "Pendem",
      "Tlekung",
      "Torongrejo",
    ],
  },
  "Kota Surabaya": {
    Gubeng: [
      "Airlangga",
      "Baratajaya",
      "Gubeng",
      "Kertajaya",
      "Mojo",
      "Pucang Sewu",
    ],
    Genteng: [
      "Embong Kaliasin",
      "Genteng",
      "Kapasari",
      "Ketabang",
      "Peneleh",
    ],
    Sukolilo: [
      "Gebang Putih",
      "Keputih",
      "Klampis Ngasem",
      "Medokan Semampir",
      "Menur Pumpungan",
      "Nginden Jangkungan",
      "Semolowaru",
    ],
    Wonokromo: [
      "Darmo",
      "Jagir",
      "Ngagel",
      "Ngagelrejo",
      "Sawunggaling",
      "Wonokromo",
    ],
    Rungkut: [
      "Kali Rungkut",
      "Kedung Baruk",
      "Medokan Ayu",
      "Penjaringan Sari",
      "Rungkut Kidul",
      "Wonorejo",
    ],
  },
  "Kabupaten Sidoarjo": {
    Sidoarjo: [
      "Bulu Sidokare",
      "Celep",
      "Cemengkalang",
      "Lemahputro",
      "Magersari",
      "Pekauman",
      "Pucang",
      "Sekardangan",
      "Sidokumpul",
    ],
    Waru: [
      "Berbek",
      "Bungurasih",
      "Janti",
      "Kepuh Kiriman",
      "Kureksari",
      "Medaeng",
      "Ngingas",
      "Pepelegi",
      "Tambakoso",
      "Tropodo",
      "Wadungasri",
      "Waru",
      "Wedoro",
    ],
    Taman: [
      "Bebekan",
      "Geluran",
      "Kalijaten",
      "Ketegan",
      "Krembangan",
      "Ngelom",
      "Sepanjang",
      "Taman",
      "Wage",
      "Wonocolo",
    ],
  },
  "Kota Yogyakarta": {
    Gondokusuman: [
      "Baciro",
      "Demangan",
      "Klitren",
      "Kotabaru",
      "Terban",
    ],
    Umbulharjo: [
      "Giwangan",
      "Muja Muju",
      "Pandeyan",
      "Semaki",
      "Sorosutan",
      "Tahunan",
      "Warungboto",
    ],
    Jetis: ["Bumijo", "Cokrodiningratan", "Gowongan"],
    Kotagede: ["Prenggan", "Purbayan", "Rejowinangun"],
  },
  "Kabupaten Sleman": {
    Depok: ["Caturtunggal", "Condongcatur", "Maguwoharjo"],
    Mlati: ["Sendangadi", "Sinduadi", "Sumberadi", "Tirtoadi", "Tlogoadi"],
    Ngaglik: [
      "Donoharjo",
      "Minomartani",
      "Sardonoharjo",
      "Sariharjo",
      "Sinduharjo",
      "Sukoharjo",
    ],
  },
  "Kota Semarang": {
    Tembalang: [
      "Bulusan",
      "Jangli",
      "Kedungmundu",
      "Kramas",
      "Mangunharjo",
      "Meteseh",
      "Rowosari",
      "Sambiroto",
      "Sendangguwo",
      "Sendangmulyo",
      "Tandang",
      "Tembalang",
    ],
    Banyumanik: [
      "Banyumanik",
      "Gedawang",
      "Jabungan",
      "Ngesrep",
      "Padangsari",
      "Pedalangan",
      "Pudakpayung",
      "Srondol Kulon",
      "Srondol Wetan",
      "Sumurboto",
      "Tinjomoyo",
    ],
    "Semarang Tengah": [
      "Bangunharjo",
      "Brumbungan",
      "Gabahan",
      "Jagalan",
      "Karangkidul",
      "Kauman",
      "Kembangsari",
      "Kranggan",
      "Miroto",
      "Pandansari",
      "Pekunden",
      "Pendrikan Kidul",
      "Pendrikan Lor",
      "Purwodinatan",
      "Sekayu",
    ],
  },
  "Kota Bandung": {
    Coblong: [
      "Cipaganti",
      "Dago",
      "Lebakgede",
      "Lebaksiliwangi",
      "Sadangserang",
      "Sekeloa",
    ],
    Sukajadi: [
      "Cipedes",
      "Pasteur",
      "Sukabungah",
      "Sukagalih",
      "Sukawarna",
    ],
    "Bandung Wetan": ["Cihapit", "Citarum", "Tamansari"],
  },
  "Jakarta Selatan": {
    "Kebayoran Baru": [
      "Cipete Utara",
      "Gandaria Utara",
      "Gunung",
      "Kramat Pela",
      "Melawai",
      "Petogogan",
      "Pulo",
      "Rawa Barat",
      "Selong",
      "Senayan",
    ],
    Tebet: [
      "Bukit Duri",
      "Kebon Baru",
      "Manggarai",
      "Manggarai Selatan",
      "Menteng Dalam",
      "Tebet Barat",
      "Tebet Timur",
    ],
    Setiabudi: [
      "Guntur",
      "Karet",
      "Karet Kuningan",
      "Karet Semanggi",
      "Kuningan Timur",
      "Menteng Atas",
      "Pasar Manggis",
      "Setiabudi",
    ],
  },
  "Jakarta Pusat": {
    Menteng: ["Cikini", "Gondangdia", "Kebon Sirih", "Menteng", "Pegangsaan"],
    "Tanah Abang": [
      "Bendungan Hilir",
      "Gelora",
      "Kampung Bali",
      "Karet Tengsin",
      "Kebon Kacang",
      "Kebon Melati",
      "Petamburan",
    ],
    Gambir: [
      "Cideng",
      "Duri Pulo",
      "Gambir",
      "Kebon Kelapa",
      "Petojo Selatan",
      "Petojo Utara",
    ],
  },
  "Kota Kediri": {
    Kota: [
      "Balowerti",
      "Banjaran",
      "Dandangan",
      "Jagalan",
      "Kaliombo",
      "Kampungdalem",
      "Kemasan",
      "Manisrenggo",
      "Ngadirejo",
      "Ngronggo",
      "Pakelan",
      "Pocanan",
      "Rejomulyo",
      "Ringinanom",
      "Semampir",
      "Setonogedong",
      "Setonopande",
    ],
    Mojoroto: [
      "Bandar Kidul",
      "Bandar Lor",
      "Banjarmlati",
      "Bujel",
      "Campurejo",
      "Dermo",
      "Gayam",
      "Lirboyo",
      "Mojoroto",
      "Mrican",
      "Ngampel",
      "Pojok",
      "Sukorame",
      "Tamanan",
    ],
    Pesantren: [
      "Banaran",
      "Bangsal",
      "Betet",
      "Bawang",
      "Blabak",
      "Burengan",
      "Jamsaren",
      "Ketami",
      "Ngletih",
      "Pakunden",
      "Pesantren",
      "Singonegaran",
      "Tempurejo",
      "Tinalan",
      "Tosaren",
    ],
  },
  "Kabupaten Jember": {
    Sumbersari: [
      "Antirogo",
      "Karangrejo",
      "Kebonsari",
      "Kranjingan",
      "Sumbersari",
      "Tegalgede",
      "Wirolegi",
    ],
    Patrang: [
      "Banjarsengon",
      "Baratan",
      "Bintoro",
      "Gebang",
      "Jember Lor",
      "Jumerto",
      "Patrang",
      "Slawu",
    ],
    Kaliwates: [
      "Jember Kidul",
      "Kaliwates",
      "Kebon Agung",
      "Kepatihan",
      "Mangli",
      "Sempusari",
      "Tegal Besar",
    ],
  },
  "Kota Denpasar": {
    "Denpasar Selatan": [
      "Panjer",
      "Pedungan",
      "Pemogan",
      "Renon",
      "Sanur",
      "Sanur Kaja",
      "Sanur Kauh",
      "Serangan",
      "Sesetan",
      "Sidakarya",
    ],
    "Denpasar Barat": [
      "Dauh Puri",
      "Dauh Puri Kangin",
      "Dauh Puri Kauh",
      "Dauh Puri Klod",
      "Padangsambian",
      "Padangsambian Kaja",
      "Padangsambian Klod",
      "Pemecutan",
      "Pemecutan Klod",
      "Tegal Harum",
      "Tegal Kertha",
    ],
  },
};

export function getKabupatenList(): string[] {
  return ALL_INDONESIA_REGENCIES.map((item) => item.name);
}

export function getKecamatanList(kabupaten: string): string[] {
  if (!kabupaten) return [];
  const kab = WILAYAH_INDONESIA[kabupaten];
  return kab ? Object.keys(kab) : [];
}

export function getKelurahanList(
  kabupaten: string,
  kecamatan: string,
): string[] {
  if (!kabupaten || !kecamatan) return [];
  const kab = WILAYAH_INDONESIA[kabupaten];
  if (!kab) return [];
  return kab[kecamatan] ?? [];
}

export async function fetchKecamatanOptions(
  kabupatenName: string,
): Promise<DistrictOption[]> {
  const cleanName = kabupatenName.trim();
  if (!cleanName) return [];

  const regency = ALL_INDONESIA_REGENCIES.find(
    (item) => item.name.toLowerCase() === cleanName.toLowerCase(),
  );

  if (regency) {
    const cached = districtCache.get(regency.id);
    if (cached) return cached;

    try {
      const rows = await fetchJsonWithTimeout<{ id: string; name: string }[]>(
        `${EMSIFA_BASE_URL}/districts/${regency.id}.json`,
      );
      if (Array.isArray(rows) && rows.length > 0) {
        const mapped = rows
          .map((row) => ({
            id: String(row.id),
            name: toTitleCase(String(row.name)),
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        districtCache.set(regency.id, mapped);
        return mapped;
      }
    } catch {
      // Gunakan fallback offline jika gagal memuat dari API
    }
  }

  return getKecamatanList(cleanName).map((name) => ({
    id: `offline:${cleanName}:${name}`,
    name,
  }));
}

export async function fetchKelurahanOptions(
  kabupatenName: string,
  kecamatanId: string,
  kecamatanName: string,
): Promise<string[]> {
  const cleanKab = kabupatenName.trim();
  const cleanKec = kecamatanName.trim();
  if (!cleanKab || !cleanKec) return [];

  if (kecamatanId && !kecamatanId.startsWith("offline:")) {
    const cached = villageCache.get(kecamatanId);
    if (cached) return cached;

    try {
      const rows = await fetchJsonWithTimeout<{ id: string; name: string }[]>(
        `${EMSIFA_BASE_URL}/villages/${kecamatanId}.json`,
      );
      if (Array.isArray(rows) && rows.length > 0) {
        const mapped = rows
          .map((row) => toTitleCase(String(row.name)))
          .sort((a, b) => a.localeCompare(b));
        villageCache.set(kecamatanId, mapped);
        return mapped;
      }
    } catch {
      // Gunakan fallback offline jika gagal memuat dari API
    }
  }

  return getKelurahanList(cleanKab, cleanKec);
}
