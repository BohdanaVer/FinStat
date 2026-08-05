import api from './auth';

export interface PreviewResponse {
  rows: string[][];
  suggestedHeaderRowIndex: number;
}

export interface ExactMatch {
  rawHeader: string;
  systemKey: string;
  shortName: string;
}

export interface FuzzyMatch {
  rawHeader: string;
  suggestedSystemKey: string;
  suggestedShortName: string;
  similarity: number;
}

export interface TriageResponse {
  exactMatches: ExactMatch[];
  fuzzyMatches: FuzzyMatch[];
  unmapped: string[];
}

export interface SaveMappingRequest {
  tableTypeId: number;
  headerRowIndex: number;
  mappings: Record<string, string>;
  /** rawНазваЛікаря → id лікаря у Кадрах. Порожньо для типів без лікаря. */
  doctorMappings?: Record<string, string>;
}

// ─── Мапінг лікарів ─────────────────────────────────────────────────────────

export interface DoctorExactMatch {
  rawName: string;
  doctorId: string;
  fullName: string;
}

export interface DoctorFuzzyMatch {
  rawName: string;
  suggestedDoctorId: string;
  suggestedFullName: string;
  similarity: number;
}

export interface DoctorTriageResponse {
  exactMatches: DoctorExactMatch[];
  fuzzyMatches: DoctorFuzzyMatch[];
  unmapped: string[];
}

export interface DoctorRef {
  id: string;
  fullName: string;
}

export interface DoctorDirectoryDept {
  id: string;
  name: string;
  doctors: DoctorRef[];
}

export interface DoctorDirectory {
  departments: DoctorDirectoryDept[];
  unassigned: DoctorRef[];
}

export interface DictionaryVariableDto {
  id: number;
  systemKey: string;
  shortName: string;
  dataType: string;
  tableType: string | null;
}

export interface MappingRuleDto {
  id: string;
  rawExcelHeader: string;
  systemKey: string;
  shortName: string;
}

export interface MedicalCaseDto {
  id: string;
  idEmz: string;
  reportYear: number | null;
  reportMonth: number | null;
  packageCode: string | null;
  serviceCode: string | null;
  treatmentDuration: number | null;
  interventionsCodes: string[] | null;
  mainDiagnosis: string | null;
  statInclusion: boolean | null;
  reportInclusion: boolean | null;
  doctorName: string | null;
  doctorId: string | null;
  /** ПІБ змапованого лікаря (або сирий doctorName). Показувати це, не id. */
  doctorDisplayName: string | null;
  startDate: string | null;
  endDate: string | null;
  reportPayableAmount: number | null;
  esoDate: string | null;
  adjustmentAmounts: number[];
  dynamicData: Record<string, unknown>;
}

export interface CaseAdjustmentDto {
  id: string;
  medicalCaseId: string | null;
  idEmz: string | null;
  reportYear: number | null;
  reportMonth: number | null;
  amount: number;
  packageCode: string | null;
  serviceCode: string | null;
  reason: string | null;
  dynamicData: Record<string, unknown>;
}

export interface TableTypeDto {
  id: number;
  name: string;
  code: string;
}

export const PERERAKHUNOK_CODE = 'PERERAKHUNOK';

export const REQUIRED_FIELDS_BY_TYPE: Record<string, string[]> = {
  ROZSHYFROVKA: [
    'id_emz', 'report_year', 'report_month', 'package_code', 'service_code',
    'treatment_duration', 'interventions_codes', 'main_diagnosis',
    'stat_inclusion', 'report_inclusion', 'doctor_name',
    'start_date', 'end_date', 'eso_date',
  ],
  ZVIT: [
    'id_emz', 'package_code', 'service_code', 'doctor_name', 'report_payable_amount',
  ],
  PERERAKHUNOK: ['id_emz_ref', 'report_year', 'report_month', 'amount', 'package_code', 'service_code', 'reason'],
};

export const getTableTypes = () =>
  api.get<TableTypeDto[]>('/import/table-types');

export const previewExcel = (file: File) => {
  const form = new FormData();
  form.append('file', file);
  return api.post<PreviewResponse>('/import/preview', form);
};

export const triageExcel = (file: File, tableTypeId: number, headerRowIndex: number) => {
  const form = new FormData();
  form.append('file', file);
  form.append('tableTypeId', String(tableTypeId));
  form.append('headerRowIndex', String(headerRowIndex));
  return api.post<TriageResponse>('/import/triage', form);
};

export const saveMapping = (file: File, request: SaveMappingRequest) => {
  const form = new FormData();
  form.append('file', file);
  form.append('request', new Blob([JSON.stringify(request)], { type: 'application/json' }));
  return api.post<void>('/import/mapping', form);
};

export const getDictionary = (tableType?: string) =>
  api.get<DictionaryVariableDto[]>('/import/dictionary', { params: tableType ? { tableType } : undefined });

export const createDictionaryVariable = (shortName: string, dataType: string, tableType?: string) =>
  api.post<DictionaryVariableDto>('/import/dictionary', { shortName, dataType, tableType });

export const getMappingRules = (tableTypeId: number) =>
  api.get<MappingRuleDto[]>('/import/mapping-rules', { params: { tableTypeId } });

export const deleteMappingRule = (id: string) =>
  api.delete(`/import/mapping-rules/${id}`);

// ─── Мапінг лікарів ─────────────────────────────────────────────────────────

export const doctorTriage = (file: File, headerRowIndex: number, columnMappings: Record<string, string>) => {
  const form = new FormData();
  form.append('file', file);
  form.append('request', new Blob([JSON.stringify({ headerRowIndex, columnMappings })], { type: 'application/json' }));
  return api.post<DoctorTriageResponse>('/import/doctor-triage', form);
};

export const getDoctorsDirectory = () =>
  api.get<DoctorDirectory>('/import/doctors-directory');

export const createMappedDoctor = (fullName: string, departmentId: string) =>
  api.post<DoctorRef>('/import/doctors', { fullName, departmentId });

export const getAdjustments = (yearFrom: number, monthFrom: number, yearTo: number, monthTo: number) =>
  api.get<CaseAdjustmentDto[]>('/import/adjustments', { params: { yearFrom, monthFrom, yearTo, monthTo } });

export interface ImportStatsDto {
  totalCount: number;
  noDateCount: number;
  firstMonth: string | null;
  lastMonth: string | null;
  missingMonths: string[];
}

export interface ZvitStatsDto {
  coveredCount: number;
  totalWithDateCount: number;
  firstCoveredMonth: string | null;
  lastCoveredMonth: string | null;
  uncoveredMonths: string[];
}

export interface UpdateMedicalCaseRequest {
  idEmz?: string;
  reportYear: number | null;
  reportMonth: number | null;
  packageCode: string | null;
  serviceCode: string | null;
  treatmentDuration: number | null;
  mainDiagnosis: string | null;
  doctorName: string | null;
  startDate: string | null;
  endDate: string | null;
  esoDate: string | null;
  statInclusion: boolean | null;
  reportInclusion: boolean | null;
  reportPayableAmount: number | null;
}

export const getCasesStats = () =>
  api.get<ImportStatsDto>('/import/cases/stats');

export const getAdjustmentsStats = () =>
  api.get<ImportStatsDto>('/import/adjustments/stats');

export const getZvitStats = () =>
  api.get<ZvitStatsDto>('/import/zvit-stats');

export const deleteCasesWithNoDate = () =>
  api.delete('/import/cases/no-date');

export const deleteCasesForMonth = (year: number, month: number) =>
  api.delete('/import/cases', { params: { year, month } });

export const deleteAdjustmentsForMonth = (year: number, month: number) =>
  api.delete('/import/adjustments', { params: { year, month } });

export const deleteCaseById = (id: string) =>
  api.delete(`/import/cases/${id}`);

export const updateCase = (id: string, data: UpdateMedicalCaseRequest) =>
  api.put<MedicalCaseDto>(`/import/cases/${id}`, data);

export const getMedicalCases = (params: {
  yearFrom?: number;
  monthFrom?: number;
  yearTo?: number;
  monthTo?: number;
  noDate?: boolean;
}) => api.get<MedicalCaseDto[]>('/import/cases', { params });
