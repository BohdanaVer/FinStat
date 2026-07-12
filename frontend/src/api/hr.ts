import api from './auth';

// ─── DTOs ─────────────────────────────────────────────────────────────────────

export interface DepartmentDto {
  id: string;
  name: string;
  displayOrder: number;
}

export interface DoctorProfessionBriefDto {
  professionName: string;
  rate: number;
}

export interface DoctorDto {
  id: string;
  fullName: string;
  notes: string | null;
  orderInDept: number;
  /** Резолвнуті на обраний місяць. */
  professions: DoctorProfessionBriefDto[];
  isHead: boolean;
}

export interface DepartmentBoardDto {
  id: string;
  name: string;
  displayOrder: number;
  doctors: DoctorDto[];
}

export interface DoctorsBoardDto {
  departments: DepartmentBoardDto[];
  unassigned: DoctorDto[];
}

export interface OrderItem {
  id: string;
  newOrder: number;
}

export interface ReorderRequest {
  items: OrderItem[];
}

export interface CreateDoctorRequest {
  fullName: string;
  notes: string | null;
  departmentId: string;
  fromMonth: string;
}

export interface UpdateDoctorRequest {
  fullName: string;
  notes: string | null;
}

export interface TransferDoctorRequest {
  departmentId: string;
  fromMonth: string;
}

/** doctorId === null — зняти завідувача з fromMonth. */
export interface SetHeadRequest {
  doctorId: string | null;
  fromMonth: string;
}

export interface ProfessionDto {
  id: string;
  name: string;
}

export interface CreateProfessionRequest {
  name: string;
  dailyNorm: number;
  treatmentDuration: number;
  multiplyByDays: boolean;
}

export interface NormPeriodDto {
  id: string;
  validFrom: string;
  validTo: string | null;
  dailyNorm: number;
  treatmentDuration: number;
  multiplyByDays: boolean;
}

export interface NormChangeRequest {
  validFrom: string;
  validTo: string | null;
  dailyNorm: number;
  treatmentDuration: number;
  multiplyByDays: boolean;
}

export interface DoctorProfessionPeriodDto {
  id: string;
  professionId: string;
  professionName: string;
  validFrom: string;
  validTo: string | null;
  rate: number;
}

export interface AssignProfessionRequest {
  professionId: string;
  rate: number;
  validFrom: string;
  validTo: string | null;
}

/** Дозволені ставки (як у Excel). */
export const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5] as const;

/** Норми діють "від початку часів" — показуємо це людською мовою. */
export const BEGINNING = '0000-01';

// ─── Пропуски ─────────────────────────────────────────────────────────────────

export type AbsenceType = 'VACATION' | 'SICK' | 'BUSINESS_TRIP';

export const ABSENCE_TYPE_LABELS: Record<AbsenceType, string> = {
  VACATION: 'Відпустка',
  SICK: 'Лікарняний',
  BUSINESS_TRIP: 'Відрядження',
};

export interface AbsenceDto {
  id: string;
  type: AbsenceType;
  startDate: string;
  endDate: string;
  workingDays: number;
}

export interface SaveAbsenceRequest {
  type: AbsenceType;
  startDate: string;
  endDate: string;
}

// ─── План ─────────────────────────────────────────────────────────────────────

export interface PlanProfessionDto {
  professionName: string;
  rate: number;
  planPerRate: number;
  planContribution: number;
}

export interface PlanRowDto {
  doctorId: string;
  fullName: string;
  isHead: boolean;
  professions: PlanProfessionDto[];
  basePlan: number;
  headAdjustedPlan: number;
  workingDays: number;
  absenceDays: number;
  vacationDays: number;
  sickDays: number;
  businessTripDays: number;
  finalPlan: number;
}

export interface PlanDepartmentDto {
  id: string;
  name: string;
  rows: PlanRowDto[];
  totalPlan: number;
}

export interface PlanReportDto {
  month: string;
  workingDays: number;
  departments: PlanDepartmentDto[];
  grandTotal: number;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const hrApi = {
  // Відділення
  getDepartments: (): Promise<DepartmentDto[]> =>
    api.get<DepartmentDto[]>('/hr/departments').then((r) => r.data),

  createDepartment: (name: string): Promise<DepartmentDto> =>
    api.post<DepartmentDto>('/hr/departments', { name }).then((r) => r.data),

  renameDepartment: (id: string, name: string): Promise<void> =>
    api.put(`/hr/departments/${id}`, { name }).then(() => undefined),

  deleteDepartment: (id: string): Promise<void> =>
    api.delete(`/hr/departments/${id}`).then(() => undefined),

  reorderDepartments: (req: ReorderRequest): Promise<void> =>
    api.put('/hr/departments/reorder', req).then(() => undefined),

  // Лікарі
  getBoard: (month: string): Promise<DoctorsBoardDto> =>
    api.get<DoctorsBoardDto>('/hr/doctors', { params: { month } }).then((r) => r.data),

  createDoctor: (req: CreateDoctorRequest): Promise<DoctorDto> =>
    api.post<DoctorDto>('/hr/doctors', req).then((r) => r.data),

  updateDoctor: (id: string, req: UpdateDoctorRequest): Promise<void> =>
    api.put(`/hr/doctors/${id}`, req).then(() => undefined),

  deleteDoctor: (id: string): Promise<void> =>
    api.delete(`/hr/doctors/${id}`).then(() => undefined),

  reorderDoctors: (req: ReorderRequest): Promise<void> =>
    api.put('/hr/doctors/reorder', req).then(() => undefined),

  transferDoctor: (id: string, req: TransferDoctorRequest): Promise<void> =>
    api.post(`/hr/doctors/${id}/transfer`, req).then(() => undefined),

  setDepartmentHead: (departmentId: string, req: SetHeadRequest): Promise<void> =>
    api.put(`/hr/departments/${departmentId}/head`, req).then(() => undefined),

  // Професії лікаря (періоди)
  getDoctorProfessions: (doctorId: string): Promise<DoctorProfessionPeriodDto[]> =>
    api.get<DoctorProfessionPeriodDto[]>(`/hr/doctors/${doctorId}/professions`).then((r) => r.data),

  assignProfession: (doctorId: string, req: AssignProfessionRequest): Promise<void> =>
    api.post(`/hr/doctors/${doctorId}/professions`, req).then(() => undefined),

  updateProfessionPeriodDates: (periodId: string, validFrom: string, validTo: string | null): Promise<void> =>
    api.put(`/hr/doctor-professions/${periodId}/dates`, { validFrom, validTo }).then(() => undefined),

  editProfessionPeriodRate: (periodId: string, newRate: number): Promise<void> =>
    api.put(`/hr/doctor-professions/${periodId}/rate`, { newRate }).then(() => undefined),

  deleteProfessionPeriod: (periodId: string): Promise<void> =>
    api.delete(`/hr/doctor-professions/${periodId}`).then(() => undefined),

  // Довідник професій
  getProfessions: (): Promise<ProfessionDto[]> =>
    api.get<ProfessionDto[]>('/hr/professions').then((r) => r.data),

  createProfession: (req: CreateProfessionRequest): Promise<ProfessionDto> =>
    api.post<ProfessionDto>('/hr/professions', req).then((r) => r.data),

  renameProfession: (id: string, name: string): Promise<void> =>
    api.put(`/hr/professions/${id}`, { name }).then(() => undefined),

  deleteProfession: (id: string): Promise<void> =>
    api.delete(`/hr/professions/${id}`).then(() => undefined),

  // Норми професії (періоди)
  getNormPeriods: (professionId: string): Promise<NormPeriodDto[]> =>
    api.get<NormPeriodDto[]>(`/hr/professions/${professionId}/norms`).then((r) => r.data),

  changeNorm: (professionId: string, req: NormChangeRequest): Promise<void> =>
    api.post(`/hr/professions/${professionId}/norms`, req).then(() => undefined),

  editNormBoundary: (periodId: string, newValidFrom: string): Promise<void> =>
    api.put(`/hr/profession-norms/${periodId}/boundary`, { newValidFrom }).then(() => undefined),

  deleteNormPeriod: (periodId: string): Promise<void> =>
    api.delete(`/hr/profession-norms/${periodId}`).then(() => undefined),

  // Пропуски
  getAbsences: (doctorId: string): Promise<AbsenceDto[]> =>
    api.get<AbsenceDto[]>(`/hr/doctors/${doctorId}/absences`).then((r) => r.data),

  addAbsence: (doctorId: string, req: SaveAbsenceRequest): Promise<AbsenceDto> =>
    api.post<AbsenceDto>(`/hr/doctors/${doctorId}/absences`, req).then((r) => r.data),

  updateAbsence: (absenceId: string, req: SaveAbsenceRequest): Promise<void> =>
    api.put(`/hr/absences/${absenceId}`, req).then(() => undefined),

  deleteAbsence: (absenceId: string): Promise<void> =>
    api.delete(`/hr/absences/${absenceId}`).then(() => undefined),

  // План
  calculatePlan: (month: string): Promise<PlanReportDto> =>
    api.get<PlanReportDto>('/hr/plan', { params: { month } }).then((r) => r.data),
};
