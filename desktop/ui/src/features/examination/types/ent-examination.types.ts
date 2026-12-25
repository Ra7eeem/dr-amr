export interface DrawingSnapshot {
  id: string;
  date: string;
  drawing: string;
  label?: string;
  notes?: string;
}

export interface EntEarSide {
  swelling?: string;
  tenderness?: string;
  discharge?: string;
  rinne?: '+ve' | '-ve' | string;
  fistula?: string;
  deformity?: string;
  battleSign?: string;
  facialPalsy?: string;
  others?: string;
}

export interface EntEarExam {
  rt: EntEarSide;
  lt: EntEarSide;
  weber?: 'Centralized' | 'Lateralized Rt' | 'Lateralized Lt' | string;
  drawing?: string; // Base64 transparent drawing layer by the doctor
  drawingHistory?: DrawingSnapshot[]; // أرشيف تاريخ الرسومات السابقة للمريض
  vestibular: {
    rombergTest?: string;
    dexahallpike?: string;
    highSteppage?: string;
    headShaking?: string;
    headThrust?: string;
    caloricTest?: string;
    others?: string;
  };
}

export interface EntNoseSide {
  septum?: string;
  infTurbinate?: string;
  bleeders?: string;
  discharge?: string;
  polypsGrade?: 'Grade I' | 'Grade II' | 'Grade III' | 'Grade IV' | string;
  mass?: string;
  eye?: string;
  nasopharynx?: string;
  edema?: string;
}

export interface EntNoseExam {
  rt: EntNoseSide;
  lt: EntNoseSide;
  deformity?: string;
  drawing?: string; // Base64 transparent drawing layer by the doctor
  drawingHistory?: DrawingSnapshot[];
}

export interface EntOropharynxExam {
  mallampati?: 'Class I' | 'Class II' | 'Class III' | 'Class IV' | string;
  drawing?: string; // Base64 drawing layer
  drawingHistory?: DrawingSnapshot[];
  tonsils?: string;
  adenoid?: string;
  softPalate?: string;
  uvula?: string;
  tongue?: string;
  sublingualArea?: string;
  buccalMucosa?: string;
  signsOfReflux?: string;
}

export interface EntLarynxExam {
  lymphNode?: string;
  swelling?: string;
  mouresSign?: string;
  thyroid?: string;
  parotid?: string;
  submandibular?: string;
  indirectLaryngoscope?: string;
  others?: string;
  drawing?: string; // Base64 transparent drawing layer by the doctor
  drawingHistory?: DrawingSnapshot[];
}

export interface InvestigationItem {
  id: string;
  name: string;
  revealed?: string;
  orderId?: string;
  date?: string;
  requestedDate?: string;
  requestedVisitNumber?: number;
  attachments?: RadiologyAttachment[];
}

export interface EntInvestigations {
  present?: string;
  presentRevealed?: string;
  need?: string;
  needRevealed?: string;
  presentList?: InvestigationItem[];
  needList?: InvestigationItem[];
}

export interface AdditionalVisit {
  id: string;
  visitNumber: number;
  label?: string;
  date?: string;
  notes?: string;
}

export interface DatedClinicalEntry {
  id: string;
  recordedDate: string;
  recordedTime?: string;
  kind: 'vitals_only' | 'labs_only' | 'labs_vitals' | 'full_visit_snapshot';
  label?: string;
  vitals?: InternalMedVitals;
  labs?: NephrologyLabsData;
  complaint?: string;
  historyOfPresentIllness?: string;
  clinicalExamSummary?: string;
  bodyExam?: {
    head?: string;
    chest?: string;
    abdomen?: string;
    arms?: string;
    legs?: string;
    kidneysNotes?: string;
    markedKidneys?: { rt?: boolean; lt?: boolean };
    bodyDrawing?: string;
  };
  ultrasoundSummary?: string;
  rtKidneySummary?: string;
  ltKidneySummary?: string;
  radiologyOrders?: RadiologyOrderItem[];
  radiologyResults?: RadiologyResultItem[];
  investigations?: EntInvestigations;
  diagnosis?: string;
  treatmentNotes?: string;
  followUpDate?: string;
  sonarMedia?: SonarMediaAttachment[];
}

export interface PrescriptionMedicine {
  id: string;
  drugName: string;
  form?: string;
  concentration?: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export interface EntExaminationData {
  // 1. Demographics & Header
  fileNo?: string;
  date?: string;
  residence?: string;
  maritalStatus?: string;
  work?: string;
  habits?: string;
  smokingIndex?: string;

  // 2. Complaint & Illness History
  nb?: string;
  nbAutoSnapshot?: string;
  complaint?: string;
  historyOfPresentIllness?: string;

  // 3. Past & Family History
  medicalProblems?: string;
  drugs?: string;
  previousOperationsNotRelated?: string;
  previousOperationsRelated?: string;
  familyHistory?: string;

  // 4. Ear Examination & Vestibular
  ear: EntEarExam;

  // 5. Nose Examination
  nose: EntNoseExam;

  // 6. Oropharynx Examination
  oropharynx: EntOropharynxExam;

  // 7. Larynx, Head & Neck Examination
  larynx: EntLarynxExam;

  // 8. Investigations
  investigations: EntInvestigations;

  // 9. Treatment & Prescription
  prescriptionItems: PrescriptionMedicine[];
  treatmentNotes?: string;

  // 10. Diagnosis & Surgical Plan & Follow up
  diagnosis?: string;
  followUpDate?: string;
  operationNeeded?: string;
  operativeData?: string;
  secondVisitNotes?: string;
  thirdVisitNotes?: string;
  additionalVisits?: AdditionalVisit[];

  // 11. Internal Medicine & Nephrology Extension (Dr. Amr Specialty Sheet)
  internalMed?: InternalMedNephrologyExam;
  sonarMedia?: SonarMediaAttachment[];

  // 12. تتبع الحالة الحالية والبيانات المضافة بالتاريخ في نفس الصفحة
  activeEntryDate?: string;
  activeEntryMode?: 'current_visit' | 'added_now';
  datedEntries?: DatedClinicalEntry[];
}

export interface SonarMediaAttachment {
  id: string;
  fileName: string;
  originalFileName?: string;
  url: string;
  mimeType: string;
  kind: 'video' | 'image';
  fileSize?: number;
  visitDate?: string;
  capturedAt: string;
  label?: string;
  notes?: string;
}

export interface InternalMedVitals {
  bpSystolic?: string;
  bpDiastolic?: string;
  standingBp?: string;
  heartRate?: string;
  respRate?: string;
  temperature?: string;
  spo2?: string;
  rbs?: string;
  weightKg?: string;
  heightCm?: string;
  dryWeightKg?: string;
  urineOutput24h?: string;
}

export interface RenalRiskHistory {
  selectedSymptoms?: string[];
  dm?: boolean;
  dmDuration?: string;
  htn?: boolean;
  htnDuration?: string;
  ckd?: boolean;
  ckdDuration?: string;
  ihdOrHf?: boolean;
  cldOrHepatitis?: boolean;
  stonesOrUti?: boolean;
  autoimmune?: boolean;
  nephrotoxins?: string; // NSAIDs, contrast, herbal, aminoglycosides
  allergies?: string;
  dialysisStatus?: 'none' | 'conservative' | 'hd' | 'pd' | 'transplant';
  dialysisSessionsPerWeek?: string;
  vascularAccess?: string; // e.g., Lt Radiocephalic AVF, Permcath
  transplantYear?: string;
}

export interface SystemicExamData {
  clinicalExamSummary?: string;
  generalAppearance?: string;
  head?: string;
  arms?: string;
  legs?: string;
  kidneysNotes?: string;
  markedKidneys?: {
    rt?: boolean;
    lt?: boolean;
  };
  bodyDrawing?: string;
  bodyDrawingHistory?: DrawingSnapshot[];
  pallor?: boolean;
  jaundice?: boolean;
  cyanosis?: boolean;
  puffiness?: boolean;
  edemaGrade?: 'None' | '+1' | '+2' | '+3' | '+4';
  jvp?: 'Normal' | 'Raised';
  lymphNodes?: string;
  cvs?: string;
  chest?: string;
  abdomen?: string;
  liver?: string;
  spleen?: string;
  ascites?: 'None' | 'Mild' | 'Moderate' | 'Marked';
  renalAngleTenderness?: 'None' | 'Right' | 'Left' | 'Bilateral';
  avfExam?: string;
  cnsAndFoot?: string;
}

export type UrineCultureResult = '' | 'negative' | 'positive';

export type AntibioticSensitivityStatus = 'S' | 'I' | 'R';

export interface UrineCultureSensitivityItem {
  id: string;
  antibiotic: string;
  status: AntibioticSensitivityStatus;
}

export interface UrineCultureData {
  id?: string;
  testDate?: string;
  result?: UrineCultureResult;
  organism?: string;
  colonyCount?: string;
  sensitivities?: UrineCultureSensitivityItem[];
  notes?: string;
}

export interface NephrologyLabsData {
  labDate?: string;
  creatinine?: string;
  urea?: string;
  creatinineClearance?: string;
  na?: string;
  k?: string;
  ca?: string;
  po4?: string;
  uricAcid?: string;
  ph?: string;
  pco2?: string;
  hco3?: string;
  pth?: string;
  vitD?: string;
  hb?: string;
  wbc?: string;
  platelets?: string;
  esr?: string;
  ferritin?: string;
  tsat?: string;
  bloodSugar?: string;
  fbs?: string;
  ppbs?: string;
  hba1c?: string;
  alt?: string;
  ast?: string;
  totalProtein?: string;
  albumin?: string;
  bilirubin?: string;
  inr?: string;
  cholesterol?: string;
  ldl?: string;
  hdl?: string;
  tg?: string;
  urineProtein?: string;
  urineRbc?: string;
  urinePus?: string;
  urineCasts?: string;
  urineCrystals?: string;
  acr?: string;
  protein24h?: string;
  urineCulture?: UrineCultureData;
  urineCultures?: UrineCultureData[];
}

export interface KidneyUltrasoundSide {
  sizeCm?: string;
  corticalThickness?: string;
  echogenicity?: 'Grade 0 (Normal)' | 'Grade I' | 'Grade II' | 'Grade III';
  cmd?: 'Preserved' | 'Poor' | 'Lost';
  hydronephrosis?: 'None' | 'Mild (G1)' | 'Moderate (G2)' | 'Marked (G3-4)';
  stonesOrCysts?: string;
  summary?: string;
}

export interface UltrasoundReportData {
  examDate?: string;
  rtKidney?: KidneyUltrasoundSide;
  ltKidney?: KidneyUltrasoundSide;
  bladder?: string;
  pvrMl?: string;
  prostate?: string;
  liver?: string;
  fattyLiverGrade?: 'Normal' | 'Grade I' | 'Grade II' | 'Grade III';
  gallbladder?: string;
  spleen?: string;
  portalVein?: string;
  ascites?: 'None' | 'Mild' | 'Moderate' | 'Marked';
  summary?: string;
  videoSummaries?: Record<string, string>;
}

export interface RadiologyAttachment {
  id: string;
  fileName: string;
  url: string;
  mimeType: string;
  fileSize?: number;
  uploadedAt: string;
}

export interface RadiologyOrderItem {
  id: string;
  studyName: string;
  requestedDate: string;
  notes?: string;
}

export interface RadiologyResultItem {
  id: string;
  orderId?: string;
  studyName: string;
  resultDate?: string;
  requestedDate?: string;
  requestedVisitNumber?: number;
  summary: string;
  attachments?: RadiologyAttachment[];
  isUnordered?: boolean;
}

export interface InternalMedNephrologyExam {
  vitals: InternalMedVitals;
  renalHistory: RenalRiskHistory;
  systemic: SystemicExamData;
  labs: NephrologyLabsData;
  ultrasound: UltrasoundReportData;
  radiologyOrders?: RadiologyOrderItem[];
  radiologyResults?: RadiologyResultItem[];
  dietAndAdvice?: string[];
}

export interface PreviousVisitSummary {
  id: string;
  appointmentId?: string;
  visitNumber: number;
  clinicDate: string;
  appointmentType: string;
  status?: string;
  complaint?: string;
  historyOfPresentIllness?: string;
  diagnosis?: string;
  treatmentNotes?: string;
  followUpDate?: string;
  vitals?: InternalMedVitals;
  labs?: NephrologyLabsData;
  systemic?: SystemicExamData;
  ultrasound?: UltrasoundReportData;
  radiologyOrders?: RadiologyOrderItem[];
  radiologyResults?: RadiologyResultItem[];
  investigations?: EntInvestigations;
  sonarMedia?: SonarMediaAttachment[];
  prescriptionItems?: PrescriptionMedicine[];
  activeEntryDate?: string;
  datedEntries?: DatedClinicalEntry[];
  additionalVisits?: AdditionalVisit[];
}

