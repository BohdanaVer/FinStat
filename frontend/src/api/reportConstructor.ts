import api from './auth';

export interface TemplateDto {
  id: string;
  name: string;
  isMain: boolean;
  rowFilterExpr: string | null;
  rowFilterAst: Record<string, unknown> | null;
}

export interface FormulaPeriodDto {
  id: string;
  packageCode: string;
  validFrom: string;
  validTo: string | null;
  formulaExpression: string;
  formulaAst: Record<string, unknown>;
}

export interface ColumnDto {
  id: string;
  columnOrder: number;
  displayName: string;
  columnType: 'RAW_DECODING' | 'RAW_REPORT' | 'CALCULATED';
  sourceKey: string | null;
  // true = intermediate helper column: computed and referable, but not shown in the report output
  hidden: boolean;
  formulaPeriods: FormulaPeriodDto[];
}

export interface RemarkConditionDto {
  id: string;
  packageCode: string;
  neverAppears: boolean;
  conditionExpression: string | null;
  conditionAst: Record<string, unknown> | null;
}

export interface RemarkDto {
  id: string;
  name: string;
  displayOrder: number;
  conditions: RemarkConditionDto[];
}

export interface CalculatedRowDto {
  id: string;
  medicalCaseId: string;
  idEmz: string;
  doctorName: string;
  packageCode: string;
  columnValues: Record<string, unknown>;
  remarksFlags: Record<string, boolean>;
  remarksList: string[];
  // false = row filter excluded this case (RAW columns shown, CALCULATED/remarks blank)
  included: boolean;
}

export interface CreateTemplateRequest { name: string; }
export interface UpdateTemplateRequest {
  name?: string;
  isMain?: boolean;
  // The row filter SpEL is derived server-side from the AST. null AST = untouched,
  // { type: 'EMPTY' } = clear, otherwise the tree is compiled.
  rowFilterAst?: Record<string, unknown>;
}
export interface CreateColumnRequest {
  displayName: string;
  columnType: 'RAW_DECODING' | 'RAW_REPORT' | 'CALCULATED';
  sourceKey?: string;
  hidden?: boolean;
}
export interface UpdateColumnRequest { displayName?: string; sourceKey?: string; hidden?: boolean; }
export interface SaveFormulaRequest {
  packageCode: string;
  validFrom: string;
  validTo?: string;
  // The SpEL is derived server-side from the AST (the block editor is the source of truth).
  formulaAst: Record<string, unknown>;
}
export interface ReorderColumnsRequest {
  items: { columnId: string; newOrder: number }[];
}
export interface CreateRemarkRequest { name: string; }
export interface SaveRemarkConditionRequest {
  neverAppears: boolean;
  // The SpEL condition is derived server-side from the AST.
  conditionAst?: Record<string, unknown>;
}

export const reportConstructorApi = {
  getAll: () =>
    api.get<TemplateDto[]>('/report-templates').then(r => r.data),

  create: (req: CreateTemplateRequest) =>
    api.post<TemplateDto>('/report-templates', req).then(r => r.data),

  update: (id: string, req: UpdateTemplateRequest) =>
    api.put<TemplateDto>(`/report-templates/${id}`, req).then(r => r.data),

  delete: (id: string) =>
    api.delete(`/report-templates/${id}`),

  getColumns: (id: string) =>
    api.get<ColumnDto[]>(`/report-templates/${id}/columns`).then(r => r.data),

  addColumn: (id: string, req: CreateColumnRequest) =>
    api.post<ColumnDto>(`/report-templates/${id}/columns`, req).then(r => r.data),

  updateColumn: (id: string, cid: string, req: UpdateColumnRequest) =>
    api.put<ColumnDto>(`/report-templates/${id}/columns/${cid}`, req).then(r => r.data),

  deleteColumn: (id: string, cid: string) =>
    api.delete(`/report-templates/${id}/columns/${cid}`),

  reorderColumns: (id: string, req: ReorderColumnsRequest) =>
    api.put(`/report-templates/${id}/columns/reorder`, req),

  saveFormula: (id: string, cid: string, req: SaveFormulaRequest) =>
    api.post(`/report-templates/${id}/columns/${cid}/formula`, req),

  deleteFormulaPeriod: (id: string, cid: string, pid: string) =>
    api.delete(`/report-templates/${id}/columns/${cid}/formula/${pid}`),

  getRemarks: (id: string) =>
    api.get<RemarkDto[]>(`/report-templates/${id}/remarks`).then(r => r.data),

  addRemark: (id: string, req: CreateRemarkRequest) =>
    api.post<RemarkDto>(`/report-templates/${id}/remarks`, req).then(r => r.data),

  updateRemark: (id: string, rid: string, req: CreateRemarkRequest) =>
    api.put<RemarkDto>(`/report-templates/${id}/remarks/${rid}`, req).then(r => r.data),

  deleteRemark: (id: string, rid: string) =>
    api.delete(`/report-templates/${id}/remarks/${rid}`),

  saveRemarkCondition: (id: string, rid: string, pkg: string, req: SaveRemarkConditionRequest) =>
    api.put(`/report-templates/${id}/remarks/${rid}/package/${pkg}`, req),

  calculate: (id: string, year: number, month: number) =>
    api.post(`/report-templates/${id}/calculate`, { year, month }),

  calculateRange: (id: string, yearFrom: number, monthFrom: number, yearTo: number, monthTo: number) =>
    api.post(`/report-templates/${id}/calculate-range`, { yearFrom, monthFrom, yearTo, monthTo }),

  getResults: (id: string, yearFrom: number, monthFrom: number, yearTo: number, monthTo: number) =>
    api.get<CalculatedRowDto[]>(`/report-templates/${id}/results`, {
      params: { yearFrom, monthFrom, yearTo, monthTo }
    }).then(r => r.data),
};
