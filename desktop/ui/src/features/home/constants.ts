import {
  ClinicFacility,
  HeroStat,
  NavLinkItem,
  PatientReview,
  ServiceItem,
  TimelineMilestone,
} from './types';

/**
 * الموقع الرسمي للشركة المطورة لمنظومة نَفَس (Vyro Software)
 */
export const COMPANY_WEBSITE_URL = 'https://www.vyro.software/en';

/**
 * رسالة التنبيه عند طلب التجربة المباشرة للنظام
 */
export const TRY_DEMO_TOAST_MESSAGE = {
  ar: 'تواصل مع فريق تطوير Vyro Software لتجربة المنظومة ومعرفة كل التفاصيل: https://www.vyro.software/en',
  en: 'Contact the Vyro Software development team to try the system and learn all the details: https://www.vyro.software/en',
} as const;

/**
 * رقم واتساب العيادة المخصص للحجز والاستفسارات
 */
export const CLINIC_WHATSAPP_NUMBER = '201050792622';

/**
 * دالة لإنشاء رابط الواتساب المباشر مع رسالة مسبقة تدعم اللغتين
 */
export const getWhatsAppUrl = (message?: string, locale: string = 'ar'): string => {
  const defaultMsg =
    locale === 'en'
      ? 'Hello Dr. Amr, I would like to book an appointment at the Internal Medicine & Nephrology clinic.'
      : 'مرحباً د. عمرو، أود حجز موعد كشف في عيادة الباطنة العامة وأمراض الكلى.';
  const text = message ? encodeURIComponent(message) : encodeURIComponent(defaultMsg);
  return `https://wa.me/${CLINIC_WHATSAPP_NUMBER}?text=${text}`;
};

/**
 * روابط شريط التنقل العلوي
 */
export const NAV_LINKS: NavLinkItem[] = [
  { label: 'الرئيسية', href: '#hero' },
  { label: 'نبذة', href: '#about' },
  { label: 'المؤهلات', href: '#qualifications' },
  { label: 'الخدمات', href: '#services' },
  { label: 'العيادة', href: '#clinic' },
  { label: 'آراء المرضى', href: '#reviews' },
];

export const NAV_LINKS_EN: NavLinkItem[] = [
  { label: 'Home', href: '#hero' },
  { label: 'About', href: '#about' },
  { label: 'Qualifications', href: '#qualifications' },
  { label: 'Services', href: '#services' },
  { label: 'Clinic', href: '#clinic' },
  { label: 'Patient Reviews', href: '#reviews' },
];

export const getNavLinks = (isAr: boolean): NavLinkItem[] =>
  isAr ? NAV_LINKS : NAV_LINKS_EN;

/**
 * مميزات سريعة في شاشة الهيرو
 */
export const HERO_STATS: HeroStat[] = [
  {
    title: 'أمراض الكلى',
    subtitle: 'القصور الكلوي والزلال',
  },
  {
    title: 'الباطنة العامة',
    subtitle: 'الضغط والسكري والغدد',
  },
  {
    title: 'سونار دقيق',
    subtitle: 'للبطن والحوض والكليتين',
  },
];

export const HERO_STATS_EN: HeroStat[] = [
  {
    title: 'Nephrology',
    subtitle: 'CKD, Dialysis & Kidney Care',
  },
  {
    title: 'Internal Medicine',
    subtitle: 'Hypertension, Diabetes & GI',
  },
  {
    title: 'Ultrasound',
    subtitle: 'Abdominal & Renal Sonar',
  },
];

export const getHeroStats = (isAr: boolean): HeroStat[] =>
  isAr ? HERO_STATS : HERO_STATS_EN;

/**
 * قائمة الخدمات الطبية التسع بنفس الترتيب والألوان والتصميم
 */
export const SERVICES_LIST: ServiceItem[] = [
  {
    id: 's-01',
    number: '01',
    title: 'تشخيص وعلاج أمراض الكلى',
    description: 'متابعة القصور الكلوي المزمن والحاد والحفاظ على كفاءة الكلى.',
    theme: 'white',
    badgeColor: 'blue',
    linkColor: 'blue',
  },
  {
    id: 's-02',
    number: '02',
    title: 'متابعة الضغط والسكري',
    description: 'ضبط ضغط الدم ومعدلات السكر التراكمي وحماية الكلى من المضاعفات.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-03',
    number: '03',
    title: 'سونار البطن والكليتين',
    description: 'فحص دقيق بالموجات فوق الصوتية لحجم الكلى والحصوات والكبد.',
    theme: 'white',
    badgeColor: 'navy',
    linkColor: 'blue',
  },
  {
    id: 's-04',
    number: '04',
    title: 'علاج أملاح وحصوات الكلى',
    description: 'تفتيت الأملاح والوقاية من تكرار الحصوات والتهابات المسالك.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-05',
    number: '05',
    title: 'متابعة مرضى الغسيل والزراعة',
    description: 'رعاية شاملة لمرضى الغسيل الكلوي ومراقبة الوصلة الوعائية والزراعة.',
    theme: 'white',
    badgeColor: 'blue',
    linkColor: 'blue',
  },
  {
    id: 's-06',
    number: '06',
    title: 'أمراض الباطنة والجهاز الهضمي',
    description: 'علاج مشاكل المعدة والقولون والكبد الدهني واضطرابات التمثيل الغذائي.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-07',
    number: '07',
    title: 'علاج أنيميا الكلى والأملاح',
    description: 'توازن أملاح الجسم (البوتاسيوم والكالسيوم والفوسفور) وعلاج الأنيميا.',
    theme: 'white',
    badgeColor: 'navy',
    linkColor: 'blue',
  },
  {
    id: 's-08',
    number: '08',
    title: 'متابعة الزلال الكلوي',
    description: 'تقييم وعلاج الزلال في البول والمتلازمة الكلوية بأحدث البروتوكولات.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-09',
    number: '09',
    title: 'الكشف الدوري الشامل',
    description: 'فحص شامل للتحاليل والوظائف الحيوية والاكتشاف المبكر للأمراض المزمنة.',
    theme: 'white',
    badgeColor: 'blue',
    linkColor: 'blue',
  },
];

export const SERVICES_LIST_EN: ServiceItem[] = [
  {
    id: 's-01',
    number: '01',
    title: 'Kidney Disease Care',
    description: 'Comprehensive management of acute and chronic kidney disease to preserve renal function.',
    theme: 'white',
    badgeColor: 'blue',
    linkColor: 'blue',
  },
  {
    id: 's-02',
    number: '02',
    title: 'Hypertension & Diabetes',
    description: 'Tight blood pressure and glycemic control to prevent diabetic nephropathy.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-03',
    number: '03',
    title: 'Abdominal & Renal Ultrasound',
    description: 'High-precision ultrasound imaging of kidneys, urinary tract, liver, and bladder.',
    theme: 'white',
    badgeColor: 'navy',
    linkColor: 'blue',
  },
  {
    id: 's-04',
    number: '04',
    title: 'Kidney Stones & UTI Care',
    description: 'Medical management and prevention of recurrent renal stones and urinary infections.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-05',
    number: '05',
    title: 'Dialysis & Transplant Care',
    description: 'Dedicated follow-up for hemodialysis, peritoneal dialysis, and kidney transplant patients.',
    theme: 'white',
    badgeColor: 'blue',
    linkColor: 'blue',
  },
  {
    id: 's-06',
    number: '06',
    title: 'Internal Medicine & GI',
    description: 'Diagnosis and treatment of gastritis, IBS, fatty liver, and metabolic disorders.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-07',
    number: '07',
    title: 'Renal Anemia & Electrolytes',
    description: 'Targeted correction of potassium, calcium, phosphate, and CKD-related anemia.',
    theme: 'white',
    badgeColor: 'navy',
    linkColor: 'blue',
  },
  {
    id: 's-08',
    number: '08',
    title: 'Proteinuria & Nephrotic Care',
    description: 'Evidence-based management of albuminuria and glomerular disorders.',
    theme: 'navy',
    badgeColor: 'yellow',
    linkColor: 'yellow',
  },
  {
    id: 's-09',
    number: '09',
    title: 'Comprehensive Checkup',
    description: 'Periodic laboratory and clinical screening for early chronic disease detection.',
    theme: 'white',
    badgeColor: 'blue',
    linkColor: 'blue',
  },
];

export const getServicesList = (isAr: boolean): ServiceItem[] =>
  isAr ? SERVICES_LIST : SERVICES_LIST_EN;

/**
 * المحطات التعليمية والمهنية للطبيب
 */
export const TIMELINE_MILESTONES: TimelineMilestone[] = [
  {
    id: 'm-1',
    year: '[السنة]',
    degree: '[بكالوريوس الطب والجراحة]',
    institution: '[الجامعة]',
  },
  {
    id: 'm-2',
    year: '[السنة]',
    degree: '[الماجستير / الدبلوم]',
    institution: '[الجهة]',
  },
  {
    id: 'm-3',
    year: '[السنة]',
    degree: '[الدكتوراه / الزمالة]',
    institution: '[الجهة]',
  },
  {
    id: 'm-4',
    year: '[السنة — الحاضر]',
    degree: '[الوظيفة الحالية]',
    institution: '[المستشفى / العيادة]',
    isCurrent: true,
  },
];

export const TIMELINE_MILESTONES_EN: TimelineMilestone[] = [
  {
    id: 'm-1',
    year: '[Year]',
    degree: '[Bachelor of Medicine & Surgery (MBBCh)]',
    institution: '[University]',
  },
  {
    id: 'm-2',
    year: '[Year]',
    degree: "[Master's Degree / Diploma]",
    institution: '[Institution]',
  },
  {
    id: 'm-3',
    year: '[Year]',
    degree: '[Doctorate / Fellowship]',
    institution: '[Authority]',
  },
  {
    id: 'm-4',
    year: '[Year — Present]',
    degree: '[Current Position]',
    institution: '[Hospital / Clinic]',
    isCurrent: true,
  },
];

export const getTimelineMilestones = (isAr: boolean): TimelineMilestone[] =>
  isAr ? TIMELINE_MILESTONES : TIMELINE_MILESTONES_EN;

/**
 * أقسام ومرافق العيادة
 */
export const CLINIC_FACILITIES: ClinicFacility[] = [
  {
    id: 'c-main',
    title: '[صورة الواجهة / الاستقبال]',
    isFeatured: true,
  },
  {
    id: 'c-checkup',
    title: '[غرفة الكشف]',
  },
  {
    id: 'c-devices',
    title: '[الأجهزة]',
  },
  {
    id: 'c-endoscopy',
    title: '[وحدة السونار]',
  },
  {
    id: 'c-waiting',
    title: '[صالة الانتظار]',
  },
];

export const CLINIC_FACILITIES_EN: ClinicFacility[] = [
  {
    id: 'c-main',
    title: '[Reception & Front Desk Photo]',
    isFeatured: true,
  },
  {
    id: 'c-checkup',
    title: '[Examination Room]',
  },
  {
    id: 'c-devices',
    title: '[Medical Devices]',
  },
  {
    id: 'c-endoscopy',
    title: '[Ultrasound Unit]',
  },
  {
    id: 'c-waiting',
    title: '[Waiting Lounge]',
  },
];

export const getClinicFacilities = (isAr: boolean): ClinicFacility[] =>
  isAr ? CLINIC_FACILITIES : CLINIC_FACILITIES_EN;

/**
 * آراء المرضى وتقييماتهم
 */
export const PATIENT_REVIEWS: PatientReview[] = [
  {
    id: 'r-1',
    accent: 'yellow',
    rating: 5,
    text: '[اكتب هنا رأي المريض كما كتبه]',
    patientName: '[اسم المريض]',
  },
  {
    id: 'r-2',
    accent: 'blue',
    rating: 5,
    text: '[اكتب هنا رأي المريض كما كتبه]',
    patientName: '[اسم المريض]',
  },
  {
    id: 'r-3',
    accent: 'navy',
    rating: 5,
    text: '[اكتب هنا رأي المريض كما كتبه]',
    patientName: '[اسم المريض]',
  },
];

export const PATIENT_REVIEWS_EN: PatientReview[] = [
  {
    id: 'r-1',
    accent: 'yellow',
    rating: 5,
    text: '[Patient review statement as written]',
    patientName: '[Patient Name]',
  },
  {
    id: 'r-2',
    accent: 'blue',
    rating: 5,
    text: '[Patient review statement as written]',
    patientName: '[Patient Name]',
  },
  {
    id: 'r-3',
    accent: 'navy',
    rating: 5,
    text: '[Patient review statement as written]',
    patientName: '[Patient Name]',
  },
];

export const getPatientReviews = (isAr: boolean): PatientReview[] =>
  isAr ? PATIENT_REVIEWS : PATIENT_REVIEWS_EN;

