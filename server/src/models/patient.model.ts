import mongoose, { Schema, Document } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { transformOptions } from './base';

export interface IPatient extends Document {
  id: string;
  fileNumber?: string;
  fullName: string;
  searchName: string;
  phone: string;
  gender: 'MALE' | 'FEMALE';
  maritalStatus?: 'SINGLE' | 'MARRIED' | 'WIDOWED' | 'DIVORCED';
  age?: number;
  ageMonths?: number;
  dateOfBirth?: Date;
  address?: string;
  occupation?: string;
  allergies: string[];
  chronicConditions: string[];
  generalNotes?: string;
  masterExamination?: Record<string, any>;
  createdById: string;
  isArchived?: boolean;
  archivedAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PatientSchema = new Schema(
  {
    _id: { type: String, default: uuidv4 },
    fileNumber: { type: String, index: true },
    fullName: { type: String, required: true },
    searchName: { type: String, required: true, index: true },
    phone: { type: String, required: true, index: true },
    gender: { type: String, enum: ['MALE', 'FEMALE'], required: true },
    maritalStatus: {
      type: String,
      enum: ['SINGLE', 'MARRIED', 'WIDOWED', 'DIVORCED'],
      default: 'MARRIED',
    },
    age: { type: Number },
    ageMonths: { type: Number },
    dateOfBirth: { type: Date },
    address: { type: String },
    occupation: { type: String },
    allergies: { type: [String], default: [] },
    chronicConditions: { type: [String], default: [] },
    generalNotes: { type: String },
    masterExamination: { type: Schema.Types.Mixed, default: {} },
    createdById: { type: String, required: true },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true, toJSON: transformOptions, toObject: transformOptions },
);

// الفهارس المركبة لضمان أقصى سرعة بحث وتصفح عند تراكم آلاف المرضى لسنوات
PatientSchema.index({ searchName: 1, isArchived: 1 });
PatientSchema.index({ phone: 1, isArchived: 1 });
PatientSchema.index({ isArchived: 1, createdAt: -1 });

export const Patient = mongoose.models.Patient || mongoose.model<IPatient>('Patient', PatientSchema);
