import api from './auth';

export interface AggregateReportDto {
  id: string;
  name: string;
  sourceTemplateId: string;
  sourceTemplateName: string | null;
}

export interface CreateAggregateReportRequest { name: string; sourceTemplateId: string; }
export interface UpdateAggregateReportRequest { name?: string; }

export interface GroupKeyDto { keyOrder: number; fieldKey: string; }
/** Whole-list replace: order in the array is the grouping hierarchy, outer→inner. */
export interface SaveGroupKeysRequest { fieldKeys: string[]; }

export type AggregateColumnKind = 'FIELD' | 'ATTRIBUTE' | 'AGGREGATE' | 'DERIVED' | 'CONST';
export type AggFunc = 'SUM' | 'MIN' | 'MAX' | 'COUNT' | 'AVG';

export interface AggregateColumnDto {
  id: string;
  columnOrder: number;
  displayName: string;
  kind: AggregateColumnKind;
  fieldKey: string | null;
  attrAst: Record<string, unknown> | null;
  aggFunc: AggFunc | null;
  sourceColumnId: string | null;
  derivedAst: Record<string, unknown> | null;
  constValue: string | null;
}

export interface SaveAggregateColumnRequest {
  displayName: string;
  kind: AggregateColumnKind;
  fieldKey?: string;
  attrAst?: Record<string, unknown>;
  aggFunc?: AggFunc;
  sourceColumnId?: string;
  derivedAst?: Record<string, unknown>;
  constValue?: string;
}

export interface ReorderAggregateColumnsRequest {
  items: { columnId: string; newOrder: number }[];
}

export type AggregateDisplayRowType = 'GROUP' | 'DATA' | 'SUBTOTAL' | 'GRAND_TOTAL';

/** Рядок ієрархічного (з відступами) відображення зведеного звіту. */
export interface AggregateDisplayRowDto {
  type: AggregateDisplayRowType;
  depth: number;
  label: string;
  columnValues: Record<string, unknown>;
}

export const aggregateReportApi = {
  getAll: () => api.get<AggregateReportDto[]>('/aggregate-reports').then(r => r.data),

  create: (req: CreateAggregateReportRequest) =>
    api.post<AggregateReportDto>('/aggregate-reports', req).then(r => r.data),

  update: (id: string, req: UpdateAggregateReportRequest) =>
    api.put<AggregateReportDto>(`/aggregate-reports/${id}`, req).then(r => r.data),

  delete: (id: string) => api.delete(`/aggregate-reports/${id}`),

  getGroupKeys: (id: string) =>
    api.get<GroupKeyDto[]>(`/aggregate-reports/${id}/group-keys`).then(r => r.data),

  saveGroupKeys: (id: string, req: SaveGroupKeysRequest) =>
    api.put<GroupKeyDto[]>(`/aggregate-reports/${id}/group-keys`, req).then(r => r.data),

  getColumns: (id: string) =>
    api.get<AggregateColumnDto[]>(`/aggregate-reports/${id}/columns`).then(r => r.data),

  addColumn: (id: string, req: SaveAggregateColumnRequest) =>
    api.post<AggregateColumnDto>(`/aggregate-reports/${id}/columns`, req).then(r => r.data),

  updateColumn: (id: string, cid: string, req: SaveAggregateColumnRequest) =>
    api.put<AggregateColumnDto>(`/aggregate-reports/${id}/columns/${cid}`, req).then(r => r.data),

  deleteColumn: (id: string, cid: string) =>
    api.delete(`/aggregate-reports/${id}/columns/${cid}`),

  reorderColumns: (id: string, req: ReorderAggregateColumnsRequest) =>
    api.put(`/aggregate-reports/${id}/columns/reorder`, req),

  calculate: (id: string, year: number, month: number) =>
    api.post(`/aggregate-reports/${id}/calculate`, { year, month }),

  calculateRange: (id: string, yearFrom: number, monthFrom: number, yearTo: number, monthTo: number) =>
    api.post(`/aggregate-reports/${id}/calculate-range`, { yearFrom, monthFrom, yearTo, monthTo }),

  getResults: (id: string, yearFrom: number, monthFrom: number, yearTo: number, monthTo: number) =>
    api.get<AggregateDisplayRowDto[]>(`/aggregate-reports/${id}/results`, {
      params: { yearFrom, monthFrom, yearTo, monthTo }
    }).then(r => r.data),
};
