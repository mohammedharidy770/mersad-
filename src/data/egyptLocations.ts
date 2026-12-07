export interface EgyptCity {
  id: string;
  nameAr: string;
  nameEn: string;
  districts: string[];
}

export interface EgyptGovernorate {
  id: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lng: number;
  cities: EgyptCity[];
}

export const EGYPT_GOVERNORATES: EgyptGovernorate[] = [
  {
    id: 'cairo',
    nameAr: 'القاهرة',
    nameEn: 'Cairo',
    lat: 30.0444,
    lng: 31.2357,
    cities: [
      { id: 'nasr_city', nameAr: 'مدينة نصر', nameEn: 'Nasr City', districts: ['الحي السابع', 'الحي العاشر', 'مكرم عبيد', 'عباس العقاد', 'زهراء مدينة نصر'] },
      { id: 'new_cairo', nameAr: 'القاهرة الجديدة', nameEn: 'New Cairo', districts: ['التجمع الخامس', 'التجمع الأول', 'الرحاب', 'مدينتي', 'اللوتس'] },
      { id: 'maadi', nameAr: 'المعادي', nameEn: 'Maadi', districts: ['دجلة', 'المعادي الجديدة', 'زهراء المعادي', 'ثكنات المعادي'] },
      { id: 'heliopolis', nameAr: 'مصر الجديدة', nameEn: 'Heliopolis', districts: ['الكوربة', 'روكسي', 'مساكن شيراتون', 'النزهة'] },
      { id: 'downtown', nameAr: 'وسط البلد والزمالك', nameEn: 'Downtown & Zamalek', districts: ['الزمالك', 'جاردن سيتي', 'وسط البلد', 'عابدين'] },
      { id: 'shoubra', nameAr: 'شبرا', nameEn: 'Shoubra', districts: ['روض الفرج', 'شبرا مصر', 'الساحل'] },
      { id: 'helwan', nameAr: 'حلوان', nameEn: 'Helwan', districts: ['حلوان', 'حدائق حلوان', 'التبين'] }
    ]
  },
  {
    id: 'giza',
    nameAr: 'الجيزة',
    nameEn: 'Giza',
    lat: 30.0131,
    lng: 31.2089,
    cities: [
      { id: 'dokki', nameAr: 'الدقي والعجوزة', nameEn: 'Dokki & Agouza', districts: ['الدقي', 'العجوزة', 'المهندسين'] },
      { id: 'october', nameAr: 'السادس من أكتوبر', nameEn: '6th of October', districts: ['الحي المتميز', 'الحصري', 'الشيخ زايد', 'حدائق أكتوبر'] },
      { id: 'sheikh_zayed', nameAr: 'الشيخ زايد', nameEn: 'Sheikh Zayed', districts: ['بيفرلي هيلز', 'الحي الأول', 'الحي الرابع'] },
      { id: 'haram', nameAr: 'الهرم وفيصل', nameEn: 'Haram & Faisal', districts: ['الهرم', 'فيصل', 'حدائق الأهرام'] }
    ]
  },
  {
    id: 'alexandria',
    nameAr: 'الإسكندرية',
    nameEn: 'Alexandria',
    lat: 31.2001,
    lng: 29.9187,
    cities: [
      { id: 'smouha', nameAr: 'سموحة وسيدي جابر', nameEn: 'Smouha & Sidi Gaber', districts: ['سموحة', 'سيدي جابر', 'كليوباترا', 'سبورتنج'] },
      { id: 'montaza', nameAr: 'المنتزه', nameEn: 'Montaza', districts: ['سيدي بشر', 'ميامي', 'المندرة', 'العصافرة'] },
      { id: 'gleem', nameAr: 'جليم ولوران', nameEn: 'Gleem & Louran', districts: ['جليم', 'لوران', 'سان ستيفانو', 'زيزينيا'] },
      { id: 'borg_el_arab', nameAr: 'برج العرب', nameEn: 'Borg El Arab', districts: ['برج العرب الجديدة', 'المنطقة الصناعية'] }
    ]
  },
  {
    id: 'qalyubia',
    nameAr: 'القليوبية',
    nameEn: 'Qalyubia',
    lat: 30.1792,
    lng: 31.2056,
    cities: [
      { id: 'banha', nameAr: 'بنها', nameEn: 'Banha', districts: ['الفلل', 'الأهرام', 'منشية النور'] },
      { id: 'shoubra_kheima', nameAr: 'شبرا الخيمة', nameEn: 'Shoubra El Kheima', districts: ['حي شرق', 'حي غرب', 'بيجام'] },
      { id: 'obour', nameAr: 'العبور', nameEn: 'Obour City', districts: ['الحي الأول', 'الحي التاسع', 'المنطقة الصناعية'] }
    ]
  },
  {
    id: 'sharqia',
    nameAr: 'الشرقية',
    nameEn: 'Sharqia',
    lat: 30.5765,
    lng: 31.5041,
    cities: [
      { id: 'zagazig', nameAr: 'الزقازيق', nameEn: 'Zagazig', districts: ['القومية', 'فلل الجامعة', 'المنتزه', 'الغشام'] },
      { id: 'tenth_ramadan', nameAr: 'العاشر من رمضان', nameEn: '10th of Ramadan', districts: ['الأردنية', 'المجاورات', 'المنطقة الصناعية'] },
      { id: 'bilbeis', nameAr: 'بلبيس', nameEn: 'Bilbeis', districts: ['وسط المدينة', 'السعدون'] }
    ]
  },
  {
    id: 'dakahlia',
    nameAr: 'الدقهلية',
    nameEn: 'Dakahlia',
    lat: 31.0409,
    lng: 31.3785,
    cities: [
      { id: 'mansoura', nameAr: 'المنصورة', nameEn: 'Mansoura', districts: ['المشاية', 'حي الجامعة', 'توريل', 'طلخا', 'قناة السويس'] },
      { id: 'mit_ghamr', nameAr: 'ميت غمر', nameEn: 'Mit Ghamr', districts: ['وسط المدينة', 'دقادوس'] },
      { id: 'talkha', nameAr: 'طلخا', nameEn: 'Talkha', districts: ['التقوى', 'وسط طلخا'] }
    ]
  },
  {
    id: 'gharbia',
    nameAr: 'الغربية',
    nameEn: 'Gharbia',
    lat: 30.7865,
    lng: 31.0004,
    cities: [
      { id: 'tanta', nameAr: 'طنطا', nameEn: 'Tanta', districts: ['شارع البحر', 'الاستاد', 'حي أول', 'حي ثان'] },
      { id: 'mahalla', nameAr: 'المحلة الكبرى', nameEn: 'El Mahalla El Kubra', districts: ['الشعبية', 'السبع بنات', 'منشية البكري'] }
    ]
  },
  {
    id: 'monufia',
    nameAr: 'المنوفية',
    nameEn: 'Monufia',
    lat: 30.5503,
    lng: 31.0106,
    cities: [
      { id: 'shibin', nameAr: 'شبين الكوم', nameEn: 'Shibin El Kom', districts: ['الحي الشرقي', 'الحي الغربي', 'ميت خاقان'] },
      { id: 'sadat', nameAr: 'مدينة السادات', nameEn: 'Sadat City', districts: ['المنطقة الأولى', 'المنطقة الصناعية'] }
    ]
  },
  {
    id: 'beheira',
    nameAr: 'البحيرة',
    nameEn: 'Beheira',
    lat: 31.0341,
    lng: 30.4682,
    cities: [
      { id: 'damanhour', nameAr: 'دمنهور', nameEn: 'Damanhour', districts: ['شبرا', 'أرض أدمون', 'وسط المدينة'] },
      { id: 'kafr_el_dawar', nameAr: 'كفر الدوار', nameEn: 'Kafr El Dawar', districts: ['الحدائق', 'وسط المدينة'] }
    ]
  },
  {
    id: 'kafr_el_sheikh',
    nameAr: 'كفر الشيخ',
    nameEn: 'Kafr El Sheikh',
    lat: 31.1107,
    lng: 30.9388,
    cities: [
      { id: 'kafr_city', nameAr: 'كفر الشيخ', nameEn: 'Kafr El Sheikh City', districts: ['تقسيم 2', 'حي شرق', 'حي غرب'] },
      { id: 'desouk', nameAr: 'دسوق', nameEn: 'Desouk', districts: ['وسط المدينة', 'دحروج'] }
    ]
  },
  {
    id: 'damietta',
    nameAr: 'دمياط',
    nameEn: 'Damietta',
    lat: 31.4175,
    lng: 31.8144,
    cities: [
      { id: 'damietta_city', nameAr: 'دمياط', nameEn: 'Damietta City', districts: ['الأعصر', 'الشهابية', 'السنانية'] },
      { id: 'new_damietta', nameAr: 'دمياط الجديدة', nameEn: 'New Damietta', districts: ['المركزية', 'الحي الأول', 'الحي الثاني'] },
      { id: 'ras_el_bar', nameAr: 'رأس البر', nameEn: 'Ras El Bar', districts: ['شارع النيل', 'اللسان'] }
    ]
  },
  {
    id: 'port_said',
    nameAr: 'بورسعيد',
    nameEn: 'Port Said',
    lat: 31.2653,
    lng: 32.3019,
    cities: [
      { id: 'port_said_city', nameAr: 'حي الشرق والعرب', nameEn: 'Al Sharq & Al Arab', districts: ['حي الشرق', 'طرح البحر', 'المناخ', 'الزهور'] },
      { id: 'port_fouad', nameAr: 'بورفؤاد', nameEn: 'Port Fouad', districts: ['بورفؤاد', 'التعاونيات'] }
    ]
  },
  {
    id: 'ismailia',
    nameAr: 'الإسماعيلية',
    nameEn: 'Ismailia',
    lat: 30.5965,
    lng: 32.2715,
    cities: [
      { id: 'ismailia_city', nameAr: 'الإسماعيلية', nameEn: 'Ismailia City', districts: ['الشيخ زايد', 'حي ثالث', 'السلطان حسين', 'نمرة 6'] }
    ]
  },
  {
    id: 'suez',
    nameAr: 'السويس',
    nameEn: 'Suez',
    lat: 29.9668,
    lng: 32.5498,
    cities: [
      { id: 'suez_city', nameAr: 'السويس', nameEn: 'Suez City', districts: ['الأربعين', 'فيصل', 'بورتوفيق', 'الملاحة'] }
    ]
  },
  {
    id: 'north_sinai',
    nameAr: 'شمال سيناء',
    nameEn: 'North Sinai',
    lat: 31.1321,
    lng: 33.8033,
    cities: [
      { id: 'arish', nameAr: 'العريش', nameEn: 'Arish', districts: ['المساعيد', 'وسط المدينة', 'ضاحية السلام'] }
    ]
  },
  {
    id: 'south_sinai',
    nameAr: 'جنوب سيناء',
    nameEn: 'South Sinai',
    lat: 27.9158,
    lng: 34.3299,
    cities: [
      { id: 'sharm', nameAr: 'شرم الشيخ', nameEn: 'Sharm El Sheikh', districts: ['خليج نعمة', 'الهضبة', 'نبق', 'السوق القديم'] },
      { id: 'dahab', nameAr: 'دهب', nameEn: 'Dahab', districts: ['المسبط', 'العصلة'] }
    ]
  },
  {
    id: 'fayoum',
    nameAr: 'الفيوم',
    nameEn: 'Fayoum',
    lat: 29.3084,
    lng: 30.8428,
    cities: [
      { id: 'fayoum_city', nameAr: 'الفيوم', nameEn: 'Fayoum City', districts: ['المسلة', 'دلة', 'كيمان فارس', 'العبودي'] }
    ]
  },
  {
    id: 'beni_suef',
    nameAr: 'بني سويف',
    nameEn: 'Beni Suef',
    lat: 29.0661,
    lng: 31.0994,
    cities: [
      { id: 'beni_suef_city', nameAr: 'بني سويف', nameEn: 'Beni Suef City', districts: ['الحي الغربي', 'مقبل', 'بني سويف الجديدة'] }
    ]
  },
  {
    id: 'minya',
    nameAr: 'المنيا',
    nameEn: 'Minya',
    lat: 28.0871,
    lng: 30.7618,
    cities: [
      { id: 'minya_city', nameAr: 'المنيا', nameEn: 'Minya City', districts: ['أرض سلطان', 'عدنان المالكي', 'المنيا الجديدة'] },
      { id: 'mallawi', nameAr: 'ملوي', nameEn: 'Mallawi', districts: ['وسط المدينة'] }
    ]
  },
  {
    id: 'assiut',
    nameAr: 'أسيوط',
    nameEn: 'Assiut',
    lat: 27.1783,
    lng: 31.1859,
    cities: [
      { id: 'assiut_city', nameAr: 'أسيوط', nameEn: 'Assiut City', districts: ['الجمهورية', 'النميس', 'فريال', 'أسيوط الجديدة'] }
    ]
  },
  {
    id: 'sohag',
    nameAr: 'سوهاج',
    nameEn: 'Sohag',
    lat: 26.5591,
    lng: 31.6957,
    cities: [
      { id: 'sohag_city', nameAr: 'سوهاج', nameEn: 'Sohag City', districts: ['مدينة ناصر', 'الشهيد', 'الثقافة', 'سوهاج الجديدة'] },
      { id: 'akhmim', nameAr: 'أخميم', nameEn: 'Akhmim', districts: ['أخميم الجديدة', 'وسط أخميم'] },
      { id: 'girga', nameAr: 'جرجا', nameEn: 'Girga', districts: ['وسط المدينة'] }
    ]
  },
  {
    id: 'qena',
    nameAr: 'قنا',
    nameEn: 'Qena',
    lat: 26.1551,
    lng: 32.7160,
    cities: [
      { id: 'qena_city', nameAr: 'قنا', nameEn: 'Qena City', districts: ['المعبر', 'الكنوز', 'قنا الجديدة'] },
      { id: 'nag_hammadi', nameAr: 'نجع حمادي', nameEn: 'Nag Hammadi', districts: ['وسط المدينة'] }
    ]
  },
  {
    id: 'luxor',
    nameAr: 'الأقصر',
    nameEn: 'Luxor',
    lat: 25.6872,
    lng: 32.6396,
    cities: [
      { id: 'luxor_city', nameAr: 'الأقصر', nameEn: 'Luxor City', districts: ['شرق السكة', 'العوامية', 'الكرنك', 'طيبة الجديدة'] }
    ]
  },
  {
    id: 'aswan',
    nameAr: 'أسوان',
    nameEn: 'Aswan',
    lat: 24.0889,
    lng: 32.8998,
    cities: [
      { id: 'aswan_city', nameAr: 'أسوان', nameEn: 'Aswan City', districts: ['الكورنيش', 'العقاد', 'السيل', 'أسوان الجديدة'] }
    ]
  },
  {
    id: 'red_sea',
    nameAr: 'البحر الأحمر',
    nameEn: 'Red Sea',
    lat: 27.2579,
    lng: 33.8116,
    cities: [
      { id: 'hurghada', nameAr: 'الغردقة', nameEn: 'Hurghada', districts: ['الممشى السياحي', 'الدهار', 'السقالة', 'الجونة'] },
      { id: 'marsa_alam', nameAr: 'مرسى علم', nameEn: 'Marsa Alam', districts: ['وسط المدينة', 'بورت غالب'] }
    ]
  },
  {
    id: 'new_valley',
    nameAr: 'الوادي الجديد',
    nameEn: 'New Valley',
    lat: 25.4390,
    lng: 30.5586,
    cities: [
      { id: 'kharga', nameAr: 'الخارجة', nameEn: 'El Kharga', districts: ['البساتين', 'الزهور'] },
      { id: 'dakhla', nameAr: 'الداخلة', nameEn: 'El Dakhla', districts: ['موط'] }
    ]
  },
  {
    id: 'matrouh',
    nameAr: 'مطروح',
    nameEn: 'Matrouh',
    lat: 31.3543,
    lng: 27.2373,
    cities: [
      { id: 'marsa_matrouh', nameAr: 'مرسى مطروح', nameEn: 'Marsa Matrouh', districts: ['علم الروم', 'الكورنيش', 'وسط المدينة'] },
      { id: 'new_alamein', nameAr: 'العلمين الجديدة', nameEn: 'New Alamein', districts: ['الداون تاون', 'الحي اللاتيني'] }
    ]
  }
];

export interface BusinessCategoryItem {
  id: string;
  nameAr: string;
  nameEn: string;
  searchTermEn: string;
  searchTermAr: string;
  relevancePoints: number; // 0-15 base relevance for web dev services
}

export const DEFAULT_BUSINESS_CATEGORIES: BusinessCategoryItem[] = [
  { id: 'medical_clinics', nameAr: 'عيادات ومراكز طبية', nameEn: 'Medical clinics & centers', searchTermEn: 'medical clinic medical center', searchTermAr: 'عيادة طبية مركز طبي', relevancePoints: 15 },
  { id: 'dental_clinics', nameAr: 'عيادات أسنان', nameEn: 'Dental clinics', searchTermEn: 'dental clinic dentist', searchTermAr: 'عيادة أسنان مركز أسنان', relevancePoints: 15 },
  { id: 'educational_centers', nameAr: 'مراكز تعليمية', nameEn: 'Educational centers', searchTermEn: 'educational center academy', searchTermAr: 'مركز تعليمي أكاديمية', relevancePoints: 13 },
  { id: 'training_centers', nameAr: 'مراكز تدريب', nameEn: 'Training centers', searchTermEn: 'training center courses', searchTermAr: 'مركز تدريب كورسات', relevancePoints: 14 },
  { id: 'restaurants_cafes', nameAr: 'مطاعم وكافيهات', nameEn: 'Restaurants & cafes', searchTermEn: 'restaurant cafe', searchTermAr: 'مطعم كافيه', relevancePoints: 11 },
  { id: 'hotels_tourism', nameAr: 'فنادق وشركات سياحة', nameEn: 'Hotels & tourism businesses', searchTermEn: 'hotel travel agency tourism', searchTermAr: 'فندق شركة سياحة', relevancePoints: 15 },
  { id: 'real_estate', nameAr: 'مكاتب وشركات عقارات', nameEn: 'Real estate offices', searchTermEn: 'real estate office brokerage', searchTermAr: 'شركة عقارات مكتب تسويق عقاري', relevancePoints: 15 },
  { id: 'engineering_offices', nameAr: 'مكاتب هندسية واستشارات', nameEn: 'Engineering offices', searchTermEn: 'engineering consultancy office', searchTermAr: 'مكتب هندسي استشارات هندسية', relevancePoints: 14 },
  { id: 'law_firms', nameAr: 'مكاتب محاماة', nameEn: 'Law firms', searchTermEn: 'law firm attorney legal office', searchTermAr: 'مكتب محاماة استشارات قانونية', relevancePoints: 13 },
  { id: 'factories_manufacturers', nameAr: 'مصانع وشركات تصنيع', nameEn: 'Factories & manufacturers', searchTermEn: 'factory manufacturer industrial company', searchTermAr: 'مصنع شركة تصنيع', relevancePoints: 15 },
  { id: 'retail_stores', nameAr: 'متاجر تجزئة', nameEn: 'Retail stores', searchTermEn: 'retail store shop', searchTermAr: 'متجر معرض بيع', relevancePoints: 12 },
  { id: 'furniture_businesses', nameAr: 'معارض ومصانع أثاث', nameEn: 'Furniture businesses', searchTermEn: 'furniture showroom workshop', searchTermAr: 'معرض أثاث موبيليا', relevancePoints: 14 },
  { id: 'automotive_services', nameAr: 'خدمات ومراكز سيارات', nameEn: 'Automotive services', searchTermEn: 'car service center auto maintenance', searchTermAr: 'مركز صيانة سيارات خدمات سيارات', relevancePoints: 12 },
  { id: 'beauty_centers', nameAr: 'مراكز تجميل وعناية', nameEn: 'Beauty centers', searchTermEn: 'beauty center spa clinic', searchTermAr: 'مركز تجميل بيوتي سنتر', relevancePoints: 13 },
  { id: 'gyms_sports', nameAr: 'جيم وأندية رياضية', nameEn: 'Gyms & sports centers', searchTermEn: 'gym fitness sports club', searchTermAr: 'جيم نادي رياضي', relevancePoints: 12 },
  { id: 'local_businesses', nameAr: 'أعمال محلية أخرى', nameEn: 'Other local businesses', searchTermEn: 'local business service company', searchTermAr: 'شركة خدمات محلية', relevancePoints: 10 },
];

export function findGovernorateLabel(idOrName: string, lang: 'ar' | 'en'): string {
  const found = EGYPT_GOVERNORATES.find(
    (g) => g.id === idOrName || g.nameAr === idOrName || g.nameEn.toLowerCase() === idOrName.toLowerCase()
  );
  if (!found) return idOrName;
  return lang === 'ar' ? found.nameAr : found.nameEn;
}

export function findCategoryLabel(idOrName: string, lang: 'ar' | 'en'): string {
  const found = DEFAULT_BUSINESS_CATEGORIES.find(
    (c) => c.id === idOrName || c.nameAr === idOrName || c.nameEn.toLowerCase() === idOrName.toLowerCase()
  );
  if (!found) return idOrName;
  return lang === 'ar' ? found.nameAr : found.nameEn;
}
