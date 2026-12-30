import mongoose, { Schema, Document } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { transformOptions } from './base';

export interface IAttachmentMeta {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  url: string;
  uploadedAt: Date;
}

export type AppointmentType =
  | 'EXAMINATION'
  | 'FOLLOW_UP'
  | 'POST_OPERATIVE'
  | 'OPERATION_FOLLOWUP'
  | 'ENDOSCOPY'
  | 'SURGERY'
  | 'LAB_TESTS_IMAGING'
  | 'TEST_RESULTS_REVIEW'
  | 'CONSULTATION';

export interface IAppointment extends Document {
  id: string;
  patientId: string;
  doctorId: string;
  clinicDate: string;
  source: 'SCHEDULED' | 'WALK_IN';
  scheduledAt?: Date;
  type: AppointmentType;
  status: 'BOOKED' | 'WAITING' | 'IN_PROGRESS' | 'PENDING_CHECKOUT' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  queueNumber: number;
  queueOrder: number;
  postponedCount: number;
  arrivedAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  startTime?: string;
  endTime?: string;
  originalFee?: number;
  discount?: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID' | 'EXEMPT';
  isExempt: boolean;
  exemptionReason?: string;
  bpSystolic?: string;
  bpDiastolic?: string;
  rbs?: string;
  notes?: string;
  attachments?: IAttachmentMeta[];
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

const AppointmentSchema = new Schema(
  {
    _id: { type: String, default: uuidv4 },
    patientId: { type: String, required: true, ref: 'Patient', index: true },
    doctorId: { type: String, required: true, ref: 'User', index: true },
    clinicDate: { type: String, required: true, index: true },
    source: { type: String, enum: ['SCHEDULED', 'WALK_IN'], required: true },
    scheduledAt: { type: Date },
    startTime: { type: String },
    endTime: { type: String },
    type: {
      type: String,
      enum: [
        'EXAMINATION',
        'FOLLOW_UP',
        'POST_OPERATIVE',
        'OPERATION_FOLLOWUP',
        'ENDOSCOPY',
        'SURGERY',
        'LAB_TESTS_IMAGING',
        'TEST_RESULTS_REVIEW',
        'CONSULTATION',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['BOOKED', 'WAITING', 'IN_PROGRESS', 'PENDING_CHECKOUT', 'COMPLETED', 'CANCELLED', 'NO_SHOW'],
      default: 'BOOKED',
      index: true,
    },
    queueNumber: { type: Number, required: true },
    queueOrder: { type: Number, required: true },
    postponedCount: { type: Number, default: 0 },
    arrivedAt: { type: Date },
    startedAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    originalFee: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    remainingAmount: { type: Number, default: 0 },
    paymentStatus: {
      type: String,
      enum: ['PAID', 'PARTIAL', 'UNPAID', 'EXEMPT'],
      default: 'UNPAID',
      index: true,
    },
    isExempt: { type: Boolean, default: false },
    exemptionReason: { type: String },
    bpSystolic: { type: String },
    bpDiastolic: { type: String },
    rbs: { type: String },
    notes: { type: String },
    attachments: [
      {
        id: { type: String, default: uuidv4 },
        fileName: { type: String, default: 'attachment.jpg' },
        fileSize: { type: Number, default: 0 },
        mimeType: { type: String, default: 'image/jpeg' },
        url: { type: String, required: true },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    createdById: { type: String, required: true, ref: 'User' },
  },
  { timestamps: true, toJSON: transformOptions, toObject: transformOptions },
);

// فهارس مركبة لتسريع استعلامات صالة الانتظار والتقارير اليومية وسجل مواعيد المريض على مدى عقود
AppointmentSchema.index({ clinicDate: 1, doctorId: 1, status: 1 });
AppointmentSchema.index({ clinicDate: 1, queueOrder: 1 });
AppointmentSchema.index({ status: 1, clinicDate: 1 });
AppointmentSchema.index({ patientId: 1, createdAt: -1 });
AppointmentSchema.index({ patientId: 1, status: 1, clinicDate: -1 });
AppointmentSchema.index({ clinicDate: 1, paymentStatus: 1 });

export const Appointment =
  mongoose.models.Appointment || mongoose.model<IAppointment>('Appointment', AppointmentSchema);
