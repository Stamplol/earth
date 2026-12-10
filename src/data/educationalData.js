export const LAYER_ORDER = ['overview', 'crust', 'upper_mantle', 'lower_mantle', 'outer_core', 'inner_core'];

// Name-Only Bilingual Registry for Moon, Sun & Solar System (Thai + English ONLY)
export const CELESTIAL_LABELS = {
  solar_system: { th: 'ระบบสุริยะ', en: 'Solar System', color: '#fbbf24' },
  sun:          { th: 'ดวงอาทิตย์', en: 'Sun', color: '#fbbf24' },
  moon:         { th: 'ดวงจันทร์', en: 'Moon', color: '#cbd5e1' },
  mercury:      { th: 'ดาวพุธ', en: 'Mercury', color: '#9ca3af' },
  venus:        { th: 'ดาวศุกร์', en: 'Venus', color: '#f5c26b' },
  earth:        { th: 'โลก', en: 'Earth', color: '#3b9eff' },
  mars:         { th: 'ดาวอังคาร', en: 'Mars', color: '#ef6c47' },
  jupiter:      { th: 'ดาวพฤหัสบดี', en: 'Jupiter', color: '#e09f67' },
  saturn:       { th: 'ดาวเสาร์', en: 'Saturn', color: '#e8cd8c' },
  uranus:       { th: 'ดาวยูเรนัส', en: 'Uranus', color: '#67e8f9' },
  neptune:      { th: 'ดาวเนปจูน', en: 'Neptune', color: '#60a5fa' }
};

// Real PREM (Dziewonski & Anderson 1981) + NOAA ETOPO1 + CRUST1.0 + Encyclopædia Britannica + NASA NSSDCA
export const EDUCATIONAL_DATA = {
  overview: {
    id: 'overview',
    kicker: 'EARTH // ETOPO1 · CRUST1.0 · PREM 1981',
    title: 'ภาพรวมโครงสร้างภายในของโลก',
    subtitle: "Overview of Earth's Internal Structure (PREM)",
    color: '#38bdf8',
    depthLabel: 'รัศมีเฉลี่ย 6,371.0 กม. (NASA / PREM)',
    metrics: [
      { label: 'มวล / รัศมี (NASA)', value: '5.9722 × 10²⁴ kg · R = 6,371.0 km' },
      { label: 'ความหนาแน่นเฉลี่ย', value: '5,513 kg/m³ (PREM: 2.60–13.09 g/cm³)' },
      { label: 'คลื่นแผ่นดินไหว PREM', value: 'Vp 5.80–13.72 km/s · ความดันศูนย์กลาง 363.8 GPa' },
      { label: 'การแบ่งชั้นโครงสร้างโลก', value: 'เปลือกโลก · เนื้อโลก (ตอนบน/ล่าง) · แกนโลก (นอก/ใน)' }
    ],
    paragraphs: [
      'ผิวโลก 3 มิติในแบบจำลองนี้สร้างจากข้อมูลภูมิประเทศและความลึกมหาสมุทรจริงของ NOAA ETOPO1 ร่วมกับแนวชายฝั่ง Natural Earth 1:50m และความหนาแผ่นน้ำแข็ง/เปลือกโลกจริงจากฐานข้อมูลคลื่นไหวสะเทือน CRUST1.0 ของมหาวิทยาลัย UCSD/LLNL ทำให้เห็นเทือกเขากลางมหาสมุทรแอตแลนติก ร่องลึกมาเรียนา และยอดรากทวีปหิมาลัยตรงตามโลกจริง',
      'โครงสร้างภายในของโลกแบ่งตามสมบัติทางเคมีและคลื่นไหวสะเทือนเป็น 3 ชั้นหลัก (และ 5 ชั้นย่อย) ได้แก่ เปลือกโลก, เนื้อโลก — ซึ่งจำแนกเป็นเนื้อโลกตอนบน/ชั้นบน กับเนื้อโลกตอนล่าง/ชั้นล่าง ตามแนวเปลี่ยนสถานะแร่วิทยาที่ความลึก 670 กม. — และแกนโลก (ชั้นนอกที่เป็นของเหลว กับชั้นในที่เป็นของแข็ง)',
      'แบบจำลองอ้างอิงข้อมูล PREM (1981) แสดงจุดก้าวกระโดดสำคัญที่ความลึก 24.4 / 220 / 400 / 670 / 2,891 และ 5,149.5 กม. โดยขยายความหนาเปลือกโลกเชิงภาพเล็กน้อยเพื่อให้มองเห็นสัดส่วนความลึกโมโฮระหว่างภาคสมุทรกับภาคทวีปได้ชัดเจน'
    ],
    didYouKnow: 'แบบจำลอง PREM ยืนยันว่าที่ความลึก 2,891 กม. คลื่น S-wave หยุดลงทันที (Vs = 0) เพราะแกนโลกชั้นนอกเป็นโลหะเหลว ขณะที่ความเร็วคลื่น P-wave ดิ่งลงจาก 13.72 เหลือ 8.06 กม./วินาที!'
  },
  crust: {
    id: 'crust',
    kicker: 'LAYER 01 • CRUST1.0, BRITANNICA & MOHO',
    title: 'เปลือกโลก',
    subtitle: "Earth's Crust (Basaltic Oceanic & Granitic Continental)",
    color: '#4b83a6',
    depthLabel: 'ความลึก 0 – 70 กม. (บะซอลต์ 5–10 กม. / แกรนิต 35–70 กม.)',
    metrics: [
      { label: 'ความหนาเปลือกโลก', value: 'มหาสมุทร (บะซอลต์) 5–10 กม. · ทวีป (แกรนิต) 35–70 กม.' },
      { label: 'ความเร็วคลื่น (PREM)', value: 'Vp 5.80–6.80 km/s · Vs 3.20–3.90 km/s' },
      { label: 'ความหนาแน่น (Britannica)', value: '2,700 – 3,000 kg/m³ (แกรนิต ~2,700 / บะซอลต์ ~3,000)' },
      { label: 'รอยต่อโครงสร้าง', value: 'แนวนอน: Conrad & Moho · แนวตั้ง/ด้านข้าง: ขอบทวีป-สมุทร' }
    ],
    paragraphs: [
      'ข้อมูลธรณีฟิสิกส์และสารานุกรมบริแทนิกา (Britannica) ระบุความแตกต่างของเปลือกโลกทั้งสองชนิดชัดเจน: เปลือกโลกภาคสมุทรประกอบด้วยหินบะซอลต์หนา 5–10 กม. ความหนาแน่นสูงราว ~3,000 kg/m³ ส่วนเปลือกโลกภาคทวีปส่วนใหญ่เป็นหินแกรนิตหนา 35–70 กม. ความหนาแน่น ~2,700 kg/m³ (ฐานข้อมูล PREM ใช้ค่าเฉลี่ย 1 มิติที่ 2,600–2,900 kg/m³)',
      'รอยต่อของเปลือกโลกมีทั้ง "รอยต่อแนวนอน" ได้แก่ แนวแบ่งเขตคอนราด (~15 กม., Vp 5.80 → 6.80 km/s ระหว่างหินแกรนิตบนกับหินบะซอลต์ล่าง) และแนวแบ่งเขตโมโฮ (Moho) ที่ฐานเปลือกโลก ซึ่งเมื่อคลื่น P-wave ข้ามแนวโมโฮเข้าสู่เนื้อโลก ความเร็วจะพุ่งจาก ~6.80 เป็น ~8.11 km/s ทันที ส่วน "รอยต่อแนวตั้ง/ด้านข้าง" คือแนวเปลี่ยนผ่านตามขอบทวีปที่เชื่อมระหว่างเปลือกโลกภาคสมุทรกับภาคทวีป'
    ],
    didYouKnow: 'หลุมเจาะที่ลึกที่สุดในประวัติศาสตร์ (Kola Superdeep Borehole, รัสเซีย) เจาะลึกเพียง 12.2 กม. ซึ่งเป็นเพียงราว 1 ใน 6 ของความหนาเปลือกโลกทวีปใต้เทือกเขาสูง (70 กม.) เท่านั้น!'
  },
  upper_mantle: {
    id: 'upper_mantle',
    kicker: 'LAYER 02 • PREM 24.4 – 670 KM (3 DISCONTINUITIES)',
    title: 'เนื้อโลกชั้นบน (ตอนบน)',
    subtitle: 'Upper Mantle & 220 / 400 / 670 km Discontinuities',
    color: '#d9481e',
    depthLabel: 'ความลึก ~35–70 (PREM 24.4) – 670 กม.',
    metrics: [
      { label: 'ช่วงความลึก', value: 'ใต้แนวโมโฮ – 670 กม. (โซนเปลี่ยนสถานะ 400–670 กม.)' },
      { label: 'ความเร็วคลื่น (PREM)', value: 'Vp 8.11 → 7.99 (LVZ) → 10.27 · Vs 4.49 → 4.42 → 5.57 km/s' },
      { label: 'ความหนาแน่น (ρ)', value: '3,300 – 3,990 kg/m³ (ช่วงบน ~3,300–3,380 · 670 กม. 3,990)' },
      { label: 'อุณหภูมิ & ความดัน', value: '~500–1,900 °C · ถึง 23.8 GPa ที่ 670 กม.' }
    ],
    paragraphs: [
      'เนื้อโลกแบ่งออกเป็นตอนบน (ชั้นบน) และตอนล่าง (ชั้นล่าง) ที่แนวความลึก 670 กม. ช่วงตอนบนตั้งแต่ใต้แนวโมโฮลงไปจนถึงความลึก ~400 กม. ประกอบด้วยหินอัลตราเมฟิกชนิด "หินเพริโดไทต์" (Peridotite) อุดมแร่โอลิวีน โดยช่วงลึก ~100–220 กม. เป็นโซนความเร็วต่ำ (Low-Velocity Zone / ฐานธรณีภาค) ที่ความเร็วคลื่นลดลงเล็กน้อย (Vp 8.11 → 7.99, Vs 4.49 → 4.42 km/s) และความหนาแน่นอยู่ราว 3,300–3,380 kg/m³ ทำให้หินอ่อนตัวพาความร้อนขับเคลื่อนแผ่นเปลือกโลก',
      'แบบจำลอง PREM (1981) ระบุจุดก้าวกระโดดทางความเร็วและความหนาแน่นในเนื้อโลกชั้นบนชัดเจน 3 แห่ง ได้แก่ (1) ที่ 220 กม. ฐานโซนความเร็วต่ำ (Lehmann Discontinuity: Vp 7.99 → 8.56 km/s, ρ 3.36 → 3.44 g/cm³), (2) ที่ 400 กม. โอลิวีนเปลี่ยนผลึกเป็นแวดสเลย์อิท (ρ 3.54 → 3.72 g/cm³) และ (3) ที่ 670 กม. ริงวูดิทแตกตัวเป็นบริดจ์มาไนต์ทำให้ความหนาแน่นพุ่งจาก 3.99 → 4.38 g/cm³ (3,990 → 4,380 kg/m³)'
    ],
    didYouKnow: 'แร่ริงวูดิทในโซนเปลี่ยนสถานะ (400–670 กม.) สามารถกักเก็บหมู่ไฮดรอกไซด์ในโครงผลึกได้มากจนคาดว่าภายในเนื้อโลกอาจกักเก็บน้ำเทียบเท่ามหาสมุทรบนผิวโลกหลายเท่าตัว!'
  },
  lower_mantle: {
    id: 'lower_mantle',
    kicker: "LAYER 03 • PREM 670 – 2,891 KM & HOTSPOT PLUMES",
    title: 'เนื้อโลกชั้นล่าง (ตอนล่าง)',
    subtitle: 'Lower Mantle & Mantle Plumes (Hotspots)',
    color: '#f07c19',
    depthLabel: 'ความลึก 670 – 2,891 กม. (หนา 2,221 กม.)',
    metrics: [
      { label: 'ช่วงความลึกตาม PREM', value: '670 – 2,891 กม. (หนา ~2,221 กม.)' },
      { label: 'ความเร็วคลื่น (PREM)', value: 'Vp 10.75 → 13.72 km/s · Vs 5.95 → 7.26 km/s' },
      { label: 'ความหนาแน่น (ρ)', value: '4,380 – 5,570 kg/m³ (PREM: 4.38 → 5.57 g/cm³)' },
      { label: 'ความดัน & อุณหภูมิ', value: '23.8 – 135.8 GPa · ~1,900 – 3,700 °C' }
    ],
    paragraphs: [
      'เนื้อโลกชั้นล่าง (ตอนล่าง) ครอบคลุมปริมาตรกว่า 55% ของโลกทั้งใบ ความดันมหาศาลตั้งแต่ 23.8 ถึง 135.8 กิกะปาสคาล และอุณหภูมิราว ~1,900 °C (ด้านบน 670 กม.) จนถึง ~3,700 °C (ที่ฐาน 2,891 กม.) บีบอัดแร่ซิลิเกตให้จัดเรียงผลึกหนาแน่นเป็นแร่หลัก 3 ชนิด ได้แก่ บริดจ์มาไนต์ (Bridgmanite, Mg-Fe-perovskite), เฟอร์โรเพริเคลส (Ferropericlase) และดาเวมาโอไอต์ (Davemaoite, Ca-perovskite) ก่อนที่ฐานชั้น D\'\' จะเปลี่ยนเป็นแร่โพสต์-เพอรอฟสไกต์ (Post-perovskite)',
      "ฐานของชั้นนี้ที่ความลึก ~2,741–2,891 กม. (ชั้น D'') ติดกับแนวแบ่งเขตกูเทนเบิร์ก (CMB) ถ่ายเทความร้อนมหาศาลจากแกนโลหะเหลว ก่อกำเนิดลำหินร้อนพวยพุ่ง (Mantle Plumes) ขึ้นทะลุเปลือกโลก ซึ่งเป็นกลไกต้นกำเนิดของ \"จุดร้อน\" (Hotspot) ที่สร้างแนวภูเขาไฟกลางแผ่นเปลือกโลก เช่น หมู่เกาะฮาวายและเยลโลว์สโตน"
    ],
    didYouKnow: 'คลื่น P-wave เดินทางในเนื้อโลกชั้นล่างลึกใกล้แกนโลกด้วยความเร็วสูงถึง 13.72 กม./วินาที (เกือบ 50,000 กม./ชม.) ซึ่งเป็นความเร็วคลื่นแผ่นดินไหวสูงสุดในโลก!'
  },
  outer_core: {
    id: 'outer_core',
    kicker: 'LAYER 04 • PREM 2,891 – 5,149.5 KM (LIQUID Fe-Ni)',
    title: 'แกนโลกชั้นนอก',
    subtitle: 'Liquid Outer Core (Geodynamo)',
    color: '#ffb72b',
    depthLabel: 'ความลึก 2,891 – 5,149.5 กม.',
    metrics: [
      { label: 'ความลึกตาม PREM', value: '2,891 – 5,149.5 กม. (หนา ~2,258.5 กม.)' },
      { label: 'ความเร็วคลื่น (PREM)', value: 'Vp 8.06 → 10.36 km/s · Vs = 0 km/s (ของเหลว)' },
      { label: 'ความหนาแน่น (ρ)', value: '9,900 – 12,170 kg/m³' },
      { label: 'ความดัน & อุณหภูมิ', value: '135.8 – 328.9 GPa · ~3,700–5,500 °C (รอยต่อใน ~5,700 °C)' }
    ],
    paragraphs: [
      'ที่แนวแบ่งเขตกูเทนเบิร์ก (2,891 กม.) องค์ประกอบเปลี่ยนจากหินซิลิเกตเป็นโลหะผสมเหล็ก-นิกเกิลเหลวอย่างฉับพลัน ความหนาแน่นกระโดดจาก 5,570 เป็น 9,900 kg/m³ และคลื่น S-wave หายไปโดยสมบูรณ์ (Vs = 0 กม./วินาที) ด้านบนติดเนื้อโลกมีอุณหภูมิราว ~3,700–4,500 °C และร้อนขึ้นจนถึง ~5,400–5,700 °C บริเวณรอยต่อแกนโลกชั้นใน (ทั้งนี้ ตัวเลข ~5,700 °C หรือ ~5,700 K เป็นช่วงอุณหภูมิรอยต่อแกนชั้นนอก–ชั้นใน)',
      'การหมุนรอบตัวเองของโลกผนวกกับกระแสพาความร้อนในเหล็กเหลวนำไฟฟ้า ขับเคลื่อนกลไก "จีโอไดนาโม" (Geodynamo) สร้างสนามแม่เหล็กโลกป้องกันลมสุริยะไม่ให้พัดทำลายชั้นบรรยากาศเหมือนที่เกิดขึ้นบนดาวอังคาร'
    ],
    didYouKnow: 'ความร้อนที่ไหลออกจากแกนโลกชั้นนอกมีกำลังรวมราว 10–15 เทระวัตต์ เพียงพอให้สนามแม่เหล็กโลกทำงานต่อเนื่องมากว่า 3.5 พันล้านปี'
  },
  inner_core: {
    id: 'inner_core',
    kicker: 'LAYER 05 • PREM 5,149.5 – 6,371 KM (SOLID Fe-Ni)',
    title: 'แกนโลกชั้นใน',
    subtitle: 'Solid Inner Core (363.8 GPa)',
    color: '#fff0b3',
    depthLabel: 'ความลึก 5,149.5 – 6,371.0 กม.',
    metrics: [
      { label: 'ความลึก / รัศมี (PREM)', value: '5,149.5 – 6,371.0 กม. (รัศมี 1,221.5 กม.)' },
      { label: 'ความเร็วคลื่น (PREM)', value: 'Vp 11.03 → 11.26 km/s · Vs 3.50 → 3.67 km/s' },
      { label: 'ความหนาแน่น (ρ)', value: '12,760 – 13,090 kg/m³' },
      { label: 'ความดัน & อุณหภูมิ', value: '328.9 – 363.8 GPa · ~5,400 – 6,000 °C (เฉลี่ย ~5,700 °C)' }
    ],
    paragraphs: [
      'ทรงกลมผลึกเหล็ก-นิกเกิลแข็งขนาดรัศมี 1,221.5 กิโลเมตร แม้จะร้อนราว ~5,400–6,000 °C (เฉลี่ย ~5,700 °C ใกล้เคียงผิวของดวงอาทิตย์) แต่ความดันศูนย์กลางถึง 363.8 กิกะปาสคาล (~3.6 ล้านเท่าของความดันบรรยากาศ) บีบอะตอมเหล็กให้แข็งตัวเป็นผลึก คลื่น S-wave จึงกลับมาเคลื่อนที่ผ่านได้อีกครั้งที่ความเร็ว 3.50–3.67 กม./วินาที',
      'แกนโลกชั้นในค่อย ๆ ตกผลึกเติบโตขึ้นราว 0.5–1 มม./ปี โดยคายความร้อนแฝงและธาตุเบา (O, S, Si) ออกมาหล่อเลี้ยงกระแสพาความร้อนในแกนโลกชั้นนอกให้จีโอไดนาโมหมุนเวียนต่อเนื่อง'
    ],
    didYouKnow: 'ความหนาแน่น 13.09 g/cm³ ที่ใจกลางโลกหนักกว่าตะกั่วบนผิวโลกถึง 15% และเหล็กตรงจุดศูนย์กลางมีสภาพความดันสูงถึง 363.8 GPa!'
  }
};

export const DATA_SOURCES_HTML = `
  <div class="sources-title">แหล่งข้อมูลวิทยาศาสตร์อ้างอิง (Scientific Sources)</div>
  <ul class="sources-list">
    <li><strong>NOAA ETOPO1 (1°×1° Global Relief):</strong> ระดับความสูงแผ่นดิน–พื้นมหาสมุทร แนวเทือกเขากลางสมุทร และร่องลึก</li>
    <li><strong>UCSD/LLNL CRUST1.0 (Laske et al., 2013):</strong> ความหนาเปลือกโลก (Moho 4–78 กม.) และแผ่นน้ำแข็งขั้วโลก</li>
    <li><strong>PREM (Dziewonski &amp; Anderson, 1981 via IRIS):</strong> ความเร็วคลื่น P/S ความหนาแน่น และจุดเปลี่ยนสถานะภายในโลก</li>
    <li><strong>Encyclopædia Britannica &amp; USGS:</strong> ความหนาแน่นหินเปลือกโลก (2,700–3,000 kg/m³) แร่วิทยาเนื้อโลก และอุณหภูมิแกนโลก</li>
    <li><strong>Natural Earth 1:50m (NACIS) &amp; NASA NSSDCA:</strong> เส้นแนวชายฝั่งและพารามิเตอร์โครงสร้างดาวเคราะห์ในระบบสุริยะ</li>
  </ul>
`;

// Official NASA NSSDCA Fact Sheet Dataset for Solar System + Procedural 3D Configs
export const SOLAR_SYSTEM_BODIES = {
  solar_system: {
    id: 'solar_system',
    titleTh: 'ระบบสุริยะ',
    titleEn: 'SOLAR SYSTEM',
    kicker: 'NASA NSSDCA EPHEMERIS & HELIOCENTRIC SYSTEM',
    telemetry: '1 Star (G2V) · 8 Planets · Click any world to inspect',
    color: '#fbbf24',
    metrics: [
      { label: 'ดาวฤกษ์ศูนย์กลาง', value: 'ดวงอาทิตย์ (G2V · 99.86% ของมวลระบบ)' },
      { label: 'ดาวเคราะห์หินชั้นใน', value: 'พุธ (0.39 AU) · ศุกร์ (0.72 AU) · โลก (1.00 AU) · อังคาร (1.52 AU)' },
      { label: 'ดาวเคราะห์ยักษ์ก๊าซ/น้ำแข็ง', value: 'พฤหัสบดี (5.20 AU) · เสาร์ (9.57 AU) · ยูเรนัส (19.17 AU) · เนปจูน (30.18 AU)' },
      { label: 'กฎการโคจร', value: 'วงรีเคปเลอร์อ้างอิง e, i และคาบโคจร NASA จริง' }
    ],
    paragraphs: [
      'แบบจำลองระบบสุริยะ 3 มิตินี้อ้างอิงค่าความเยื้องศูนย์กลาง (e) ความเอียงระนาบวงโคจร (i) ความเอียงแกนหมุน (Obliquity) และสัดส่วนคาบโคจรจาก NASA Planetary Fact Sheet (NSSDCA)',
      'ระยะห่างวงโคจรถูกปรับสเกลเชิงยกกำลังเพื่อให้มองเห็นทั้งดาวเคราะห์ชั้นในและดาวเคราะห์ชั้นนอกได้ครบในฉากเดียว ส่วนแกนเอียงจริงเช่น ดาวศุกร์ (177.36° หมุนถอยหลัง) ดาวเสาร์ (26.73°) และดาวยูเรนัส (97.77° ตะแคงข้าง) คงค่าองศาจริงตามข้อมูล NASA'
    ],
    didYouKnow: 'มวลของดวงอาทิตย์เพียงดวงเดียวคิดเป็น 99.86% ของมวลทั้งหมดในระบบสุริยะ ส่วนที่เหลืออีก 0.14% ส่วนใหญ่อยู่ในดาวพฤหัสบดีและดาวเสาร์!'
  },
  sun: {
    id: 'sun',
    titleTh: 'ดวงอาทิตย์',
    titleEn: 'SUN',
    kicker: 'G2V MAIN-SEQUENCE STAR • NASA SUN FACT SHEET',
    telemetry: 'R 695,700 km (109.2 Re) · T_eff 5,772 K · Core 15.7M K',
    color: '#fbbf24',
    hasClouds: false,
    tiltDeg: 7.25,
    rotSpeed: 0.045,
    radiusKm: 695700,
    atmoColor: '#ff7b1c',
    atmoIntensity: 0.95,
    layers: ['overview', 'convection', 'radiative', 'core'],
    layerSpecs: {
      convection: { nameTh: 'เขตพาความร้อน', nameEn: 'Convection Zone', color: '#f97316', rIn: 1.402, rOut: 1.998, innerColor: '#ea580c', outerColor: '#fb923c', emissive: 0.85, flowSpeed: 0.09 },
      radiative:  { nameTh: 'เขตแผ่รังสี', nameEn: 'Radiative Zone', color: '#fde047', rIn: 0.502, rOut: 1.40, innerColor: '#fef08a', outerColor: '#f59e0b', emissive: 1.05, flowSpeed: 0.03 },
      core:       { nameTh: 'แกนนิวเคลียร์ฟิวชัน', nameEn: 'Nuclear Core', color: '#ffffff', rIn: 0.0, rOut: 0.50, innerColor: '#ffffff', outerColor: '#fef9c3', emissive: 1.35, flowSpeed: 0.12 }
    },
    edu: {
      overview: {
        kicker: 'G2V STAR • NASA NSSDCA SUN FACT SHEET',
        title: 'ดวงอาทิตย์ (The Sun)',
        subtitle: 'G2V Main-Sequence Star',
        depthLabel: 'รัศมี 695,700 กม. (109.2 เท่าของโลก)',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '1.9884 × 10³⁰ kg · R = 695,700 km' },
          { label: 'ความหนาแน่น / แรงโน้มถ่วง', value: '1,408 kg/m³ · g = 274.0 m/s² (27.9g)' },
          { label: 'อุณหภูมิพื้นผิว / แกนกลาง', value: '5,772 K (โฟโตสเฟียร์) · 15.71 × 10⁶ K (แกน)' },
          { label: 'องค์ประกอบโฟโตสเฟียร์', value: 'ไฮโดรเจน 90.97% · ฮีเลียม 8.89% (โดยจำนวนอะตอม)' }
        ],
        paragraphs: [
          'ดวงอาทิตย์เป็นดาวฤกษ์แคระเหลืองชนิด G2V ที่กักเก็บมวลถึง 99.86% ของระบบสุริยะ แรงโน้มถ่วงมหาศาลบีบอัดแกนกลางให้ร้อนถึง 15.71 ล้านเคลวิน เกิดปฏิกิริยานิวเคลียร์ฟิวชันหลอมไฮโดรเจนเป็นฮีเลียมปลดปล่อยพลังงาน 3.828 × 10²⁶ วัตต์',
          'คลิกที่ดวงอาทิตย์หรือกด "ผ่าตัดโครงสร้าง" เพื่อสำรวจโครงสร้างพลาสมาภายในทั้ง 3 ชั้น ได้แก่ แกนกลางฟิวชัน (0–0.25 R☉) เขตแผ่รังสี (0.25–0.70 R☉) และเขตพาความร้อน (0.70–1.00 R☉)'
        ],
        didYouKnow: 'โฟตอนแสงที่กำเนิดในแกนดวงอาทิตย์ต้องใช้เวลาเดินสุ่มผ่านเขตแผ่รังสีหนาแน่นนานนับแสนปีกว่าจะโผล่ถึงผิว แต่เมื่อพ้นผิวแล้วใช้เวลาเพียง 8 นาที 20 วินาทีก็เดินทางถึงโลก!'
      },
      convection: {
        kicker: 'SUN LAYER 01 • 0.70 – 1.00 R☉',
        title: 'เขตพาความร้อนและโฟโตสเฟียร์',
        subtitle: 'Convection Zone & Photosphere (~5,772 K)',
        depthLabel: 'ความลึก 0 – 208,700 กม.',
        metrics: [
          { label: 'ช่วงรัศมี', value: '0.70 – 1.00 R☉ (~208,700 กม.)' },
          { label: 'อุณหภูมิ', value: '~2,000,000 K (ฐาน) → 5,772 K (ผิว)' },
          { label: 'ปรากฏการณ์ผิว', value: 'แกรนูลเดือด & จุดมืดดวงอาทิตย์ (Sunspots)' },
          { label: 'คาบหมุนรอบตัวเอง', value: '609.12 ชม. (~25.38 วัน ที่เส้นศูนย์สูตร)' }
        ],
        paragraphs: [
          'เมื่ออุณหภูมิลดลงต่ำพอในชั้นนอก ไอออนเริ่มจับอิเล็กตรอนได้ทำให้เนื้อพลาสมาทึบแสงขึ้น ความร้อนจึงถ่ายเทด้วย "กระแสพาความร้อน" ขนาดมหึมาคล้ายหม้อน้ำเดือด ผุดขึ้นเป็นเซลล์แกรนูลกว้าง ~1,000 กม. บนผิวโฟโตสเฟียร์',
          'สนามแม่เหล็กบิดเกลียวที่พุ่งทะลุผิวโฟโตสเฟียร์ยับยั้งการพาความร้อน เกิดเป็นบริเวณสีคล้ำเย็นกว่าปกติราว 3,800 K เรียกว่าจุดมืดดวงอาทิตย์ (Sunspots)'
        ],
        didYouKnow: 'เม็ดแกรนูลบนดวงอาทิตย์แต่ละเม็ดมีขนาดใหญ่พอ ๆ กับประเทศไทยหรือรัฐเทกซัส และผุดขึ้น-ยุบหายไปภายในเวลาไม่กี่สิบนาที!'
      },
      radiative: {
        kicker: 'SUN LAYER 02 • 0.25 – 0.70 R☉',
        title: 'เขตแผ่รังสี',
        subtitle: 'Radiative Zone',
        depthLabel: 'ช่วงรัศมี 0.25 – 0.70 R☉ (~313,000 กม.)',
        metrics: [
          { label: 'ช่วงรัศมี', value: '0.25 – 0.70 R☉ (หนา ~313,000 กม.)' },
          { label: 'อุณหภูมิ', value: '~7,000,000 → 2,000,000 K' },
          { label: 'ความหนาแน่น', value: '20,000 → 200 kg/m³' },
          { label: 'รอยต่อด้านบน', value: 'Tachocline (ต้นกำเนิดไดนาโมสุริยะ)' }
        ],
        paragraphs: [
          'พลังงานจากแกนฟิวชันเดินทางผ่านพลาสมาที่แตกตัวเป็นไอออนสมบูรณ์ในรูปคลื่นแม่เหล็กไฟฟ้า (รังสีแกมมาและรังสีเอกซ์) โดยชนดูดกลืนและคายซ้ำกับโปรตอนและอิเล็กตรอนนับไม่ถ้วน',
          'บริเวณรอยต่อบนสุดที่ 0.70 R☉ เรียกว่า Tachocline เป็นจุดเฉือนระหว่างเขตแผ่รังสีที่หมุนสม่ำเสมอเหมือนวัตถุแข็งกับเขตพาความร้อนที่หมุนต่างความเร็วตามละติจูด ก่อกำเนิดสนามแม่เหล็กดวงอาทิตย์'
        ],
        didYouKnow: 'ความหนาแน่นด้านล่างของเขตแผ่รังสี (~20 g/cm³) หนาแน่นกว่าทองคำแท่ง แต่ยังคงสถานะเป็นก๊าซพลาสมาเนื่องจากอุณหภูมิสูงระดับล้านเคลวิน!'
      },
      core: {
        kicker: 'SUN LAYER 03 • 0 – 0.25 R☉',
        title: 'แกนนิวเคลียร์ฟิวชัน',
        subtitle: 'Thermonuclear Core (15.71M K)',
        depthLabel: 'รัศมีแกน ~174,000 กม. (0.25 R☉)',
        metrics: [
          { label: 'อุณหภูมิแกนกลาง (NASA)', value: '1.571 × 10⁷ K (15.71 ล้านเคลวิน)' },
          { label: 'ความดันศูนย์กลาง', value: '2.477 × 10¹¹ bar (~24.77 ล้านล้าน Pa)' },
          { label: 'ความหนาแน่น', value: '1.622 × 10⁵ kg/m³ (~162 g/cm³)' },
          { label: 'ปฏิกิริยาหลัก', value: 'Proton–Proton Chain (~600 ล้านตัน H/วินาที)' }
        ],
        paragraphs: [
          'ที่ใจกลางดวงอาทิตย์ (0–25% ของรัศมี) ก๊าซไฮโดรเจนถูกอัดแน่นถึง 162,200 kg/m³ (หนาแน่นกว่าตะกั่ว ~14 เท่า) ภายใต้ความดัน 2.477 × 10¹¹ บาร์ ทำให้นิวเคลียสโปรตอนเอาชนะแรงผลักทางไฟฟ้าแล้วหลอมรวมเป็นฮีเลียม',
          'ทุก ๆ วินาที มวลสารราว 4 ล้านตันถูกแปลงเป็นพลังงานบริสุทธิ์ตามสมการ E = mc² เพื่อค้ำจุนดวงอาทิตย์ไม่ให้ยุบตัวจากแรงโน้มถ่วง'
        ],
        didYouKnow: 'แม้แกนกลางจะมีกำลังผลิตความร้อนต่อหน่วยปริมาตรใกล้เคียงกองปุ๋ยหมักที่อบอุ่น (~276 W/m³) แต่เพราะปริมาตรใหญ่กว่าโลกมาก พลังงานรวมจึงส่องสว่างเลี้ยงทั้งระบบสุริยะ!'
      }
    }
  },
  mercury: {
    id: 'mercury',
    titleTh: 'ดาวพุธ',
    titleEn: 'MERCURY',
    kicker: 'INNER TERRESTRIAL PLANET • NASA FACT SHEET',
    telemetry: 'R 2,439.7 km · 0.387 AU · Core Radius ~85% of Planet',
    color: '#9ca3af',
    hasClouds: false,
    tiltDeg: 0.034,
    rotSpeed: 0.035,
    radiusKm: 2439.7,
    orbitAu: 0.3871, orbitEcc: 0.2056, orbitIncDeg: 7.004, orbitDays: 87.969, orreryRadius: 0.24, orreryDist: 6.4,
    atmoColor: '#94a3b8', atmoIntensity: 0.08,
    layers: ['overview', 'crust', 'mantle', 'core'],
    layerSpecs: {
      crust:  { nameTh: 'เปลือกดาวหินซิลิเกต', nameEn: 'Silicate Crust', color: '#9ca3af', rIn: 1.91, rOut: 1.999, innerColor: '#64748b', outerColor: '#9ca3af', emissive: 0.05, flowSpeed: 0.0 },
      mantle: { nameTh: 'เนื้อดาวซิลิเกตบาง', nameEn: 'Thin Silicate Mantle', color: '#c2592b', rIn: 1.66, rOut: 1.908, innerColor: '#9a3412', outerColor: '#c2410c', emissive: 0.22, flowSpeed: 0.01 },
      core:   { nameTh: 'แกนเหล็กมหึมา (83% R)', nameEn: 'Massive Iron Core', color: '#fde047', rIn: 0.0, rOut: 1.658, innerColor: '#fef9c3', outerColor: '#d97706', emissive: 0.72, flowSpeed: 0.08 }
    },
    edu: {
      overview: {
        kicker: 'MERCURY // 0.387 AU • NASA NSSDCA',
        title: 'ดาวพุธ (Mercury)',
        subtitle: 'Small Rocky World with Giant Iron Core',
        depthLabel: 'รัศมีเฉลี่ย 2,439.7 กม.',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '0.33010 × 10²⁴ kg · R = 2,439.7 km' },
          { label: 'ความหนาแน่น / g', value: '5,429 kg/m³ · g = 3.70 m/s²' },
          { label: 'วงโคจร (e=0.2056)', value: '0.387 AU · คาบ 87.97 วัน · เอียงแกน 0.034°' },
          { label: 'อุณหภูมิเฉลี่ย / สุดขั้ว', value: '167 °C เฉลี่ย (-180 ถึง +430 °C)' }
        ],
        paragraphs: [
          'ดาวพุธเป็นดาวเคราะห์ที่เล็กที่สุดและอยู่ใกล้ดวงอาทิตย์ที่สุด ไม่มีชั้นบรรยากาศหนาปกคลุม ผิวจึงเต็มไปด้วยหลุมอุกกาบาต (เช่น แอ่งคาโลริส) และผาชันที่เกิดจากการหดตัวของดาวขณะเย็นตัวลง',
          'ลักษณะเด่นที่สุดจากยาน MESSENGER คือแกนเหล็กขนาดใหญ่ผิดปกติ กินรัศมีมากถึง ~83–85% ของดาวทั้งดวง ทำให้ความหนาแน่นเฉลี่ยสูงถึง 5,429 kg/m³ เกือบเท่าโลกแม้ตัวเล็กกว่ามาก'
        ],
        didYouKnow: 'บนดาวพุธ หนึ่งวันสุริยะยาวนาน 176 วันโลก — ยาวนานกว่าหนึ่งปีของดาวพุธเอง (88 วันโลก) ถึงสองเท่า!'
      },
      crust: {
        kicker: 'MERCURY LAYER 01 • 0 – ~35 KM',
        title: 'เปลือกดาวพุธ',
        subtitle: 'Cratered Silicate Crust',
        depthLabel: 'ความลึก 0 – ~35 กม.',
        metrics: [
          { label: 'ความหนาเฉลี่ย', value: '~26 – 38 กม. (MESSENGER Gravity)' },
          { label: 'องค์ประกอบผิว', value: 'ซิลิเกตอุดมแมกนีเซียมและกราไฟต์' },
          { label: 'ภูมิประเทศเด่น', value: 'แอ่งคาโลริส 1,550 กม. & ผาหดตัว' }
        ],
        paragraphs: [
          'เปลือกหินซิลิเกตเข้มมีส่วนผสมคาร์บอน (กราไฟต์) เหลือจากเปลือกมหาสมุทรแมกมาดึกดำบรรพ์ มีสีคล้ำกว่าดวงจันทร์ และปรากฏผาหินยาวนับร้อยกิโลเมตรเมื่อแกนเหล็กภายในเย็นและหดตัว'
        ],
        didYouKnow: 'ในก้นหลุมลึกบริเวณขั้วของดาวพุธที่ไม่เคยถูกแสงอาทิตย์ส่องถึง ยาน MESSENGER ค้นพบน้ำแข็งซ่อนอยู่แม้กลางวันดาวพุธจะร้อนถึง 430 °C!'
      },
      mantle: {
        kicker: 'MERCURY LAYER 02 • ~35 – ~420 KM',
        title: 'เนื้อดาวพุธ',
        subtitle: 'Thin Silicate Mantle',
        depthLabel: 'ความลึก ~35 – ~420 กม. (บางเพียง ~17% R)',
        metrics: [
          { label: 'ความหนาโดยประมาณ', value: '~380 – 400 กม.' },
          { label: 'องค์ประกอบ', value: 'แร่ซิลิเกต-แมกนีเซียม (Mg-rich)' },
          { label: 'สัดส่วนปริมาตร', value: 'บางมากเมื่อเทียบกับเนื้อโลก' }
        ],
        paragraphs: [
          'เนื้อดาวซิลิเกตของดาวพุธมีความหนาเพียงราว 400 กิโลเมตรเท่านั้น นักวิทยาศาสตร์สันนิษฐานว่าอาจเกิดการชนยักษ์ (Giant Impact) ในช่วงกำเนิดระบบสุริยะที่พัดพาชั้นหินด้านนอกออกไปเกือบหมด'
        ],
        didYouKnow: 'ถ้าเทียบสัดส่วนแล้ว เปลือกและเนื้อหินของดาวพุธบางราวเปลือกส้มที่หุ้มลูกเหล็กขนาดใหญ่ข้างใน!'
      },
      core: {
        kicker: 'MERCURY LAYER 03 • ~420 – 2,439.7 KM',
        title: 'แกนเหล็กขนาดยักษ์',
        subtitle: 'Massive Metallic Iron Core (~2,020 km R)',
        depthLabel: 'รัศมีแกน ~2,020 กม. (~83% ของรัศมีดาว)',
        metrics: [
          { label: 'รัศมีแกน', value: '~2,020 กม. (83% ของรัศมีดาวพุธ)' },
          { label: 'โครงสร้าง', value: 'แกนในแข็ง (~1,000 กม.) + แกนนอกเหลว Fe-S' },
          { label: 'สนามแม่เหล็ก', value: 'มีสนามแม่เหล็กอ่อน (~1% ของโลก)' }
        ],
        paragraphs: [
          'แกนเหล็กผสมกำมะถันขนาดมโหฬารที่มีทั้งส่วนของเหลวและผลึกแข็งภายใน ช่วยขับเคลื่อนไดนาโมสร้างสนามแม่เหล็กอ่อน ๆ ป้องกันลมสุริยะได้ส่วนหนึ่ง'
        ],
        didYouKnow: 'แกนเหล็กของดาวพุธมีรัศมีใหญ่ถึง ~2,020 กม. — ใหญ่กว่าครึ่งหนึ่งของรัศมีแกนโลก ทั้งที่ดาวพุธทั้งดวงมีขนาดใหญ่กว่าดวงจันทร์ของโลกเพียง 40%!'
      }
    }
  },
  venus: {
    id: 'venus',
    titleTh: 'ดาวศุกร์',
    titleEn: 'VENUS',
    kicker: 'RETROGRADE TERRESTRIAL PLANET • NASA FACT SHEET',
    telemetry: 'R 6,051.8 km · Tilt 177.36° Retrograde · P 92 bar CO₂ · 464 °C',
    color: '#f5c26b',
    hasClouds: true,
    tiltDeg: 177.36,
    rotSpeed: -0.025, // Retrograde spin!
    cloudSpeed: -0.0085,
    radiusKm: 6051.8,
    orbitAu: 0.7233, orbitEcc: 0.0068, orbitIncDeg: 3.395, orbitDays: 224.701, orreryRadius: 0.42, orreryDist: 7.8,
    atmoColor: '#fbcf74', atmoIntensity: 0.75,
    layers: ['overview', 'crust', 'mantle', 'core'],
    layerSpecs: {
      crust:  { nameTh: 'เปลือกภูเขาไฟบะซอลต์', nameEn: 'Basaltic Crust', color: '#a86b3a', rIn: 1.91, rOut: 1.999, innerColor: '#7c2d12', outerColor: '#9a5b32', emissive: 0.08, flowSpeed: 0.0 },
      mantle: { nameTh: 'เนื้อดาวซิลิเกต', nameEn: 'Rocky Silicate Mantle', color: '#dc4a1f', rIn: 1.06, rOut: 1.908, innerColor: '#fb923c', outerColor: '#991b1b', emissive: 0.48, flowSpeed: 0.03 },
      core:   { nameTh: 'แกนโลหะ Fe-Ni', nameEn: 'Iron-Nickel Core', color: '#fbbf24', rIn: 0.0, rOut: 1.058, innerColor: '#fef3c7', outerColor: '#d97706', emissive: 0.85, flowSpeed: 0.07 }
    },
    edu: {
      overview: {
        kicker: 'VENUS // 0.723 AU • NASA NSSDCA',
        title: 'ดาวศุกร์ (Venus)',
        subtitle: 'Retrograde Twin Planet with Runaway Greenhouse',
        depthLabel: 'รัศมีเฉลี่ย 6,051.8 กม. (95% ของโลก)',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '4.8673 × 10²⁴ kg (0.815 M⊕) · R = 6,051.8 km' },
          { label: 'แกนเอียง / การหมุน', value: '177.36° (หมุนถอยหลัง -5,832.6 ชม.)' },
          { label: 'อุณหภูมิ / ความดันผิว', value: '464 °C เฉลี่ย · 92 bar (เทียบใต้น้ำลึก 900 ม.)' },
          { label: 'ชั้นบรรยากาศ', value: '96.5% CO₂ · 3.5% N₂ · เมฆกรดซัลฟิวริก H₂SO₄' }
        ],
        paragraphs: [
          'ดาวศุกร์มีขนาดและมวลใกล้เคียงโลก (95% ของรัศมีโลก) จนได้ฉายา "ดาวฝาแฝดของโลก" แต่กลับมีแกนเอียงถึง 177.36° ทำให้หมุนรอบตัวเองถอยหลัง (Retrograde) ช้ามากจน 1 วันยาวนานกว่า 1 ปี ขณะที่ชั้นเมฆกรดซัลฟิวริก H₂SO₄ ด้านบนพัดหมุนรอบดาวทุก ~4 วัน (Super-rotation)',
          'คุณสามารถกดปุ่ม "ชั้นเมฆ" ด้านล่างเพื่อปิดเมฆกรดซัลฟิวริกชั่วคราว เผยให้เห็นภูมิประเทศภูเขาไฟหินบะซอลต์และที่ราบสูง Ishtar / Maxwell Montes ที่ยาน Magellan ใช้เรดาร์สแกนผ่านเมฆ!'
        ],
        didYouKnow: 'บนดาวศุกร์ ดวงอาทิตย์ขึ้นทางทิศตะวันตกและตกทางทิศตะวันออก ส่วนบรรยากาศ CO₂ 92 บาร์ทำให้ผิวร้อน 464 °C ร้อนพอละลายตะกั่วและร้อนกว่าดาวพุธที่อยู่ใกล้ดวงอาทิตย์กว่า!'
      },
      crust: {
        kicker: 'VENUS LAYER 01 • 0 – ~50 KM',
        title: 'เปลือกภูเขาไฟดาวศุกร์',
        subtitle: 'Basaltic Volcanic Crust (~20–50 km)',
        depthLabel: 'ความลึก 0 – ~50 กม.',
        metrics: [
          { label: 'ความหนาโดยประมาณ', value: '~20 – 50 กม. (หนาแน่นและยืดหยุ่นจากความร้อน)' },
          { label: 'หินหลัก', value: 'หินบะซอลต์ภูเขาไฟคลุม >80% ของผิว' },
          { label: 'การแปรสัณฐาน', value: 'ไม่มีการมุดตัวของแผ่นเปลือกแบบโลก (Stagnant Lid)' }
        ],
        paragraphs: [
          'เปลือกของดาวศุกร์เต็มไปด้วยภูเขาไฟโล่และที่ราบลาวาอายุเยาว์ (เฉลี่ย ~300–600 ล้านปี) การขาดน้ำบนผิวโลกทำให้หินเปลือกไม่เกิดการหล่อลื่นและมุดตัวแบบ Plate Tectonics ของโลก'
        ],
        didYouKnow: 'ยอดเขา Maxwell Montes บนดาวศุกร์สูงถึง ~11 กม. สูงกว่ายอดเขาเอเวอเรสต์เมื่อเทียบจากค่าเฉลี่ยรัศมีดาว!'
      },
      mantle: {
        kicker: 'VENUS LAYER 02 • ~50 – ~2,870 KM',
        title: 'เนื้อดาวซิลิเกต',
        subtitle: 'Silicate Rocky Mantle',
        depthLabel: 'ความลึก ~50 – ~2,870 กม.',
        metrics: [
          { label: 'ความหนาโดยประมาณ', value: '~2,820 กม.' },
          { label: 'องค์ประกอบ', value: 'หินซิลิเกต Mg-Fe (คล้ายเนื้อโลก)' },
          { label: 'กิจกรรมความร้อน', value: 'มวลหินร้อน Coronae พุ่งดันผิวภูเขาไฟ' }
        ],
        paragraphs: [
          'เนื้อดาวมีความร้อนสะสมสูงเพราะไม่สามารถระบายความร้อนผ่านการเคลื่อนตัวของแผ่นธรณีภาคได้อย่างมีประสิทธิภาพเหมือนโลก จึงมักปลดปล่อยความร้อนผ่านปะทุภูเขาไฟเป็นช่วง ๆ'
        ],
        didYouKnow: 'เรดาร์ยาน Magellan พบร่องรอย "Coronae" รูปวงกลมยักษ์หลายร้อยแห่งที่เกิดจากมวลหินร้อนในเนื้อดาวดันเปลือกขึ้นมา!'
      },
      core: {
        kicker: 'VENUS LAYER 03 • ~2,870 – 6,051.8 KM',
        title: 'แกนโลหะดาวศุกร์',
        subtitle: 'Metallic Iron-Nickel Core (~3,180 km R)',
        depthLabel: 'รัศมีแกน ~3,180 กม. (~53% R)',
        metrics: [
          { label: 'รัศมีแกน', value: '~3,150 – 3,200 กม.' },
          { label: 'สถานะ', value: 'โลหะเหลว-แข็ง Fe-Ni (ยังค่อนข้างเหลว)' },
          { label: 'สนามแม่เหล็ก', value: 'แทบไม่มี (เพราะหมุนช้ามาก -243 วัน)' }
        ],
        paragraphs: [
          'แม้ดาวศุกร์จะมีแกนเหล็กขนาดใกล้เคียงโลก แต่การหมุนรอบตัวเองที่ช้ามากเกินไปทำให้ไม่สามารถเกิดกระแสไดนาโมแรงพอสร้างสนามแม่เหล็กโลกมาป้องกันบรรยากาศได้'
        ],
        didYouKnow: 'ข้อมูลเรดาร์ติดตามการหมุนและโมเมนต์ความเฉื่อยของดาวศุกร์ยืนยันว่าดาวศุกร์มีแกนกลางใหญ่เกือบ 3,500 กม. ใกล้เคียงโลก!'
      }
    }
  },
  earth: {
    id: 'earth',
    titleTh: 'โลก',
    titleEn: 'EARTH',
    kicker: 'ETOPO1 · CRUST1.0 · PREM 1981 · NASA',
    telemetry: 'R 6,371.0 km · Tilt 23.44° · ETOPO1 + CRUST1.0 + PREM',
    color: '#3b9eff',
    hasClouds: true,
    tiltDeg: 23.44,
    rotSpeed: 0.085,
    radiusKm: 6371.0,
    orbitAu: 1.000, orbitEcc: 0.0167, orbitIncDeg: 0.000, orbitDays: 365.256, orreryRadius: 0.44, orreryDist: 9.2,
    layers: ['overview', 'crust', 'upper_mantle', 'lower_mantle', 'outer_core', 'inner_core']
  },
  mars: {
    id: 'mars',
    titleTh: 'ดาวอังคาร',
    titleEn: 'MARS',
    kicker: 'TERRESTRIAL PLANET • NASA INSIGHT & FACT SHEET',
    telemetry: 'R 3,389.5 km · Tilt 25.19° · P 0.0064 bar · Core ~1,830 km',
    color: '#ef6c47',
    hasClouds: false,
    tiltDeg: 25.19,
    rotSpeed: 0.082,
    radiusKm: 3389.5,
    orbitAu: 1.5237, orbitEcc: 0.0935, orbitIncDeg: 1.848, orbitDays: 686.980, orreryRadius: 0.30, orreryDist: 11.0,
    atmoColor: '#e8956b', atmoIntensity: 0.34,
    layers: ['overview', 'crust', 'mantle', 'core'],
    layerSpecs: {
      crust:  { nameTh: 'เปลือกหินออกไซด์เหล็ก', nameEn: 'Oxidized Basaltic Crust', color: '#c85a32', rIn: 1.90, rOut: 1.999, innerColor: '#7c2d12', outerColor: '#c2410c', emissive: 0.05, flowSpeed: 0.0 },
      mantle: { nameTh: 'เนื้อดาวซิลิเกต (ไร้โซนเปลี่ยนลึก)', nameEn: 'Silicate Mantle', color: '#b93815', rIn: 1.08, rOut: 1.898, innerColor: '#ea580c', outerColor: '#7f1d1d', emissive: 0.32, flowSpeed: 0.02 },
      core:   { nameTh: 'แกนเหล็กเหลว Fe-Ni-S', nameEn: 'Liquid Iron-Sulfur Core', color: '#fbbf24', rIn: 0.0, rOut: 1.078, innerColor: '#fef08a', outerColor: '#d97706', emissive: 0.80, flowSpeed: 0.09 }
    },
    edu: {
      overview: {
        kicker: 'MARS // 1.524 AU • NASA INSIGHT & NSSDCA',
        title: 'ดาวอังคาร (Mars)',
        subtitle: 'Red Iron-Oxide World (Seismic InSight Data)',
        depthLabel: 'รัศมีเฉลี่ย 3,389.5 กม. (53% ของโลก)',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '0.64169 × 10²⁴ kg · R = 3,389.5 km' },
          { label: 'ความหนาแน่น / g', value: '3,934 kg/m³ · g = 3.73 m/s² (0.38g)' },
          { label: 'แกนเอียง / วันบนดาว', value: '25.19° · 1 Sol = 24.6229 ชม. · ดวงจันทร์ 2 ดวง' },
          { label: 'บรรยากาศ & อุณหภูมิ', value: '0.00636 bar (95.1% CO₂) · เฉลี่ย -65 °C' }
        ],
        paragraphs: [
          'ดาวอังคารมีสีสนิมแดงจากแร่เหล็กออกไซด์คลุมผิวโลก 1 วัน (Sol) ยาวใกล้เคียงโลก (24 ชม. 37 นาที) และแกนเอียง 25.19° ทำให้เกิด 4 ฤดูและขั้วน้ำแข็ง CO₂–H₂O หด-ขยายตามฤดูกาล',
          'ข้อมูลคลื่นแผ่นดินไหว Marsquakes จากยาน NASA InSight (2018–2022) วัดโครงสร้างภายในจริงพบเปลือกหินหนา 39–72 กม. และแกนเหล็ก-กำมะถันเหลวใหญ่ถึง ~1,830 กม. (~54% ของรัศมีดาว)'
        ],
        didYouKnow: 'ภูเขาไฟ Olympus Mons บนดาวอังคารสูง ~21.9 กม. สูงกว่ายอดเขาเอเวอเรสต์เกือบ 2.5 เท่า และหุบเหวลึก Valles Marineris ยาวกว่า 4,000 กม.!'
      },
      crust: {
        kicker: 'MARS LAYER 01 • INSIGHT SEISMIC CRUST',
        title: 'เปลือกดาวอังคาร',
        subtitle: 'Oxidized Basalt Crust (39 – 72 km)',
        depthLabel: 'ความลึก 0 – ~68 กม.',
        metrics: [
          { label: 'ความหนา (InSight)', value: '39 – 72 กม. (บางทางเหนือ, หนาทางใต้)' },
          { label: 'ภูมิประเทศคู่ขนาน', value: 'Volcanic Olympus & Valles Marineris' },
          { label: 'ขั้วน้ำแข็ง', value: 'น้ำแข็ง H₂O + น้ำแข็งแห้ง CO₂ หนา 2–3 กม.' }
        ],
        paragraphs: [
          'ข้อมูลคลื่นแผ่นดินไหวของ InSight ยืนยันว่าเปลือกดาวอังคารหนากว่าโลก ~2 เท่า และแข็งเป็นแผ่นเดียวไม่มีแผ่นธรณีภาคเคลื่อนที่ ทำให้ภูเขาไฟพ่นลาวาซ้ำอยู่ที่จุดเดิมจนก่อตัวสูงตระหง่านอย่าง Olympus Mons'
        ],
        didYouKnow: 'ที่ราบต่ำทางซีกโลกเหนือของดาวอังคารเคยเป็นมหาสมุทรโบราณเมื่อกว่า 3.7 พันล้านปีก่อน!'
      },
      mantle: {
        kicker: 'MARS LAYER 02 • ~68 – 1,560 KM',
        title: 'เนื้อดาวอังคาร',
        subtitle: 'Silicate Mantle (~1,490 km thick)',
        depthLabel: 'ความลึก ~68 – ~1,560 กม.',
        metrics: [
          { label: 'ความหนาโดยประมาณ', value: '~1,490 – 1,520 กม.' },
          { label: 'ความดันภายใน', value: 'ต่ำกว่าโลกจนไร้แร่บริดจ์มาไนต์ความดันสูง' },
          { label: 'ชั้นฉนวนความร้อน', value: 'ลิโทสเฟียร์หนา ~400–600 กม.' }
        ],
        paragraphs: [
          'เนื้อดาวซิลิเกตมีชั้นลิโทสเฟียร์ที่หนามาก (400–600 กม.) เพราะดาวเล็กกว่าและสูญเสียความร้อนเร็วกว่าโลก จึงไม่มีโซนเนื้อโลกชั้นล่างความดันสูงแบบ Bridgmanite เหมือนบนโลก'
        ],
        didYouKnow: 'เพราะไม่มีแร่ฉนวนกั้นแบบโลก ลำหินร้อนยังพอหลงเหลือใต้ที่ราบสูง Elysium Planitia ซึ่งเป็นจุดเกิดแผ่นดินไหวมากที่สุดบนดาวอังคาร!'
      },
      core: {
        kicker: 'MARS LAYER 03 • RADIAL INSIGHT DATA',
        title: 'แกนโลหะเหลวดาวอังคาร',
        subtitle: 'Liquid Fe-Ni-S Core (R ~1,650–1,830 km)',
        depthLabel: 'รัศมีแกน ~1,650 – 1,830 กม.',
        metrics: [
          { label: 'รัศมีแกน (NASA InSight)', value: '~1,650 – 1,830 กม. (~50–54% R)' },
          { label: 'สถานะทางกายภาพ', value: 'ของเหลวตลอดทั้งแกน (อุดม S, O, C, H)' },
          { label: 'สนามแม่เหล็ก', value: 'ไม่มีสนามแม่เหล็กถาวร (ดับไปเมื่อ ~4 พันล้านปีก่อน)' }
        ],
        paragraphs: [
          'การตรวจจับคลื่น S-wave สะท้อนที่แกนดาวจากภารกิจ NASA InSight ยืนยันว่าแกนดาวอังคารยังเป็นของเหลวผสมธาตุเบาสูง (กำมะถัน-ออกซิเจน) ที่ไม่แข็งตัวเป็นแกนใน แต่สูญเสียการพาความร้อนจนสนามแม่เหล็กหลักดับลง'
        ],
        didYouKnow: 'เมื่อสนามแม่เหล็กหลักดับลง ลมสุริยะจึงพัดพาชั้นบรรยากาศหนาดึกดำบรรพ์ของดาวอังคารสู่อวกาศ ทำให้น้ำเหลวบนผิวดาวระเหิดและเยือกแข็งหายไป!'
      }
    }
  },
  jupiter: {
    id: 'jupiter',
    titleTh: 'ดาวพฤหัสบดี',
    titleEn: 'JUPITER',
    kicker: 'GAS GIANT • NASA JUNO & NSSDCA FACT SHEET',
    telemetry: 'R 69,911 km (10.97 Re) · Rot 9.925 h · M 317.8 Me · 95 Moons',
    color: '#e09f67',
    hasClouds: false,
    tiltDeg: 3.13,
    rotSpeed: 0.14,
    radiusKm: 69911,
    orbitAu: 5.2044, orbitEcc: 0.0487, orbitIncDeg: 1.304, orbitDays: 4332.59, orreryRadius: 0.72, orreryDist: 15.2,
    atmoColor: '#eab37e', atmoIntensity: 0.42,
    layers: ['overview', 'envelope', 'metallic_h', 'core'],
    layerSpecs: {
      envelope:   { nameTh: 'ชั้นก๊าซ H₂–He โมเลกุล', nameEn: 'Molecular H₂-He Envelope', color: '#e09f67', rIn: 1.56, rOut: 1.999, innerColor: '#c27c44', outerColor: '#e8c49a', emissive: 0.12, flowSpeed: 0.05 },
      metallic_h: { nameTh: 'ไฮโดรเจนโลหะเหลว', nameEn: 'Liquid Metallic Hydrogen', color: '#38bdf8', rIn: 0.48, rOut: 1.558, innerColor: '#7dd3fc', outerColor: '#0369a1', emissive: 0.75, flowSpeed: 0.10 },
      core:       { nameTh: 'แกนหิน–น้ำแข็งเจือจาง', nameEn: 'Dilute Rock-Ice Core', color: '#f8fafc', rIn: 0.0, rOut: 0.478, innerColor: '#e0f2fe', outerColor: '#94a3b8', emissive: 0.90, flowSpeed: 0.03 }
    },
    edu: {
      overview: {
        kicker: 'JUPITER // 5.204 AU • NASA NSSDCA & JUNO',
        title: 'ดาวพฤหัสบดี (Jupiter)',
        subtitle: 'Gas Giant & Largest Planet (317.8 Earth Masses)',
        depthLabel: 'รัศมีเฉลี่ย 69,911 กม. (10.97 เท่าของโลก)',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '1,898.13 × 10²⁴ kg (317.83 M⊕) · R = 69,911 km' },
          { label: 'การหมุนรอบตัวเอง', value: '9.925 ชม. (เร็วที่สุดในระบบสุริยะ!) · เอียง 3.13°' },
          { label: 'องค์ประกอบบรรยากาศ', value: '89.8% H₂ · 10.2% He (ความหนาแน่น 1,326 kg/m³)' },
          { label: 'พายุ & ดวงจันทร์', value: 'จุดแดงใหญ่ (Great Red Spot) · ดวงจันทร์ 95 ดวง' }
        ],
        paragraphs: [
          'ดาวพฤหัสบดีมีมวลมากกว่าโลกถึง 317.8 เท่า และมากกว่ามวลรวมของดาวเคราะห์อีก 7 ดวงรวมกันกว่า 2.5 เท่า การหมุนรอบตัวเองรวดเร็วเพียง 9 ชั่วโมง 55 นาที ทำให้เส้นศูนย์สูตรป่องออก (แบนตัว ~6.5%) และยืดกลุ่มเมฆแอมโมเนียเป็นแถบเข็มขัด (Belts) กับแถบสว่าง (Zones)',
          'พายุหมุนต้านไซโคลน "จุดแดงใหญ่" (Great Red Spot) ที่ละติจูด ~22°S มีขนาดกว้างใหญ่กว่าโลกทั้งใบ พัดวนต่อเนื่องมายาวนานกว่า 300 ปี'
        ],
        didYouKnow: 'ดาวพฤหัสบดีมีสนามแม่เหล็กทรงพลังที่สุดในบรรดาดาวเคราะห์ เพราะภายในเต็มไปด้วย "มหาสมุทรไฮโดรเจนโลหะเหลว" ที่นำไฟฟ้าได้ดียิ่งกว่าทองแดง!'
      },
      envelope: {
        kicker: 'JUPITER LAYER 01 • 0 – ~15,000 KM',
        title: 'ชั้นก๊าซไฮโดรเจน–ฮีเลียมโมเลกุล',
        subtitle: 'Molecular Hydrogen-Helium Envelope',
        depthLabel: 'ความลึก 0 – ~15,000 กม.',
        metrics: [
          { label: 'ความลึก', value: '0 – ~15,000 กม. (~21% ของรัศมี)' },
          { label: 'ชั้นเมฆบนสุด', value: 'ผลึกแอมโมเนีย NH₃, NH₄SH และเมฆน้ำลึกด้านล่าง' },
          { label: 'อุณหภูมิ (ที่ 1 bar)', value: '-108 ถึง -110 °C (ร้อนขึ้นรวดเร็วเมื่อลงลึก)' }
        ],
        paragraphs: [
          'ก๊าซไฮโดรเจนโมเลกุล H₂ ที่ผิวด้านบนค่อย ๆ ถูกบีบอัดจนเปลี่ยนผ่านอย่างต่อเนื่องกลายเป็นของไหลยิ่งยวดหนาแน่น (Supercritical Fluid) โดยไม่มีพื้นผิวแข็งให้ลงจอด'
        ],
        didYouKnow: 'สายฟ้าบนดาวพฤหัสบดีที่ยาน Juno ตรวจวัดได้ในชั้นเมฆน้ำมีพลังงานสูงกว่าฟ้าผ่าบนโลกหลายสิบเท่า!'
      },
      metallic_h: {
        kicker: 'JUPITER LAYER 02 • ~15,000 – ~53,000 KM',
        title: 'ไฮโดรเจนโลหะเหลว',
        subtitle: 'Liquid Metallic Hydrogen Ocean (~56% R)',
        depthLabel: 'ความลึก ~15,000 – ~53,000 กม.',
        metrics: [
          { label: 'เงื่อนไขการเกิด', value: 'ความดัน >200 GPa อิเล็กตรอนหลุดจากโปรตอน' },
          { label: 'คุณสมบัติ', value: 'ของเหลวโลหะนำไฟฟ้ายิ่งยวด' },
          { label: 'บทบาทสำคัญ', value: 'สร้างสนามแม่เหล็กแรงกว่าโลก 14 เท่า & ออโรราถาวร' }
        ],
        paragraphs: [
          'ภายใต้ความดันกว่า 2 ล้านบาร์ อะตอมไฮโดรเจนถูกอัดแน่นจนอิเล็กตรอนเคลื่อนที่อิสระเหมือนโลหะเหลว กลายเป็นแหล่งกำเนิดสนามแม่เหล็กมหึมาและฝนฮีเลียมที่ตกลงสู่เบื้องล่าง'
        ],
        didYouKnow: 'ชั้นไฮโดรเจนโลหะของดาวพฤหัสบดีหนาถึง ~40,000 กม. — กว้างกว่าเส้นผ่านศูนย์กลางของโลกทั้งใบถึง 3 เท่า!'
      },
      core: {
        kicker: 'JUPITER LAYER 03 • JUNO DILUTE CORE',
        title: 'แกนหิน–น้ำแข็งเจือจาง',
        subtitle: 'Fuzzy/Dilute Rock & Heavy-Element Core',
        depthLabel: 'ความลึก ~53,000 – 69,911 กม.',
        metrics: [
          { label: 'อุณหภูมิแกนกลาง', value: '~20,000 – 30,000 K' },
          { label: 'มวลธาตุหนัก (Juno)', value: '~10 – 25 เท่าของมวลโลก (ผสมกับ H/He)' },
          { label: 'ความดันใจกลาง', value: '~4,000 – 5,000 GPa' }
        ],
        paragraphs: [
          'ภารกิจ NASA Juno ค้นพบว่าแกนกลางดาวพฤหัสบดีไม่ได้เป็นก้อนแข็งขอบคม แต่เป็น "แกนเจือจาง" (Dilute Core) ที่ธาตุหนักหิน-โลหะ-น้ำแข็งละลายผสมผสานขยายตัวออกมากินรัศมีถึง ~30–40%'
        ],
        didYouKnow: 'อุณหภูมิใจกลางดาวพฤหัสบดี (~24,000 K) ร้อนกว่าพื้นผิวดวงอาทิตย์ถึง 4 เท่า!'
      }
    }
  },
  saturn: {
    id: 'saturn',
    titleTh: 'ดาวเสาร์',
    titleEn: 'SATURN',
    kicker: 'RINGED GAS GIANT • NASA CASSINI & FACT SHEET',
    telemetry: 'R 58,232 km (9.14 Re) · ρ 687 kg/m³ · Tilt 26.73° · 274 Moons',
    color: '#e8cd8c',
    hasClouds: false,
    hasRings: true,
    ringInner: 2.46, ringOuter: 4.58,
    tiltDeg: 26.73,
    rotSpeed: 0.13,
    radiusKm: 58232,
    orbitAu: 9.573, orbitEcc: 0.0520, orbitIncDeg: 2.486, orbitDays: 10755.7, orreryRadius: 0.62, orreryDist: 19.6,
    atmoColor: '#eed69d', atmoIntensity: 0.40,
    layers: ['overview', 'envelope', 'metallic_h', 'core'],
    layerSpecs: {
      envelope:   { nameTh: 'ชั้นก๊าซ H₂–He หนาแน่นต่ำ', nameEn: 'Molecular H₂-He Envelope', color: '#e8cd8c', rIn: 1.24, rOut: 1.999, innerColor: '#c9a66b', outerColor: '#edd8a6', emissive: 0.10, flowSpeed: 0.05 },
      metallic_h: { nameTh: 'ไฮโดรเจนโลหะเหลว', nameEn: 'Liquid Metallic Hydrogen', color: '#60a5fa', rIn: 0.46, rOut: 1.238, innerColor: '#93c5fd', outerColor: '#1d4ed8', emissive: 0.72, flowSpeed: 0.09 },
      core:       { nameTh: 'แกนหิน–น้ำแข็งและฝนฮีเลียม', nameEn: 'Rock-Ice Core', color: '#fef3c7', rIn: 0.0, rOut: 0.458, innerColor: '#ffffff', outerColor: '#cbd5e1', emissive: 0.88, flowSpeed: 0.03 }
    },
    edu: {
      overview: {
        kicker: 'SATURN // 9.573 AU • NASA CASSINI & NSSDCA',
        title: 'ดาวเสาร์ (Saturn)',
        subtitle: 'Least Dense Giant Planet & Iconic Ice Rings',
        depthLabel: 'รัศมีเฉลี่ย 58,232 กม. (9.14 เท่าของโลก)',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '568.32 × 10²⁴ kg (95.16 M⊕) · R = 58,232 km' },
          { label: 'ความหนาแน่น (โดดเด่น)', value: '687 kg/m³ (น้อยกว่าน้ำบริสุทธิ์ 1,000 kg/m³!)' },
          { label: 'คาบหมุน / แกนเอียง', value: '10.656 ชม. · เอียงแกน 26.73° · ดวงจันทร์ 274 ดวง' },
          { label: 'วงแหวนน้ำแข็ง', value: 'วง C, B, ช่องแคสซินี, วง A กว้าง ~282,000 กม.' }
        ],
        paragraphs: [
          'ดาวเสาร์เป็นดาวเคราะห์ก๊าซยักษ์ที่มีความหนาแน่นเฉลี่ยต่ำที่สุดในระบบสุริยะ (เพียง 687 kg/m³ ต่ำกว่าน้ำ) มีแถบเมฆแอมโมเนียสีทองนวล กระแสลมเส้นศูนย์สูตรเร็วถึง 1,800 กม./ชม. และพายุหกเหลี่ยมประหลาดที่ขั้วเหนือ',
          'ระบบวงแหวนอันสง่างามประกอบด้วยอนุภาคน้ำแข็งบริสุทธิ์ >99% ขนาดตั้งแต่ฝุ่นถึงก้อนหินขนาดบ้าน แบ่งชัดเจนเป็นวง C ด้านใน วง B ที่สว่างทึบ ช่องว่างแคสซินี และวง A ที่มีช่องว่างเอนเคอ แต่หนาเฉลี่ยเพียง 10–30 เมตรเท่านั้น'
        ],
        didYouKnow: 'วงแหวนของดาวเสาร์แผ่กว้างถึง 282,000 กม. (เกือบ 3/4 ของระยะทางโลก–ดวงจันทร์) แต่บางเพียง ~10 เมตร — เทียบได้กับกระดาษบาง 1 แผ่นกว้างเท่าสนามฟุตบอล!'
      },
      envelope: {
        kicker: 'SATURN LAYER 01 • 0 – ~22,000 KM',
        title: 'ชั้นก๊าซ H₂–He หนาแน่นต่ำ',
        subtitle: 'Thick Molecular Hydrogen Envelope',
        depthLabel: 'ความลึก 0 – ~22,000 กม.',
        metrics: [
          { label: 'สัดส่วนโครงสร้าง', value: 'ครอบคลุมเกือบ ~40% ด้านนอกของรัศมี' },
          { label: 'องค์ประกอบ (NASA)', value: '96.3% H₂ · 3.25% He (T_1bar ≈ -139 °C)' },
          { label: 'ลักษณะเด่น', value: 'คลื่นหกเหลี่ยมขั้วเหนือ (Jet Stream 6 ด้าน)' }
        ],
        paragraphs: [
          'เนื่องจากดาวเสาร์มีแรงโน้มถ่วงและมวลน้อยกว่าดาวพฤหัสบดี ชั้นไฮโดรเจนโมเลกุลจึงกินความหนาลึกมาก ก่อนความดันจะสูงพอเปลี่ยนไฮโดรเจนเป็นโลหะเหลว'
        ],
        didYouKnow: 'ดาวเสาร์แบนตัวจากแรงเหวี่ยงมากที่สุดในระบบสุริยะ โดยมีเส้นผ่านศูนย์กลางเส้นศูนย์สูตรกว้างกว่าขั้วโลกถึงเกือบ 10%!'
      },
      metallic_h: {
        kicker: 'SATURN LAYER 02 • ~22,000 – ~45,000 KM',
        title: 'ไฮโดรเจนโลหะเหลว & ฝนฮีเลียม',
        subtitle: 'Liquid Metallic Hydrogen & Helium Rain',
        depthLabel: 'ความลึก ~22,000 – ~45,000 กม.',
        metrics: [
          { label: 'กลไกความร้อน', value: 'ละอองฮีเลียมไม่ละลายจึงจมเป็น "ฝนฮีเลียม"' },
          { label: 'แหล่งความร้อน', value: 'ดาวเสาร์แผ่ความร้อนมากกว่าที่รับจากอาทิตย์ 2.3 เท่า' },
          { label: 'สนามแม่เหล็ก', value: 'สมมาตรแกนหมุนอย่างน่าทึ่ง (ยาน Cassini)' }
        ],
        paragraphs: [
          'ที่ความดัน ~200 GPa ฮีเลียมแยกตัวออกจากไฮโดรเจนโลหะแล้วตกลงสู่ด้านล่าง ปลดปล่อยพลังงานศักย์โน้มถ่วงเป็นความร้อนหล่อเลี้ยงดาวเสาร์ให้สว่างอบอุ่นในย่านอินฟราเรด'
        ],
        didYouKnow: 'ข้อมูลวงแหวนสั่นไหว (Ring Seismology) จากยาน Cassini ช่วยให้นักวิทยาศาสตร์ฟังเสียงการสั่นของแกนดาวเสาร์เหมือนเครื่องวัดแผ่นดินไหว!'
      },
      core: {
        kicker: 'SATURN LAYER 03 • RING SEISMOLOGY CORE',
        title: 'แกนหิน–น้ำแข็งและธาตุหนัก',
        subtitle: 'Diffuse Heavy-Element Core',
        depthLabel: 'ความลึก ~45,000 – 58,232 กม.',
        metrics: [
          { label: 'มวลแกนหิน-น้ำแข็ง', value: '~15 – 20 เท่าของมวลโลก (แกน + ส่วนเจือจาง)' },
          { label: 'อุณหภูมิใจกลาง', value: '~11,700 K' },
          { label: 'ความหนาแน่นแกน', value: 'สูงกว่า 10,000 kg/m³' }
        ],
        paragraphs: [
          'คลื่นแรงโน้มถ่วงภายในที่ปรากฏเป็นระลอกบนวงแหวนของดาวเสาร์เปิดเผยว่าแกนกลางดาวเสาร์แผ่ขยายเจือจางคล้ายดาวพฤหัสบดี กินรัศมีรวมเกือบ ~25–60% ของโครงสร้างภายในลึก'
        ],
        didYouKnow: 'ยาน Cassini จบภารกิจด้วยการพุ่งดิ่งลงสู่ชั้นบรรยากาศดาวเสาร์ในเดือนกันยายน ค.ศ. 2017 เพื่อปกป้องดวงจันทร์น้ำแข็ง Enceladus ที่อาจเอื้อต่อสิ่งมีชีวิต!'
      }
    }
  },
  uranus: {
    id: 'uranus',
    titleTh: 'ดาวยูเรนัส',
    titleEn: 'URANUS',
    kicker: 'SIDEWAYS ICE GIANT • NASA VOYAGER 2 & FACT SHEET',
    telemetry: 'R 25,362 km · Tilt 97.77° Sideways · -197 °C · 28 Moons',
    color: '#67e8f9',
    hasClouds: false,
    hasRings: true,
    ringInner: 2.60, ringOuter: 3.35,
    tiltDeg: 97.77, // Sideways 97.77 deg axial tilt!
    rotSpeed: -0.10,
    radiusKm: 25362,
    orbitAu: 19.165, orbitEcc: 0.0469, orbitIncDeg: 0.770, orbitDays: 30685.4, orreryRadius: 0.48, orreryDist: 24.5,
    atmoColor: '#67e8f9', atmoIntensity: 0.55,
    layers: ['overview', 'atmosphere', 'ice_mantle', 'core'],
    layerSpecs: {
      atmosphere: { nameTh: 'บรรยากาศ H₂–He–CH₄', nameEn: 'Hydrogen-Helium-Methane Layer', color: '#67e8f9', rIn: 1.58, rOut: 1.999, innerColor: '#22d3ee', outerColor: '#a5f3fc', emissive: 0.08, flowSpeed: 0.04 },
      ice_mantle: { nameTh: 'ชั้น "น้ำแข็งร้อน" ซูเปอร์ไอออนิก', nameEn: 'Water-Ammonia-Methane Ice Mantle', color: '#0284c7', rIn: 0.45, rOut: 1.578, innerColor: '#38bdf8', outerColor: '#0369a1', emissive: 0.55, flowSpeed: 0.06 },
      core:       { nameTh: 'แกนหินซิลิเกต–เหล็ก', nameEn: 'Silicate-Iron Core', color: '#d4a373', rIn: 0.0, rOut: 0.448, innerColor: '#fde68a', outerColor: '#92400e', emissive: 0.45, flowSpeed: 0.01 }
    },
    edu: {
      overview: {
        kicker: 'URANUS // 19.165 AU • NASA NSSDCA',
        title: 'ดาวยูเรนัส (Uranus)',
        subtitle: '97.77° Sideways Tilted Ice Giant',
        depthLabel: 'รัศมีเฉลี่ย 25,362 กม. (3.98 เท่าของโลก)',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '86.811 × 10²⁴ kg (14.54 M⊕) · R = 25,362 km' },
          { label: 'แกนเอียงสุดขั้ว (สำคัญ)', value: '97.77° (กลิ้งตะแคงข้าง! คาบ -17.24 ชม.)' },
          { label: 'องค์ประกอบบรรยากาศ', value: '82.5% H₂ · 15.2% He · 2.3% CH₄ (ก๊าซมีเทนดูดแสงแดง)' },
          { label: 'อุณหภูมิ / วงแหวน', value: '-197 °C เฉลี่ย (ต่ำสุด -224 °C) · 13 วงแหวนแนวตั้ง · 28 ดวงจันทร์' }
        ],
        paragraphs: [
          'ดาวยูเรนัสเป็น "ดาวเคราะห์น้ำแข็งยักษ์" (Ice Giant) ที่มีแกนหมุนเอียงมากถึง 97.77° จนเหมือนกำลังกลิ้งตะแคงข้างไปตามวงโคจรพร้อมระบบวงแหวน 13 วงที่วางตัวในแนวตั้งขวางระนาบสุริยวิถี คาดว่าเกิดจากการชนประสานงากับวัตถุขนาดเท่าโลกในยุคแรกเริ่ม',
          'สัดส่วนมีเทน (CH₄ 2.3%) ในบรรยากาศดูดกลืนแสงสีแดงแล้วสะท้อนสีฟ้าอมเขียว (Cyan) เยือกเย็น และแต่ละขั้วโลกต้องเผชิญกลางวันยาวนาน 42 ปีเต็มสลับกับกลางคืนมืดมิดอีก 42 ปีใน 1 รอบปี 84 ปีโลก'
        ],
        didYouKnow: 'ดาวยูเรนัสมีบรรยากาศหนาวเย็นที่สุดในระบบสุริยะ (ต่ำถึง -224 °C) เย็นกว่าดาวเนปจูนที่อยู่ไกลกว่าเสียอีก เพราะปล่อยความร้อนภายในออกมาน้อยมาก!'
      },
      atmosphere: {
        kicker: 'URANUS LAYER 01 • 0 – ~5,000 KM',
        title: 'ชั้นบรรยากาศ H₂–He–CH₄',
        subtitle: 'Methane-Rich Outer Gas Envelope (~20% R)',
        depthLabel: 'ความลึก 0 – ~5,000 กม.',
        metrics: [
          { label: 'ความหนา', value: '~5,000 กม. (~20% ของรัศมี)' },
          { label: 'ก๊าซสีฟ้า', value: 'มีเทน (CH₄) 2.3% ก่อเมฆผลึกมีเทนสีฟ้าใส' },
          { label: 'ความเร็วลม', value: 'พัดเร็วสูงสุด ~900 กม./ชม.' }
        ],
        paragraphs: [
          'ก๊าซไฮโดรเจนและฮีเลียมผสมมีเทนด้านบนครอบคลุมชั้นเมฆมีเทนและไฮโดรเจนซัลไฟด์ด้านล่าง โดยความดันและความหนาแน่นค่อย ๆ เพิ่มขึ้นจนเชื่อมเข้าสู่ชั้นของไหลน้ำ-แอมโมเนียร้อน'
        ],
        didYouKnow: 'ในชั้นบรรยากาศลึกของดาวยูเรนัสและเนปจูน แรงดันอาจแยกคาร์บอนจากมีเทนให้ตกผลึกกลายเป็น "ฝนเพชร" ตกลงสู่ใจกลาง!'
      },
      ice_mantle: {
        kicker: 'URANUS LAYER 02 • ~5,000 – ~19,500 KM',
        title: 'ชั้น "น้ำแข็งร้อน" ซูเปอร์ไอออนิก',
        subtitle: 'Superionic H₂O-NH₃-CH₄ Mantle (~80% Mass)',
        depthLabel: 'ความลึก ~5,000 – ~19,500 กม.',
        metrics: [
          { label: 'สัดส่วนมวล', value: 'มากถึง ~80% ของมวลดาว (หัวใจของ Ice Giant)' },
          { label: 'องค์ประกอบ', value: 'ของไหลร้อนหนาแน่นของ น้ำ (H₂O), แอมโมเนีย, มีเทน' },
          { label: 'อุณหภูมิ & สนามแม่เหล็ก', value: '~2,000–5,000 K · กำเนิดสนามแม่เหล็กเอียงเบี้ยว 59°!' }
        ],
        paragraphs: [
          'ในทางดาราศาสตร์ "น้ำแข็ง" หมายถึงโมเลกุลสารระเหย (H₂O, NH₃, CH₄) ที่แม้อยู่ใต้ความดันสูงและร้อนนับพันองศาก็ถูกบีบอัดเป็นของไหลนำไฟฟ้า (Superionic Ice) จึงเป็นเหตุผลว่าทำไมสนามแม่เหล็กดาวยูเรนัสจึงไม่ได้เกิดจากศูนย์กลางและเอียงฉีกแกนหมุนถึง 59°'
        ],
        didYouKnow: 'แกนสนามแม่เหล็กของดาวยูเรนัสเยื้องออกจากจุดศูนย์กลางดาวถึง 1/3 ของรัศมี และเอียงจากแกนหมุน 59 องศา!'
      },
      core: {
        kicker: 'URANUS LAYER 03 • ~19,500 – 25,362 KM',
        title: 'แกนหินซิลิเกต–เหล็ก',
        subtitle: 'Rocky Silicate-Iron Core',
        depthLabel: 'รัศมีแกน ~5,500 กม.',
        metrics: [
          { label: 'รัศมี / มวล', value: '~5,000–5,500 กม. (~0.5–1.5 เท่าของมวลโลก)' },
          { label: 'อุณหภูมิใจกลาง', value: '~5,000 K' },
          { label: 'องค์ประกอบ', value: 'หินซิลิเกต เหล็ก และนิกเกิล' }
        ],
        paragraphs: [
          'แกนหิน-โลหะขนาดกะทัดรัดอยู่ที่ใจกลางสุดภายใต้แรงกดอัด ~800 GPa ของชั้นมหาสมุทรน้ำ-แอมโมเนีย-มีเทนอันหนาทึบด้านบน'
        ],
        didYouKnow: 'ยานอวกาศที่เคยไปเยือนดาวยูเรนัสใกล้ชิดมีเพียงลำเดียวในประวัติศาสตร์คือ Voyager 2 ในปี ค.ศ. 1986!'
      }
    }
  },
  neptune: {
    id: 'neptune',
    titleTh: 'ดาวเนปจูน',
    titleEn: 'NEPTUNE',
    kicker: 'OUTERMOST ICE GIANT • NASA FACT SHEET',
    telemetry: 'R 24,622 km · 30.18 AU · Supersonic Winds >2,100 km/h',
    color: '#60a5fa',
    hasClouds: false,
    tiltDeg: 28.32,
    rotSpeed: 0.105,
    radiusKm: 24622,
    orbitAu: 30.178, orbitEcc: 0.0097, orbitIncDeg: 1.770, orbitDays: 60189.0, orreryRadius: 0.46, orreryDist: 28.8,
    atmoColor: '#3b82f6', atmoIntensity: 0.62,
    layers: ['overview', 'atmosphere', 'ice_mantle', 'core'],
    layerSpecs: {
      atmosphere: { nameTh: 'บรรยากาศมีเทนน้ำเงินเข้ม', nameEn: 'Cobalt H₂-He-CH₄ Atmosphere', color: '#60a5fa', rIn: 1.56, rOut: 1.999, innerColor: '#1d4ed8', outerColor: '#60a5fa', emissive: 0.10, flowSpeed: 0.05 },
      ice_mantle: { nameTh: 'ชั้นน้ำแข็งร้อนแรงดันสูง', nameEn: 'Water-Ammonia-Methane Mantle', color: '#0284c7', rIn: 0.48, rOut: 1.558, innerColor: '#0ea5e9', outerColor: '#1e3a8a', emissive: 0.58, flowSpeed: 0.07 },
      core:       { nameTh: 'แกนหินซิลิเกต–เหล็ก', nameEn: 'Silicate-Iron Core', color: '#cbd5e1', rIn: 0.0, rOut: 0.478, innerColor: '#fef08a', outerColor: '#64748b', emissive: 0.50, flowSpeed: 0.02 }
    },
    edu: {
      overview: {
        kicker: 'NEPTUNE // 30.178 AU • NASA NSSDCA',
        title: 'ดาวเนปจูน (Neptune)',
        subtitle: 'Supersonic Winds & Outermost Ice Giant',
        depthLabel: 'รัศมีเฉลี่ย 24,622 กม. (3.86 เท่าของโลก)',
        metrics: [
          { label: 'มวล / รัศมี (NASA)', value: '102.409 × 10²⁴ kg (17.15 M⊕) · R = 24,622 km' },
          { label: 'ระยะห่าง / คาบโคจร', value: '30.178 AU · 1 ปี = 164.8 ปีโลก (60,189 วัน)' },
          { label: 'ความเร็วลมสูงสุด', value: 'เร็วเหนือเสียง >2,100 กม./ชม. (แรงสุดในระบบ!)' },
          { label: 'บรรยากาศ & ดวงจันทร์', value: '80% H₂ · 19% He · 1.5% CH₄ · 16 ดวง (ไทรทัน)' }
        ],
        paragraphs: [
          'ดาวเนปจูนเป็นดาวเคราะห์ที่อยู่ห่างดวงอาทิตย์ที่สุดและหนาแน่นที่สุดในกลุ่มดาวเคราะห์ยักษ์ (1,638 kg/m³) สีฟ้าสดใสเกิดจากมีเทนและหมอกโฟโตเคมี ร่วมกับเมฆเซอร์รัสผลึกมีเทนสีขาวที่ลอยพัดด้วยลมแรงที่สุดในระบบสุริยะกว่า 2,100 กม./ชม.',
          'ต่างจากดาวยูเรนัส ดาวเนปจูนแผ่พลังงานความร้อนจากภายในสูงกว่าที่รับจากดวงอาทิตย์ถึง 2.6 เท่า คอยป้อนพลังงานขับเคลื่อนพายุขนาดใหญ่เช่น Great Dark Spot และกระแสลมพายุต่อเนื่อง'
        ],
        didYouKnow: 'ดาวเนปจูนเป็นดาวเคราะห์ดวงแรกที่ค้นพบจากการคำนวณทางคณิตศาสตร์ (ทำนายจากแรงโน้มถ่วงที่รบกวนวงโคจรดาวยูเรนัส) ก่อนที่จะส่องกล้องโทรทรรศน์พบจริงในปี ค.ศ. 1846!'
      },
      atmosphere: {
        kicker: 'NEPTUNE LAYER 01 • 0 – ~5,200 KM',
        title: 'บรรยากาศมีเทนน้ำเงินเข้ม',
        subtitle: 'Dynamic Methane Clouds & Cirrus (-201 °C)',
        depthLabel: 'ความลึก 0 – ~5,200 กม.',
        metrics: [
          { label: 'อุณหภูมิ (ที่ 1 bar)', value: '-201 °C (เมฆมีเทนสูง ~ -218 °C)' },
          { label: 'กระแสลม', value: 'พัดทิศตะวันตกที่เส้นศูนย์สูตรเร็ว >2,000 กม./ชม.' },
          { label: 'เมฆสีขาว', value: 'ผลึกน้ำแข็งมีเทนลอยสูงเหนือชั้นเมฆ H₂S' }
        ],
        paragraphs: [
          'พลังงานความร้อนจากภายในขับเคลื่อนการพาความร้อนให้ก๊าซมีเทนลอยตัวขึ้นกลั่นตัวเป็นแถบเมฆเซอร์รัสสีขาวสว่าง และก่อพายุวงรีมืดที่เกิดและสลายได้ภายในไม่กี่ปี'
        ],
        didYouKnow: 'พายุบนดาวเนปจูนสามารถก่อตัวและหายไปได้ภายในไม่กี่ปี ต่างจากจุดแดงใหญ่บนดาวพฤหัสบดีที่อยู่นานหลายศตวรรษ!'
      },
      ice_mantle: {
        kicker: 'NEPTUNE LAYER 02 • ~5,200 – ~18,800 KM',
        title: 'ชั้นน้ำแข็งร้อนแรงดันสูง',
        subtitle: 'Superionic Water-Ammonia-Methane Ocean',
        depthLabel: 'ความลึก ~5,200 – ~18,800 กม.',
        metrics: [
          { label: 'ความดันและอุณหภูมิ', value: '10–700 GPa · 2,000–5,000 K' },
          { label: 'เคมีสลายตัว', value: 'มีเทนแตกตัวสร้างไฮโดรคาร์บอนสายยาวและคาร์บอน' },
          { label: 'บทบาทแม่เหล็ก', value: 'สร้างสนามแม่เหล็กเอียงจากแกนหมุน ~47°' }
        ],
        paragraphs: [
          'ของไหลยิ่งยวดของน้ำ แอมโมเนีย และมีเทนทำหน้าที่เป็นชั้นนำไฟฟ้าที่พาความร้อนจากแกนขึ้นมาเลี้ยงกระแสลมเหนือเสียงบนพื้นผิว'
        ],
        didYouKnow: 'ความดันระดับ 100+ GPa ในชั้นนี้แยกอะตอมคาร์บอนออกจากมีเทน บีบอัดให้จมลงคล้ายฝนเพชรเช่นเดียวกับดาวยูเรนัส!'
      },
      core: {
        kicker: 'NEPTUNE LAYER 03 • ~18,800 – 24,622 KM',
        title: 'แกนหินซิลิเกต–เหล็ก',
        subtitle: 'Silicate-Nickel-Iron Core (~1.2 Me)',
        depthLabel: 'รัศมีแกน ~5,800 กม.',
        metrics: [
          { label: 'มวลแกนโดยประมาณ', value: '~1.2 เท่าของมวลโลก' },
          { label: 'อุณหภูมิใจกลาง', value: '~5,400 – 7,000 K' },
          { label: 'ความดันใจกลาง', value: '~700 – 800 GPa (~7–8 ล้านบาร์)' }
        ],
        paragraphs: [
          'แกนหิน-โลหะหนักกว่าแกนดาวยูเรนัสเล็กน้อย มีมวลราว 1.2 เท่าของโลก รักษาความร้อนตกค้างจากการก่อตัวมาหล่อเลี้ยงพลวัตอันรุนแรงของชั้นบรรยากาศด้านบน'
        ],
        didYouKnow: 'ดวงจันทร์ใหญ่ที่สุดของดาวเนปจูนคือ "ไทรทัน" (Triton) โคจรถอยหลังสวนทางกับดวงจันทร์อื่น และพ่นน้ำพุไนโตรเจนเหลวเย็นจัดถึง -235 °C!'
      }
    }
  }
};

export const BODY_SWITCH_ORDER = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

export const LAYER_META_SHORT = {
  crust:        { nameTh: 'เปลือกโลก / เปลือกดาว', nameEn: 'Crust', color: '#4b83a6' },
  upper_mantle: { nameTh: 'เนื้อโลกชั้นบน', nameEn: 'Upper Mantle', color: '#d9481e' },
  lower_mantle: { nameTh: 'เนื้อโลกชั้นล่าง', nameEn: 'Lower Mantle', color: '#f07c19' },
  outer_core:   { nameTh: 'แกนโลกชั้นนอก', nameEn: 'Outer Core', color: '#ffb72b' },
  inner_core:   { nameTh: 'แกนโลกชั้นใน', nameEn: 'Inner Core', color: '#fff0b3' }
};
