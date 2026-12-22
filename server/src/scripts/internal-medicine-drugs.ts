export interface CuratedDrugSeedItem {
  name: string;
  form: string;
  concentration: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions: string;
}

/**
 * قائمة الأدوية الشائعة والمتعارف عليها في مصر لتخصص الباطنة العامة (عيادة د. عمرو)
 * - الجهاز الهضمي والكبد والحموضة والقولون
 * - السكر والغدد الصماء
 * - ضغط الدم والقلب والدهون والسيولة
 * - الجهاز التنفسي والحساسية
 * - المضادات الحيوية ومضادات العدوى
 * - المسكنات والمفاصل والنقرس والأعصاب والفيتامينات
 * - المسالك البولية والأملاح والكورتيزون
 */
export const INTERNAL_MEDICINE_DRUGS_EGYPT: CuratedDrugSeedItem[] = [
  // ─── 1. الجهاز الهضمي والكبد والحموضة والقولون ─────────────────────────────
  { name: 'Controloc 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { name: 'Controloc 20mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { name: 'Controloc 40mg', form: 'Vial', concentration: '', dose: 'حقنة واحدة', frequency: 'كل 12 ساعة', duration: '3 أيام', instructions: 'وريد ببطء' },
  { name: 'Nexium 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { name: 'Nexium 20mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { name: 'Zurcal 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { name: 'Omepak 20mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { name: 'Pepzol 30mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'قبل الفطار بنصف ساعة' },
  { name: 'Famotin 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: 'أسبوعين', instructions: 'قبل النوم' },
  { name: 'Gaviscon Advance', form: 'Suspension', concentration: '', dose: '10 سم', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'بعد الأكل بنصف ساعة وقبل النوم' },
  { name: 'Mucogel', form: 'Suspension', concentration: '', dose: '10 سم', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'بعد الأكل بنصف ساعة' },
  { name: 'Motilium 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوع', instructions: 'قبل الأكل بربع ساعة' },
  { name: 'Ganaton 50mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل بربع ساعة' },
  { name: 'Primperan 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'عند اللزوم للقيء والغثيان', duration: '5 أيام', instructions: 'قبل الأكل بربع ساعة' },
  { name: 'Zofran 8mg', form: 'ODT', concentration: '', dose: 'قرص واحد يذوب بالفم', frequency: 'عند اللزوم للقيء', duration: '3 أيام', instructions: 'يوضع على اللسان بدون ماء' },
  { name: 'Danset 8mg', form: 'Ampoule', concentration: '', dose: 'حقنة واحدة', frequency: 'عند اللزوم للقيء الشديد', duration: '3 أيام', instructions: 'عضل أو وريد ببطء' },
  { name: 'Gast-Reg 200mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل بربع ساعة' },
  { name: 'Coloverin D', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل بربع ساعة' },
  { name: 'Colona', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل بربع ساعة' },
  { name: 'Duspatalin Retard 200mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'مرتين في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل بعشرين دقيقة' },
  { name: 'Spasmomen 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل بنصف ساعة' },
  { name: 'Buscopan 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'عند اللزوم للمغص', duration: '5 أيام', instructions: 'بعد الأكل أو عند اللزوم' },
  { name: 'Visceralgine', form: 'Ampoule', concentration: '', dose: 'حقنة واحدة', frequency: 'عند اللزوم للمغص الشديد', duration: '3 أيام', instructions: 'عضل أو وريد ببطء' },
  { name: 'Antinal 200mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: '4 مرات في اليوم', duration: '5 أيام', instructions: 'مع الإكثار من السوائل' },
  { name: 'Nanazoxid 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'كل 12 ساعة', duration: '3 أيام', instructions: 'بعد الأكل' },
  { name: 'Flagyl 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: '7 أيام', instructions: 'بعد الأكل مباشرة' },
  { name: 'Amrizole 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: '7 أيام', instructions: 'بعد الأكل مباشرة' },
  { name: 'Imodium 2mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'بعد كل إسهال بحد أقصى 4 يومياً', duration: '3 أيام', instructions: 'يُوقف فور تحسن الإسهال' },
  { name: 'Smecta', form: 'Sachet', concentration: '', dose: 'كيس واحد في نصف كوب ماء', frequency: '3 مرات في اليوم', duration: '5 أيام', instructions: 'بين الوجبات' },
  { name: 'Eucarbon', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'بعد الأكل مع كوب ماء' },
  { name: 'Disflatyl 40mg', form: 'Chewable Tablet', concentration: '', dose: 'قرص للمضغ', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'بعد الأكل وقبل النوم' },
  { name: 'Duphalac', form: 'Oral Solution', concentration: '', dose: '15 سم', frequency: 'مرتين في اليوم', duration: 'أسبوعين', instructions: 'بعد الفطار أو قبل النوم مع كوب ماء' },
  { name: 'Minalax', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: '5 أيام', instructions: 'قبل النوم للإمساك' },
  { name: 'Agiolax', form: 'Granules', concentration: '', dose: 'ملعقة كبيرة تُبلع مع كوب ماء', frequency: 'مرة واحدة مساءً', duration: 'أسبوعين', instructions: 'لا يُمضغ وتُشرب كمية كافية من الماء' },
  { name: 'Digestin', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'وسط الأكل' },
  { name: 'Legalon 140mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: '3 مرات في اليوم', duration: 'شهر', instructions: 'بعد الأكل' },
  { name: 'Hepaticum', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: '3 مرات في اليوم', duration: 'شهر', instructions: 'بعد الأكل' },
  { name: 'Ursofalk 250mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: '3 مرات في اليوم', duration: 'شهر', instructions: 'بعد الأكل مع كوب ماء' },

  // ─── 2. السكر والغدد الصماء ───────────────────────────────────────────────
  { name: 'Glucophage 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'وسط أو بعد الأكل مباشرة' },
  { name: 'Glucophage 1000mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'بعد الأكل مباشرة' },
  { name: 'Glucophage XR 1000mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: '', instructions: 'بعد العشاء مباشرة ولا يُكسر' },
  { name: 'Cidophage 850mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'بعد الأكل مباشرة' },
  { name: 'Amaryl 2mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'قبل وجبة الإفطار مباشرة' },
  { name: 'Amaryl 3mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'قبل وجبة الإفطار مباشرة' },
  { name: 'Amaryl 4mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'قبل وجبة الإفطار مباشرة' },
  { name: 'Diamicron MR 60mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'مع وجبة الإفطار' },
  { name: 'Janumet 50/1000mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'مع وجبتي الإفطار والعشاء' },
  { name: 'Galvus Met 50/1000mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'مع وجبتي الإفطار والعشاء' },
  { name: 'Gliptus Plus 50/1000mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'مع الأكل' },
  { name: 'Forxiga 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'مع الإكثار من شرب الماء' },
  { name: 'Jardiance 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'مع الإكثار من شرب الماء' },
  { name: 'Jardiance 25mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'مع الإكثار من شرب الماء' },
  { name: 'Mellitofix 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'مع الإكثار من شرب الماء' },
  { name: 'Lantus SoloStar 100 IU/ml', form: 'Injection', concentration: '', dose: 'حسب الجرعة المحددة بالوحدات تحت الجلد', frequency: 'مرة واحدة ليلاً', duration: '', instructions: 'في نفس الموعد يومياً مع تغيير موضع الحقن' },
  { name: 'Mixtard 30 (100 IU/ml)', form: 'Injection', concentration: '', dose: 'حسب الوحدات المحددة تحت الجلد', frequency: 'مرتين يومياً قبل الفطار والعشاء بنصف ساعة', duration: '', instructions: 'يُحفظ في باب الثلاجة ولا يُجمد' },
  { name: 'Eltroxin 50mcg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'على معدة فارغة قبل الفطار بـ 45 دقيقة' },
  { name: 'Eltroxin 100mcg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'على معدة فارغة قبل الفطار بـ 45 دقيقة' },

  // ─── 3. ضغط الدم والقلب والدهون والسيولة ─────────────────────────────────
  { name: 'Concor 2.5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'بانتظام في نفس الموعد يومياً' },
  { name: 'Concor 5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'بانتظام في نفس الموعد يومياً' },
  { name: 'Concor Plus 5/12.5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'صباحاً بانتظام' },
  { name: 'Norvasc 5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'في نفس الموعد يومياً' },
  { name: 'Alkapress 5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'في نفس الموعد يومياً' },
  { name: 'Exforge 5/160mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'في نفس الموعد يومياً' },
  { name: 'Exforge 10/160mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'في نفس الموعد يومياً' },
  { name: 'Exforge HCT 10/160/12.5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'صباحاً بانتظام' },
  { name: 'Tareg 160mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'في نفس الموعد يومياً' },
  { name: 'Co-Tareg 160/12.5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'صباحاً بانتظام' },
  { name: 'Coversyl 5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'قبل وجبة الإفطار' },
  { name: 'Tritace 5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'في نفس الموعد يومياً' },
  { name: 'Zestril 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'في نفس الموعد يومياً' },
  { name: 'Aldomet 250mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: '', instructions: 'بانتظام حسب قياس الضغط' },
  { name: 'Lasix 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'صباحاً لتجنب إدرار البول ليلاً' },
  { name: 'Natrilix SR 1.5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: '', instructions: 'صباحاً مع كوب ماء' },
  { name: 'Dinitra 5mg', form: 'Sublingual Tablet', concentration: '', dose: 'قرص تحت اللسان', frequency: 'عند اللزوم', duration: '', instructions: 'تحت اللسان عند ألم الصدر أو ارتفاع الضغط الطارئ' },
  { name: 'Lipitor 20mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: '', instructions: 'مساءً قبل النوم' },
  { name: 'Ator 20mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: '', instructions: 'مساءً قبل النوم' },
  { name: 'Ator 40mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: '', instructions: 'مساءً قبل النوم' },
  { name: 'Crestor 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: '', instructions: 'مساءً يومياً' },
  { name: 'Crestor 20mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: '', instructions: 'مساءً يومياً' },
  { name: 'Aspocid 75mg', form: 'Chewable Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'بعد وجبة الغداء' },
  { name: 'Jusprin 81mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'بعد وجبة الغداء' },
  { name: 'Plavix 75mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'بعد الأكل في نفس الموعد' },
  { name: 'Xarelto 20mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '', instructions: 'مع وجبة الغداء أو العشاء' },
  { name: 'Eliquis 5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'كل 12 ساعة', duration: '', instructions: 'في موعدين ثابتين يومياً' },

  // ─── 4. الجهاز التنفسي والحساسية ─────────────────────────────────────────
  { name: 'Ventolin 100mcg', form: 'Inhaler', concentration: '', dose: 'بختين', frequency: 'عند اللزوم لضيق التنفس', duration: '', instructions: 'رج البخاخ جيداً قبل الاستخدام' },
  { name: 'Symbicort Turbuhaler 160/4.5mcg', form: 'Inhaler', concentration: '', dose: 'بخة واحدة', frequency: 'مرتين في اليوم', duration: 'شهر', instructions: 'المضمضة بالماء جيداً وبصقه بعد الاستنشاق' },
  { name: 'Seretide Diskus 250mcg', form: 'Inhaler', concentration: '', dose: 'بخة واحدة', frequency: 'مرتين في اليوم', duration: 'شهر', instructions: 'المضمضة بالماء جيداً وبصقه بعد الاستنشاق' },
  { name: 'Singulair 10mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: 'شهر', instructions: 'قبل النوم' },
  { name: 'Telfast 180mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة مساءً', duration: 'أسبوعين', instructions: 'قبل النوم' },
  { name: 'Mucosolvan 30mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'أسبوع', instructions: 'بعد الأكل مع شرب ماء كثير' },
  { name: 'Acetylcysteine 600mg', form: 'Sachet', concentration: '', dose: 'كيس واحد في نصف كوب ماء', frequency: 'مرة واحدة في اليوم', duration: 'أسبوع', instructions: 'بعد الفطار' },
  { name: 'Bronchicum Elixir', form: 'Syrup', concentration: '', dose: '5 سم', frequency: '3 مرات في اليوم', duration: 'أسبوع', instructions: 'بعد الأكل' },
  { name: 'Pulmicort 0.5mg', form: 'Nebulizer Solution', concentration: '', dose: 'أمبول واحد بجهاز الاستنشاق', frequency: 'مرتين في اليوم', duration: 'أسبوع', instructions: 'تنظيف الوجه والفم بعد الجلسة' },
  { name: 'Farcolin', form: 'Nebulizer Solution', concentration: '', dose: '1 سم + 2 سم محلول ملح بجهاز الاستنشاق', frequency: 'كل 8 ساعات وعند اللزوم', duration: '5 أيام', instructions: 'جلسة استنشاق' },

  // ─── 5. المضادات الحيوية ومضادات العدوى ──────────────────────────────────
  { name: 'Augmentin 1gm', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'كل 12 ساعة', duration: '7 أيام', instructions: 'في بداية الأكل' },
  { name: 'Hibiotic 1gm', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'كل 12 ساعة', duration: '7 أيام', instructions: 'في بداية الأكل' },
  { name: 'Zithromax 500mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'مرة واحدة في اليوم', duration: '3 أيام', instructions: 'في نفس الموعد يومياً' },
  { name: 'Tavanic 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: '7 أيام', instructions: 'مع كوب ماء كبير وبعيداً عن الألبان والحديد' },
  { name: 'Ciprobay 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'كل 12 ساعة', duration: '7 أيام', instructions: 'مع شرب ماء كثير' },
  { name: 'Cefotax 1gm', form: 'Vial', concentration: '', dose: 'حقنة واحدة', frequency: 'كل 12 ساعة', duration: '5 أيام', instructions: 'عضل أو وريد بعد عمل اختبار حساسية' },
  { name: 'Ceftriaxone 1gm', form: 'Vial', concentration: '', dose: 'حقنة واحدة', frequency: 'مرة واحدة في اليوم', duration: '5 أيام', instructions: 'عضل أو وريد بعد عمل اختبار حساسية' },
  { name: 'Vibramycin 100mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'كل 12 ساعة', duration: '7 أيام', instructions: 'مع كوب ماء كبير وعدم الاستلقاء لمدة نصف ساعة' },

  // ─── 6. المسكنات والمفاصل والنقرس والتهاب الأعصاب والفيتامينات ──────────────
  { name: 'Panadol Extra 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'كل 8 ساعات عند اللزوم', duration: '5 أيام', instructions: 'آمن لمرضى الضغط والمعدة بجرعة معتدلة' },
  { name: 'Abimol Extra 500mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'كل 8 ساعات عند اللزوم', duration: '5 أيام', instructions: 'بعد الأكل' },
  { name: 'Cataflam 50mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'عند اللزوم بعد الأكل', duration: '5 أيام', instructions: 'ممنوع لمرضى قرحة المعدة وقصور الكلى' },
  { name: 'Brufen 400mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: '5 أيام', instructions: 'بعد الأكل' },
  { name: 'Celebrex 200mg', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'مرتين في اليوم', duration: 'أسبوع', instructions: 'بعد الأكل' },
  { name: 'Voltaren 75mg', form: 'Ampoule', concentration: '', dose: 'حقنة واحدة', frequency: 'عند اللزوم للألم الشديد', duration: '3 أيام', instructions: 'عضل عميق (ممنوع لمرضى الكلى)' },
  { name: 'Dimra', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: '5 أيام', instructions: 'بعد الأكل' },
  { name: 'Myolgin', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: '3 مرات في اليوم', duration: '5 أيام', instructions: 'بعد الأكل' },
  { name: 'Zyloric 100mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد الأكل مع شرب ماء كثير' },
  { name: 'Zyloric 300mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد الأكل مع شرب ماء كثير' },
  { name: 'No-Uric 300mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد الأكل مع شرب ماء كثير' },
  { name: 'Feburic 80mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بانتظام يومياً' },
  { name: 'Colchicine 0.5mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرتين في اليوم', duration: 'أسبوع', instructions: 'بعد الأكل' },
  { name: 'Milga', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: '3 مرات في اليوم', duration: 'شهر', instructions: 'بعد الأكل' },
  { name: 'Milga Advance', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد وجبة الغداء' },
  { name: 'Neurobion', form: 'Ampoule', concentration: '', dose: 'حقنة واحدة', frequency: 'كل 3 أيام', duration: 'أسبوعين', instructions: 'عضل عميق' },
  { name: 'Thiotacid 600mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: 'شهر', instructions: 'على معدة فارغة قبل الفطار بنصف ساعة' },
  { name: 'Osteocare', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد وجبة الغداء' },
  { name: 'Vidrop', form: 'Oral Drops', concentration: '', dose: '10 نقط بالفم', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد وجبة دسمة' },
  { name: 'Feroglobin', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: 'مرة واحدة في اليوم', duration: 'شهر', instructions: 'بعد وجبة الغداء (بعيداً عن الشاي والقهوة بساعتين)' },

  // ─── 7. المسالك البولية والأملاح والكورتيزون ──────────────────────────────
  { name: 'Urivin', form: 'Sachet', concentration: '', dose: 'كيس واحد في نصف كوب ماء', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل' },
  { name: 'Epi-Mag', form: 'Sachet', concentration: '', dose: 'كيس واحد في نصف كوب ماء', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'بعد الأكل' },
  { name: 'Uricol', form: 'Sachet', concentration: '', dose: 'كيس واحد في نصف كوب ماء', frequency: '3 مرات في اليوم', duration: 'أسبوع', instructions: 'بعد الأكل' },
  { name: 'Rowatinex', form: 'Capsule', concentration: '', dose: '1 كبسولة', frequency: '3 مرات في اليوم', duration: 'أسبوعين', instructions: 'قبل الأكل مع شرب ماء كثير' },
  { name: 'Monuril 3gm', form: 'Sachet', concentration: '', dose: 'كيس واحد في نصف كوب ماء', frequency: 'جرعة واحدة ليلاً', duration: 'يوم واحد', instructions: 'قبل النوم بعد تفريغ المثانة وبعد الأكل بساعتين' },
  { name: 'Predsol 20mg', form: 'Tablet', concentration: '', dose: 'قرص واحد', frequency: 'مرة واحدة صباحاً', duration: 'أسبوع', instructions: 'بعد الفطار مباشرة' },
];
