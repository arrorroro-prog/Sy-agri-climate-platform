export type ScenicCategory =
  | 'rivers'
  | 'valleys'
  | 'waterfalls_springs'
  | 'scenic_spots';

export const SCENIC_CATEGORY_LABELS: Record<
  'all' | ScenicCategory,
  { ar: string; en: string; dotColor: string }
> = {
  all: { ar: 'الكل', en: 'All', dotColor: '#14B8A6' },
  rivers: { ar: 'أنهار', en: 'Rivers', dotColor: '#38BDF8' },
  valleys: { ar: 'وديان', en: 'Valleys', dotColor: '#2DD4BF' },
  waterfalls_springs: {
    ar: 'شلالات وينابيع',
    en: 'Waterfalls & Springs',
    dotColor: '#22D3EE',
  },
  scenic_spots: { ar: 'مناطق خلابة', en: 'Scenic Spots', dotColor: '#F59E0B' },
};

export interface ScenicSpot {
  id: string;
  governorateId: string;
  category: ScenicCategory;
  nameAr: string;
  nameEn: string;
  categoryAr: string;
  categoryEn: string;
  lat: number;
  lng: number;
  poeticDescAr: string;
  poeticDescEn: string;
  wikiQuery: string;
  imageUrl?: string;
  isUserShared?: boolean;
}

export function getGovernorateScenicGradient(govId: string): string {
  switch (govId) {
    case 'latakia':
    case 'tartus':
      return 'from-teal-900 via-emerald-800 to-cyan-700';
    case 'rif_dimashq':
    case 'quneitra':
    case 'suwayda':
      return 'from-slate-900 via-teal-800 to-emerald-700';
    case 'homs':
    case 'deir_ez_zor':
      return 'from-amber-900 via-stone-800 to-teal-900';
    case 'raqqa':
    case 'hasakah':
      return 'from-cyan-950 via-teal-900 to-amber-700';
    default:
      return 'from-[#052E1C] via-emerald-800 to-teal-700';
  }
}

export const SYRIA_SCENIC_SPOTS: ScenicSpot[] = [
  // 1. Latakia (اللاذقية)
  {
    id: 'scenic_latakia_kabir_river',
    governorateId: 'latakia',
    category: 'rivers',
    nameAr: 'النهر الكبير الشمالي',
    nameEn: 'Nahr al-Kabir al-Shamali',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 35.565,
    lng: 35.875,
    wikiQuery: 'Latakia river Syria',
    poeticDescAr:
      'شريان الساحل العذب الذي ينحدر من القمم الساحلية ليروي بساتين الحمضيات والزيتون قبل معانقة المتوسط.',
    poeticDescEn:
      'A lush coastal river descending from the maritime hills to nourish Latakia’s citrus and olive plains.',
  },
  {
    id: 'scenic_latakia_wadi_qandil',
    governorateId: 'latakia',
    category: 'valleys',
    nameAr: 'وادي قنديل',
    nameEn: 'Wadi Qandil',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 35.718,
    lng: 35.838,
    wikiQuery: 'Wadi Qandil Latakia',
    poeticDescAr:
      'وادي الساحل الساحر الذي ينفتح على رمال سوداء ذهبية وبساتين ليمون وغار معطرة بنسيم البحر.',
    poeticDescEn:
      'A scenic coastal valley opening onto dark-sand coves framed by fragrant citrus, laurel, and olive groves.',
  },
  {
    id: 'scenic_latakia_dalbeh_spring',
    governorateId: 'latakia',
    category: 'waterfalls_springs',
    nameAr: 'نبع الدلبة وصلنفة',
    nameEn: 'Al-Dalbeh Spring & Slenfeh',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 35.598,
    lng: 36.185,
    wikiQuery: 'Slenfeh Syria',
    poeticDescAr:
      'ينابيع جبلية باردة تنبجس تحت شجر الدلب والشوح، تحفظ مياه الشتاء لبساتين التفاح والكرز الجبلي.',
    poeticDescEn:
      'Cold mountain springs emerging beneath ancient plane and fir trees, feeding hillside apple and cherry terraces.',
  },
  {
    id: 'scenic_latakia_kessab',
    governorateId: 'latakia',
    category: 'scenic_spots',
    nameAr: 'كسب',
    nameEn: 'Kessab',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 35.9267,
    lng: 35.9897,
    wikiQuery: 'Kessab Syria',
    poeticDescAr:
      'شرفة الضباب الأبدي بين الصنوبر والبلوط؛ يمنحها نسيم المتوسط الرطب اعتدالاً يغذي بساتين التفاح والغار والزيتون الجبلي.',
    poeticDescEn:
      'An evergreen balcony of pine and oak misted by Mediterranean breezes, nurturing mountain apples and olives.',
  },
  {
    id: 'scenic_latakia_frunloq',
    governorateId: 'latakia',
    category: 'scenic_spots',
    nameAr: 'غابات فرنلق',
    nameEn: 'Fronloq Forest Reserve',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 35.829,
    lng: 36.017,
    wikiQuery: 'Latakia forest Syria',
    poeticDescAr:
      'تاج الأرز والشوح السوري الساحر؛ تحفظ أشجارها الكثيفة رطوبة الشتاء الماطر لتغذي ينابيع بساتين الحمضيات في الساحل.',
    poeticDescEn:
      'A lush sanctuary of Syrian fir and cedar whose canopy stores winter rains to feed coastal citrus orchards.',
  },
  {
    id: 'scenic_latakia_um_al_tuyour',
    governorateId: 'latakia',
    category: 'scenic_spots',
    nameAr: 'أم الطيور',
    nameEn: 'Um al-Tuyour',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 35.7564,
    lng: 35.8492,
    wikiQuery: 'Latakia coast Syria',
    poeticDescAr:
      'خليج فيروزي يلتقي فيه زرقة المتوسط بخضرة الزيتون والحمضيات تحت شمس ساحلية دافئة طوال العام.',
    poeticDescEn:
      'A turquoise cove where Mediterranean waves meet coastal olive and citrus terraces.',
  },

  // 2. Tartus (طرطوس)
  {
    id: 'scenic_tartus_abrash_river',
    governorateId: 'tartus',
    category: 'rivers',
    nameAr: 'نهر الأبرش',
    nameEn: 'Nahr al-Abrash',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 34.765,
    lng: 36.02,
    wikiQuery: 'Tartus Syria',
    poeticDescAr:
      'مجرى ساحلي هادئ يروي سهول عكار السورية وحقول الحمضيات والبيوت المحمية طوال العام.',
    poeticDescEn:
      'A tranquil coastal river watering the Akkar plains, citrus groves, and greenhouse agriculture of Tartus.',
  },
  {
    id: 'scenic_tartus_jahanam_valley',
    governorateId: 'tartus',
    category: 'valleys',
    nameAr: 'وادي الدريكيش والشيخ بدر',
    nameEn: 'Sheikh Badr & Dreikish Valley',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 34.985,
    lng: 36.115,
    wikiQuery: 'Tartus mountains Syria',
    poeticDescAr:
      'أودية خضراء عميقة بين جبال طرطوس تظللها أشجار الزيتون والتين والزعرور البري.',
    poeticDescEn:
      'Deep verdant coastal valleys draped in heritage olive, fig, and wild hawthorn.',
  },
  {
    id: 'scenic_tartus_dreikish_springs',
    governorateId: 'tartus',
    category: 'waterfalls_springs',
    nameAr: 'شلالات وينابيع دريكيش',
    nameEn: 'Dreikish Springs & Waterfalls',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 34.896,
    lng: 36.136,
    wikiQuery: 'Dreikish Syria',
    poeticDescAr:
      'مياه معدنية عذبة وشلالات صغيرة تنساب بين الصخور الكلسية، لتمنح بساتين الزيتون والتفاح خضرة لا تنقطع.',
    poeticDescEn:
      'Pure mineral springs and cascades flowing over limestone terraces, nourishing perennial olive and apple groves.',
  },
  {
    id: 'scenic_tartus_qadmus_springs',
    governorateId: 'tartus',
    category: 'waterfalls_springs',
    nameAr: 'ينابيع القدموس',
    nameEn: 'Al-Qadmus Mountain Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 35.102,
    lng: 36.158,
    wikiQuery: 'Al-Qadmus Syria',
    poeticDescAr:
      'عيون جبلية مرتفعة تتفجر من قلب الضباب، تغذي مزارع التبغ الجبلي والتين والزيتون البعلي.',
    poeticDescEn:
      'High-altitude misty springs feeding terraced mountain figs, olives, and heritage crops.',
  },
  {
    id: 'scenic_tartus_mashta',
    governorateId: 'tartus',
    category: 'scenic_spots',
    nameAr: 'مشتى الحلو',
    nameEn: 'Mashta al-Helu',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 34.8758,
    lng: 36.2625,
    wikiQuery: 'Mashta al-Helu Syria',
    poeticDescAr:
      'سنديان وينابيع باردة تعانق السحاب؛ أمطارها السخية ترسم لوحة من كروم التفاح والزيتون والخضار الجبلية.',
    poeticDescEn:
      'Cloud-kissed oaks and cold mountain springs framing hillside apple and olive orchards.',
  },
  {
    id: 'scenic_tartus_arwad',
    governorateId: 'tartus',
    category: 'scenic_spots',
    nameAr: 'جزيرة أرواد وقلعة المرقب',
    nameEn: 'Arwad Island & Margat',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 34.8558,
    lng: 35.8586,
    wikiQuery: 'Arwad Syria',
    poeticDescAr:
      'درة المتوسط العائمة مقابل ساحل طرطوس؛ يهبّ منها النسيم البحري العليل الذي يلطف صيف بساتين الحمضيات.',
    poeticDescEn:
      'An ancient Phoenician island off Tartus whose steady maritime breeze tempers coastal plains.',
  },

  // 3. Idlib (إدلب)
  {
    id: 'scenic_idlib_orontes',
    governorateId: 'idlib',
    category: 'rivers',
    nameAr: 'نهر العاصي في دركوش',
    nameEn: 'Orontes River at Darkoush',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 35.991,
    lng: 36.394,
    wikiQuery: 'Darkoush Syria',
    poeticDescAr:
      'نهر العاصي يلتوي بين جروف الكلس وبساتين الرمان والجوز؛ مناخه المعتدل يصنع واحة خصبة للخضار الصيفية.',
    poeticDescEn:
      'The Orontes winds past limestone cliffs and pomegranate orchards, creating a fertile microclimate.',
  },
  {
    id: 'scenic_idlib_rouj_valley',
    governorateId: 'idlib',
    category: 'valleys',
    nameAr: 'وادي وسهل الروج',
    nameEn: 'Al-Rouj Valley',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 35.955,
    lng: 36.53,
    wikiQuery: 'Idlib Syria',
    poeticDescAr:
      'حوض خصب محاط بالتلال الجيرية؛ يفيض بمواسم القمح والبطاطا والخضار الصيفية والزيتون.',
    poeticDescEn:
      'A fertile limestone basin renowned for winter wheat, potatoes, and summer market vegetables.',
  },
  {
    id: 'scenic_idlib_ain_zarqa',
    governorateId: 'idlib',
    category: 'waterfalls_springs',
    nameAr: 'نبع عين الزرقا',
    nameEn: 'Ain al-Zarqa Spring',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 35.948,
    lng: 36.382,
    wikiQuery: 'Orontes River Syria',
    poeticDescAr:
      'عين مائية صافية تتدفق قرب مجرى العاصي لتنعش بساتين التين والرمان والزيتون في الشمال الغربي.',
    poeticDescEn:
      'A crystal-clear spring feeding pomegranate, fig, and olive gardens beside the northern Orontes.',
  },
  {
    id: 'scenic_idlib_arbaeen',
    governorateId: 'idlib',
    category: 'scenic_spots',
    nameAr: 'جبل الأربعين وإيبلا',
    nameEn: 'Jabal al-Arbaeen & Ebla',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 35.815,
    lng: 36.625,
    wikiQuery: 'Ebla Syria',
    poeticDescAr:
      'شرفة خضراء تتكئ على بساط لا ينتهي من أشجار الزيتون العتيقة والكرز في قلب التربة الحمراء الخصبة.',
    poeticDescEn:
      'A verdant ridge gazing over endless ancient olive groves and cherry orchards rooted in terra rossa.',
  },

  // 4. Aleppo (حلب)
  {
    id: 'scenic_aleppo_euphrates',
    governorateId: 'aleppo',
    category: 'rivers',
    nameAr: 'نهر الفرات في جرابلس ومسكنة',
    nameEn: 'Euphrates at Jarabulus',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 36.818,
    lng: 38.015,
    wikiQuery: 'Euphrates Jarabulus Syria',
    poeticDescAr:
      'دخول نهر الفرات العظيم إلى الشمال السوري، حاملاً الحياة لسهول القمح والقطن شرق حلب.',
    poeticDescEn:
      'The majestic Euphrates entering northern Syria to irrigate eastern Aleppo’s wheat and cotton plains.',
  },
  {
    id: 'scenic_aleppo_afrin_valley',
    governorateId: 'aleppo',
    category: 'valleys',
    nameAr: 'وادي نهر عفرين',
    nameEn: 'Afrin River Valley',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 36.5119,
    lng: 36.8694,
    wikiQuery: 'Afrin Syria',
    poeticDescAr:
      'وادي التلال الخضراء وبساتين الزيتون العتيق؛ ينسج من مناخه شبه الرطب أجود مواسم الزيت الصافي.',
    poeticDescEn:
      'Rolling northern valleys draped in millions of olive trees yielding prized Syrian olive oil.',
  },
  {
    id: 'scenic_aleppo_lake_jabboul',
    governorateId: 'aleppo',
    category: 'waterfalls_springs',
    nameAr: 'عيون جبل سمعان وبحيرة ميدانكي',
    nameEn: 'Maydanki Lake & Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 36.632,
    lng: 36.889,
    wikiQuery: 'Afrin Lake Syria',
    poeticDescAr:
      'مياه زرقاء تحضنها غابات الصنوبر وتغذي مزارع الرمان والزيتون في ريف حلب الشمالي.',
    poeticDescEn:
      'Blue highland waters bordered by pines, sustaining northern Aleppo’s pomegranate and olive terraces.',
  },
  {
    id: 'scenic_aleppo_citadel',
    governorateId: 'aleppo',
    category: 'scenic_spots',
    nameAr: 'قلعة حلب وجبل سمعان',
    nameEn: 'Citadel of Aleppo',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 36.1992,
    lng: 37.1627,
    wikiQuery: 'Citadel of Aleppo',
    poeticDescAr:
      'تاج حلب الذهبي الحجري؛ تقف شاهدة على سهول القمح والفستق الحلبي والقطن تحت سماء الشمال الصافية.',
    poeticDescEn:
      'Aleppo’s golden limestone crown overlooking northern wheat, pistachio, and cotton plains.',
  },

  // 5. Hama (حماة)
  {
    id: 'scenic_hama_norias',
    governorateId: 'hama',
    category: 'rivers',
    nameAr: 'نهر العاصي ونواعير حماة',
    nameEn: 'Orontes River & Norias of Hama',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 35.1342,
    lng: 36.7536,
    wikiQuery: 'Orontes River Hama Syria',
    poeticDescAr:
      'نهر العاصي ودواليب نواعيره الخشبية التي تغني للماء منذ قرون، وترفع الحياة لبساتين الرمان والمشمش والخضار.',
    poeticDescEn:
      'Centuries-old wooden waterwheels singing along the Orontes, lifting water into Hama’s lush gardens.',
  },
  {
    id: 'scenic_hama_wadi_uyun',
    governorateId: 'hama',
    category: 'valleys',
    nameAr: 'وادي العيون',
    nameEn: 'Wadi al-Uyun',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 34.967,
    lng: 36.318,
    wikiQuery: 'Wadi al-Uyun Syria',
    poeticDescAr:
      'وادي الشلالات والعيون المئة؛ يجمع برودة الجبل بخضرة الجوز والتين والتفاح والينابيع المتدفقة.',
    poeticDescEn:
      'The Valley of Springs blending cool mountain air with walnut, fig, apple orchards, and rushing streams.',
  },
  {
    id: 'scenic_hama_abu_qubeis',
    governorateId: 'hama',
    category: 'waterfalls_springs',
    nameAr: 'ينابيع أبو قبيس والبارد',
    nameEn: 'Abu Qubays & Al-Bared Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 35.225,
    lng: 36.332,
    wikiQuery: 'Al-Ghab Plain Syria',
    poeticDescAr:
      'عيون طبيعية غزيرة عند السفوح الشرقية لجبال الساحل تصب مباشرة في شبكة ري سهل الغاب.',
    poeticDescEn:
      'Abundant karstic springs along the eastern coastal escarpment feeding Al-Ghab’s fertile canals.',
  },
  {
    id: 'scenic_hama_masyaf',
    governorateId: 'hama',
    category: 'scenic_spots',
    nameAr: 'مصياف وسهل الغاب',
    nameEn: 'Masyaf & Al-Ghab Plain',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 35.0653,
    lng: 36.3433,
    wikiQuery: 'Masyaf Syria',
    poeticDescAr:
      'بوابة الجبال الوسطى وسهل الغاب الفسيح حيث القلعة الصخرية تطل على حقول القمح والقطن وبساتين التين.',
    poeticDescEn:
      'Gateway to the central range where Masyaf’s citadel overlooks fertile wheat, cotton, and olive plains.',
  },

  // 6. Homs (حمص)
  {
    id: 'scenic_homs_orontes_qattina',
    governorateId: 'homs',
    category: 'rivers',
    nameAr: 'نهر العاصي وبحيرة قطينة',
    nameEn: 'Orontes River & Lake Qattinah',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 34.655,
    lng: 36.615,
    wikiQuery: 'Homs Lake Syria',
    poeticDescAr:
      'نبع العاصي وحوضه الوسطي عند سد قطينة التاريخي؛ شريان القمح والخضار وكروم العنب في ريف حمص.',
    poeticDescEn:
      'The upper Orontes and historic Lake Qattinah sustaining central Syria’s wheat, vineyards, and orchards.',
  },
  {
    id: 'scenic_homs_wadi_nadara',
    governorateId: 'homs',
    category: 'valleys',
    nameAr: 'وادي النضارة',
    nameEn: 'Wadi al-Nasara',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 34.77,
    lng: 36.28,
    wikiQuery: 'Wadi al-Nasara Syria',
    poeticDescAr:
      'قرى معلقة فوق منحدرات الزهر والزيتون؛ يهبّ عبر ممرها نسيم البحر اللطيف فيروي بساتين العنب والتفاح.',
    poeticDescEn:
      'Hillside villages veiled in cool coastal winds passing through the Homs Gap, nourishing vines and olives.',
  },
  {
    id: 'scenic_homs_springs',
    governorateId: 'homs',
    category: 'waterfalls_springs',
    nameAr: 'نبع عين التنور وعيون تدمر',
    nameEn: 'Ain al-Tannour & Palmyra Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 34.618,
    lng: 36.495,
    wikiQuery: 'Palmyra oasis Syria',
    poeticDescAr:
      'عيون الماء العذبة والمعدنية التي تصنع من بساتين الريف والواحات الصحراوية جناناً خضراء.',
    poeticDescEn:
      'Freshwater and desert oasis springs transforming both rural hillsides and steppe palms into living gardens.',
  },
  {
    id: 'scenic_homs_krak',
    governorateId: 'homs',
    category: 'scenic_spots',
    nameAr: 'قلعة الحصن وتدمر',
    nameEn: 'Krak des Chevaliers & Palmyra',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 34.7569,
    lng: 36.2947,
    wikiQuery: 'Krak des Chevaliers',
    poeticDescAr:
      'من قلعة الحصن الشامخة إلى أعمدة تدمر الذهبية؛ تلاقي مناخ الساحل الماطر بسطوع البادية المشمس.',
    poeticDescEn:
      'From the ridge fortress of Krak des Chevaliers to Palmyra’s golden oasis under brilliant Syrian sun.',
  },
  {
    id: 'scenic_homs_palmyra',
    governorateId: 'homs',
    category: 'scenic_spots',
    nameAr: 'واحة تدمر الأثرية',
    nameEn: 'Palmyra Oasis',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 34.5506,
    lng: 38.2686,
    wikiQuery: 'Palmyra Syria',
    poeticDescAr:
      'عروس البادية المتوهجة بأعمدتها الذهبية؛ تحتضن واحات النخيل والزيتون المقاوم للجفاف تحت سطوع شمسي قياسي.',
    poeticDescEn:
      'Bride of the Syrian desert sheltering date palms and hardy olives beneath radiant desert skies.',
  },

  // 7. Damascus (دمشق)
  {
    id: 'scenic_damascus_barada_city',
    governorateId: 'damascus',
    category: 'rivers',
    nameAr: 'نهر بردى وفروعه بدمشق',
    nameEn: 'Barada River in Damascus',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 33.516,
    lng: 36.272,
    wikiQuery: 'Barada River Damascus',
    poeticDescAr:
      'النهر الأقدم في تاريخ الحواضر؛ يسقي حدائق الياسمين والنارنج وبساتين الغوطة الدمشقية.',
    poeticDescEn:
      'The ancient lifeblood of Damascus watering courtyard bitter-orange trees, jasmine, and the Ghouta oasis.',
  },
  {
    id: 'scenic_damascus_rabweh_valley',
    governorateId: 'damascus',
    category: 'valleys',
    nameAr: 'ربوة دمشق',
    nameEn: 'Al-Rabweh Gorge',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 33.521,
    lng: 36.245,
    wikiQuery: 'Barada Damascus',
    poeticDescAr:
      'شرفة بردى الخضراء عند بوابة دمشق الغربية؛ تمتزج فيها برودة النهر بظلال الجوز والمشمش والتين.',
    poeticDescEn:
      'Barada’s leafy gateway into Damascus where cool river currents nourish walnut, apricot, and fig canopies.',
  },
  {
    id: 'scenic_damascus_qanawat_spring',
    governorateId: 'damascus',
    category: 'waterfalls_springs',
    nameAr: 'سبل وقنوات مياه دمشق القديمة',
    nameEn: 'Old Damascus Barada Channels',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 33.511,
    lng: 36.304,
    wikiQuery: 'Old City of Damascus',
    poeticDescAr:
      'توزيع مائي هندسي عريق من بردى يملأ بحرات البيوت الشامية ببرد الماء ورائحة الليمون.',
    poeticDescEn:
      'Historic Barada water channels filling Damascus courtyards with cool fountains and citrus fragrance.',
  },
  {
    id: 'scenic_damascus_qasioun',
    governorateId: 'damascus',
    category: 'scenic_spots',
    nameAr: 'جبل قاسيون',
    nameEn: 'Mount Qasioun',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 33.535,
    lng: 36.282,
    wikiQuery: 'Mount Qasioun Damascus',
    poeticDescAr:
      'سنديان الصخر المطل على واحة دمشق؛ يشرف على بساتين الغوطة والياسمين الدمشقي في حضن مناخ جاف مشمس.',
    poeticDescEn:
      'Damascus’s guardian peak gazing over the sunlit Ghouta oasis and fragrant gardens.',
  },

  // 8. Rif Dimashq (ريف دمشق)
  {
    id: 'scenic_rif_barada_river',
    governorateId: 'rif_dimashq',
    category: 'rivers',
    nameAr: 'نهر بردى',
    nameEn: 'Barada River',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 33.645,
    lng: 36.085,
    wikiQuery: 'Barada River Syria',
    poeticDescAr:
      'نهر ذوبان ثلوج الزبداني وحرمون؛ يمد ريف دمشق والغوطة بشريان حياة وسط مناخ القلمون الجاف.',
    poeticDescEn:
      'Snowmelt river flowing from Zabadani through mountain gorges to sustain Rif Dimashq orchards.',
  },
  {
    id: 'scenic_rif_wadi_barada',
    governorateId: 'rif_dimashq',
    category: 'valleys',
    nameAr: 'وادي بردى',
    nameEn: 'Wadi Barada',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 33.6214,
    lng: 36.0992,
    wikiQuery: 'Wadi Barada Syria',
    poeticDescAr:
      'شريان الماء الحي الذي ينحت الجبال؛ يفرش على ضفتيه بساطاً من الجوز والتين والخضروات في قلب القلمون.',
    poeticDescEn:
      'A living river ribbon carving limestone mountains and sustaining riverside walnut, fig, and garden terraces.',
  },
  {
    id: 'scenic_rif_ain_fijah',
    governorateId: 'rif_dimashq',
    category: 'waterfalls_springs',
    nameAr: 'نبع عين الفيجة وشلالات بقين',
    nameEn: 'Ain al-Fijah Spring',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 33.615,
    lng: 36.178,
    wikiQuery: 'Ain al-Fijah Syria',
    poeticDescAr:
      'أغزر نبع كارستي يتفجر من كهوف الجبل الصخري ليروي دمشق وبساتين المشمش والجوز في الوادي.',
    poeticDescEn:
      'A legendary mountain karst spring gushing from twin rock arches to nourish Damascus and orchard valleys.',
  },
  {
    id: 'scenic_rif_bloudan',
    governorateId: 'rif_dimashq',
    category: 'scenic_spots',
    nameAr: 'بلودان والزبداني',
    nameEn: 'Bloudan & Al-Zabadani',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 33.7294,
    lng: 36.1264,
    wikiQuery: 'Bloudan Syria',
    poeticDescAr:
      'قمم شاهقة تتكلل بثلوج الشتاء؛ تمنح برودتها الليلية حلاوة خاصة لمواسم الكرز والتفاح الجبلي.',
    poeticDescEn:
      'Snow-crowned heights whose crisp night chill brings unmatched sweetness to mountain cherries and apples.',
  },

  // 9. Quneitra (القنيطرة)
  {
    id: 'scenic_quneitra_awaj_river',
    governorateId: 'quneitra',
    category: 'rivers',
    nameAr: 'روافد نهر الأعوج',
    nameEn: 'Nahr al-Awaj Headwaters',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 33.295,
    lng: 35.925,
    wikiQuery: 'Mount Hermon',
    poeticDescAr:
      'جداول ثلوج جبل الشيخ المتدفقة شرقاً نحو حوض دمشق الجنوبي لتغذية بساتين التفاح والقمح.',
    poeticDescEn:
      'Crystal-clear snowmelt streams descending Mount Hermon’s eastern slopes into southern orchard plains.',
  },
  {
    id: 'scenic_quneitra_raqqad_valley',
    governorateId: 'quneitra',
    category: 'valleys',
    nameAr: 'وادي الرقاد',
    nameEn: 'Wadi al-Raqqad',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 32.98,
    lng: 35.86,
    wikiQuery: 'Golan Heights',
    poeticDescAr:
      'أخدود بركاني عميق يجمع مياه الشتاء البازلتية نحو حوض اليرموك بين المراعي والزيتون البعلي.',
    poeticDescEn:
      'A dramatic volcanic gorge channeling winter rains through wild pastures and rain-fed olive groves.',
  },
  {
    id: 'scenic_quneitra_masada_springs',
    governorateId: 'quneitra',
    category: 'waterfalls_springs',
    nameAr: 'بحيرة مسعدة وينابيع جبل الشيخ',
    nameEn: 'Lake Ram & Hermon Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 33.232,
    lng: 35.755,
    wikiQuery: 'Mount Hermon Syria',
    poeticDescAr:
      'مرآة بركانية محاطة ببساتين التفاح والكرز المروية بندى الجبل وثلوج الشتاء الغزيرة.',
    poeticDescEn:
      'A volcanic crater lake surrounded by apple and cherry orchards nourished by alpine snowmelt.',
  },
  {
    id: 'scenic_quneitra_jubata',
    governorateId: 'quneitra',
    category: 'scenic_spots',
    nameAr: 'غابات جباتا الخشب وسفوح الحرمون',
    nameEn: 'Jubata al-Khashab Forest',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 33.225,
    lng: 35.83,
    wikiQuery: 'Quneitra Syria',
    poeticDescAr:
      'أشجار بلوط عتيقة تحرس التربة البركانية الحمراء وتمنح حقول القمح والخضار القريبة رطوبة ونسماً نقياً.',
    poeticDescEn:
      'Ancient oak groves guarding volcanic soils and shading neighboring wheat and vegetable terraces.',
  },

  // 10. Daraa (درعا)
  {
    id: 'scenic_daraa_yarmouk_river',
    governorateId: 'daraa',
    category: 'rivers',
    nameAr: 'نهر اليرموك',
    nameEn: 'Yarmouk River',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 32.712,
    lng: 35.835,
    wikiQuery: 'Yarmouk River',
    poeticDescAr:
      'النهر الجنوبي الدافئ الذي يشق هضبة حوران البازلتية ليروي بساتين الحمضيات والخضار المبكرة.',
    poeticDescEn:
      'Southern Syria’s warm river carving volcanic canyons to feed early-harvest citrus and vegetable farms.',
  },
  {
    id: 'scenic_daraa_yarmouk_valley',
    governorateId: 'daraa',
    category: 'valleys',
    nameAr: 'وادي اليرموك',
    nameEn: 'Yarmouk Valley',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 32.725,
    lng: 35.91,
    wikiQuery: 'Yarmouk Valley',
    poeticDescAr:
      'أخدود أخضر دافئ ينحدر من هضبة حوران؛ يخلق مناخه الدافئ واحة مبكرة للخضروات والحمضيات.',
    poeticDescEn:
      'A lush, warm basalt canyon creating an early-season agricultural oasis in southern Syria.',
  },
  {
    id: 'scenic_daraa_zayzun_falls',
    governorateId: 'daraa',
    category: 'waterfalls_springs',
    nameAr: 'شلالات زيزون وبحيرة المزيريب',
    nameEn: 'Zayzun Waterfalls & Muzayrib',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 32.7072,
    lng: 36.0264,
    wikiQuery: 'Daraa Syria',
    poeticDescAr:
      'شلالات متدفقة وبحيرة عيون تاريخية وسط حوران تغذي مواسم البندورة والبطاطا والزيتون.',
    poeticDescEn:
      'Cascading waterfalls and historic spring pools sustaining Hauran’s famed tomato and potato crops.',
  },
  {
    id: 'scenic_daraa_bosra',
    governorateId: 'daraa',
    category: 'scenic_spots',
    nameAr: 'بصرى الشام',
    nameEn: 'Bosra al-Sham',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 32.5175,
    lng: 36.4814,
    wikiQuery: 'Bosra Syria',
    poeticDescAr:
      'حجارة البازلت السوداء ومسرحها الخالد وسط سهل حوران؛ حيث تتعانق الحضارة مع سنابل القمح الذهبية.',
    poeticDescEn:
      'Monumental black basalt amphitheater rising across the Hauran plain amidst golden winter wheat fields.',
  },

  // 11. As-Suwayda (السويداء)
  {
    id: 'scenic_suwayda_zeidi_stream',
    governorateId: 'suwayda',
    category: 'rivers',
    nameAr: 'مجرى وادي الزيدي والمسيّل الجبلي',
    nameEn: 'Al-Zaydi Seasonal Stream',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 32.705,
    lng: 36.52,
    wikiQuery: 'As-Suwayda Syria',
    poeticDescAr:
      'روافد مائية موسمية تنحدر من قمم جبل العرب البركانية حاملة خصوبة البازلت إلى السهول.',
    poeticDescEn:
      'Seasonal highland streams carrying volcanic mineral richness from Jabal al-Arab toward southern plains.',
  },
  {
    id: 'scenic_suwayda_liwa_valley',
    governorateId: 'suwayda',
    category: 'valleys',
    nameAr: 'وادي اللوا',
    nameEn: 'Wadi al-Liwa',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 32.92,
    lng: 36.58,
    wikiQuery: 'Shahba Syria',
    poeticDescAr:
      'وادي السنديان والأشجار المعمرة بين شهبا وقنوات؛ يزدهر فيه الكرم البعلي والزيتون.',
    poeticDescEn:
      'A basalt valley lined with oak woods, heritage vineyards, and mountain olive terraces.',
  },
  {
    id: 'scenic_suwayda_qanawat_springs',
    governorateId: 'suwayda',
    category: 'waterfalls_springs',
    nameAr: 'ينابيع قنوات وعرى',
    nameEn: 'Qanawat & Ara Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 32.742,
    lng: 36.615,
    wikiQuery: 'Qanawat Syria',
    poeticDescAr:
      'عيون جبلية تنساب بين الحجارة البازلتية لتسقي كروم العنب والتفاح السويداني.',
    poeticDescEn:
      'Crisp mountain springs threading past basalt ruins to irrigate Suwayda’s prized vineyards and apples.',
  },
  {
    id: 'scenic_suwayda_jabal_arab',
    governorateId: 'suwayda',
    category: 'scenic_spots',
    nameAr: 'قمم جبل العرب وتل قليب',
    nameEn: 'Jabal al-Arab & Tall Qulayb',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 32.658,
    lng: 36.685,
    wikiQuery: 'Jabal al-Druze Syria',
    poeticDescAr:
      'مدرجات بركانية سمراء تلامس الغيم؛ تصقل برودة شتائها وشمس صيفها حلاوة العنب والتفاح السويداني.',
    poeticDescEn:
      'Volcanic terraces touching the clouds where winter frost and summer sun refine Suwayda’s grapes and apples.',
  },

  // 12. Raqqa (الرقة)
  {
    id: 'scenic_raqqa_euphrates',
    governorateId: 'raqqa',
    category: 'rivers',
    nameAr: 'نهر الفرات في الرقة',
    nameEn: 'Euphrates River in Raqqa',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 35.948,
    lng: 39.01,
    wikiQuery: 'Euphrates River Raqqa Syria',
    poeticDescAr:
      'أشجار الحور والصفصاف تصطف على ضفة النهر الخالد، تروي السهل الفيضي الغني بالقطن والقمح.',
    poeticDescEn:
      'Poplars and willows lining the timeless river, feeding alluvial plains alive with cotton and wheat.',
  },
  {
    id: 'scenic_raqqa_balikh_valley',
    governorateId: 'raqqa',
    category: 'valleys',
    nameAr: 'وادي البليخ',
    nameEn: 'Balikh River Valley',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 36.02,
    lng: 39.04,
    wikiQuery: 'Balikh River Syria',
    poeticDescAr:
      'وادي الرافد الفراتي التاريخي الخصب، حيث تتجاور حقول القطن والذرة والخضار المروية.',
    poeticDescEn:
      'A historic fertile tributary valley supporting irrigated cotton, maize, and green fields.',
  },
  {
    id: 'scenic_raqqa_assad_lake_springs',
    governorateId: 'raqqa',
    category: 'waterfalls_springs',
    nameAr: 'مفيض بحيرة الفرات وعيون الرصافة',
    nameEn: 'Lake Assad Spillway & Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 35.845,
    lng: 38.55,
    wikiQuery: 'Tabqa Dam Syria',
    poeticDescAr:
      'تجمعات مائية زرقاء كبرى تلطف جفاف السهول وتمد قنوات الري الزراعية بالحياة.',
    poeticDescEn:
      'Expansive blue Euphrates reservoirs moderating steppe dryness and powering regional irrigation canals.',
  },
  {
    id: 'scenic_raqqa_jaabar',
    governorateId: 'raqqa',
    category: 'scenic_spots',
    nameAr: 'قلعة جعبر وبحيرة الفرات',
    nameEn: 'Qal’at Ja’bar & Lake Assad',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 35.8972,
    lng: 38.4806,
    wikiQuery: 'Qal\'at Ja\'bar Syria',
    poeticDescAr:
      'قلعة طوب أحمر تحيط بها مياه الفرات الزرقاء؛ تلطف البحيرة هواء السهول المحيطة بمزارع القطن والقمح.',
    poeticDescEn:
      'A terracotta fortress ringed by blue Euphrates waters across northern cotton and wheat fields.',
  },

  // 13. Deir ez-Zor (دير الزور)
  {
    id: 'scenic_deir_euphrates',
    governorateId: 'deir_ez_zor',
    category: 'rivers',
    nameAr: 'نهر الفرات والجسر المعلق',
    nameEn: 'Euphrates River at Deir ez-Zor',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 35.3442,
    lng: 40.145,
    wikiQuery: 'Deir ez-Zor suspension bridge',
    poeticDescAr:
      'لوحة نخيل وقطن وقمح تنساب في حضن النهر الشرقي؛ تستثمر سطوعاً شمسياً قياسياً لضخ الحياة في الواحات.',
    poeticDescEn:
      'Date palms, cotton, and river gardens thriving along the eastern Euphrates under peak solar brilliance.',
  },
  {
    id: 'scenic_deir_hawija_valley',
    governorateId: 'deir_ez_zor',
    category: 'valleys',
    nameAr: 'حويجة صكر ووادي الفرات الأدنى',
    nameEn: 'Hawijat Saqr River Valley',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 35.358,
    lng: 40.165,
    wikiQuery: 'Euphrates Deir ez-Zor Syria',
    poeticDescAr:
      'جزيرة خضراء ووادي فيضي عريق في قلب الفرات يحتضن النخيل والزراعات الصيفية الخصبة.',
    poeticDescEn:
      'An emerald river-island and floodplain oasis sheltering palms and summer river crops.',
  },
  {
    id: 'scenic_deir_steppe_springs',
    governorateId: 'deir_ez_zor',
    category: 'waterfalls_springs',
    nameAr: 'عيون القورية والميادين الفراتية',
    nameEn: 'Al-Mayadin Euphrates Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 35.018,
    lng: 40.451,
    wikiQuery: 'Al-Mayadin Syria',
    poeticDescAr:
      'مآخذ مائية وعيون ريفية تحوّل ضفاف الصحراء الشرقية إلى حقول قطن وسمسم وخضار.',
    poeticDescEn:
      'Oasis intakes turning eastern desert edges into lush cotton, sesame, and vegetable strips.',
  },
  {
    id: 'scenic_deir_dura',
    governorateId: 'deir_ez_zor',
    category: 'scenic_spots',
    nameAr: 'جرف دورا أوروبوس',
    nameEn: 'Dura-Europos Cliff',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 34.7475,
    lng: 40.7289,
    wikiQuery: 'Dura-Europos Syria',
    poeticDescAr:
      'شرفة صخرية تشرف على منحنى الفرات الذهبي، حيث تلتقي البادية الصامتة بخصوبة الضفة الخضراء.',
    poeticDescEn:
      'A limestone cliff commanding a golden bend of the Euphrates where silent steppe meets riverbank harvests.',
  },

  // 14. Al-Hasakah (الحسكة)
  {
    id: 'scenic_hasakah_khabur',
    governorateId: 'hasakah',
    category: 'rivers',
    nameAr: 'نهر الخابور',
    nameEn: 'Khabur River',
    categoryAr: 'أنهار',
    categoryEn: 'Rivers',
    lat: 36.51,
    lng: 40.745,
    wikiQuery: 'Khabur River Syria',
    poeticDescAr:
      'رافد الفرات الهادئ الذي يعبر تربة الجزيرة السمراء؛ يروي سلة الغذاء السورية ومواسم القمح والقطن.',
    poeticDescEn:
      'Calm Khabur waters weaving across dark Jazira soils, sustaining Syria’s primary grain heartland.',
  },
  {
    id: 'scenic_hasakah_radd_valley',
    governorateId: 'hasakah',
    category: 'valleys',
    nameAr: 'وادي الرد وسهل الجزيرة',
    nameEn: 'Wadi al-Radd Valley',
    categoryAr: 'وديان',
    categoryEn: 'Valleys',
    lat: 36.68,
    lng: 41.25,
    wikiQuery: 'Al-Hasakah Syria',
    poeticDescAr:
      'وادي الحصاد الوفير بين تلال الجزيرة الشمالية حيث تمتد بحور السنابل الذهبية.',
    poeticDescEn:
      'A broad northeastern harvest valley across Syria’s golden winter-wheat plains.',
  },
  {
    id: 'scenic_hasakah_ras_al_ain_springs',
    governorateId: 'hasakah',
    category: 'waterfalls_springs',
    nameAr: 'ينابيع رأس العين الكبريتية',
    nameEn: 'Ras al-Ayn Springs',
    categoryAr: 'شلالات وينابيع',
    categoryEn: 'Waterfalls & Springs',
    lat: 36.849,
    lng: 40.068,
    wikiQuery: 'Tell Halaf Syria',
    poeticDescAr:
      'منبع الخابور التاريخي بأكثر من مئة عين مائية فوارة تمنح الشمال الشرقي خضرته الدائمة.',
    poeticDescEn:
      'Historic headwaters of the Khabur boasting famed mineral and freshwater karstic springs.',
  },
  {
    id: 'scenic_hasakah_kawkab',
    governorateId: 'hasakah',
    category: 'scenic_spots',
    nameAr: 'جبل كوكب وبحيرة السفان',
    nameEn: 'Mount Kawkab & Saffan Lake',
    categoryAr: 'مناطق خلابة',
    categoryEn: 'Scenic Spots',
    lat: 36.535,
    lng: 40.865,
    wikiQuery: 'Hasakah Syria',
    poeticDescAr:
      'قمة بركانية تطل على بحر متموج من حقول القمح والقطن في الجزيرة السورية تحت سماوات واسعة.',
    poeticDescEn:
      'A volcanic peak surveying rolling seas of Jazira wheat and cotton beneath expansive northeastern skies.',
  },
];
