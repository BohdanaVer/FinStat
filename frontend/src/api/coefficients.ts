import api from './auth';

export interface CoefficientDefinitionDto {
  id: string;
  packageCode: string;
  internalKey: string;
  displayName: string;
  coeffType: 'SCALAR' | 'MAP' | 'LIST';
  mapKeyLabel: string | null;
  mapValueLabels: string[] | null;
  isDeleted: boolean;
  deletedFrom: string | null;
  entryGroupId: string;
  sharedWithPackages: string[];
}

export interface ScalarPeriodDto {
  id: string;
  validFrom: string;
  validTo: string | null;
  value: number;
}

export interface MapPeriodDto {
  id: string;
  validFrom: string;
  validTo: string | null;
  values: Record<string, number>;
}

export interface MapEntryDto {
  id: string;
  mapKey: string;
  isDeleted: boolean;
  deletedFrom: string | null;
  periods: MapPeriodDto[];
}

export interface MapPasteChangedEntry {
  key: string;
  oldValues: Record<string, number>;
  newValues: Record<string, number>;
}

export interface MapPasteDiffResponse {
  newCount: number;
  changedCount: number;
  deactivatedCount: number;
  newKeys: string[];
  changedEntries: MapPasteChangedEntry[];
}

export interface CreateCoefficientRequest {
  packageCode: string;
  displayName: string;
  coeffType: 'SCALAR' | 'MAP' | 'LIST';
  mapKeyLabel?: string;
  mapValueLabels?: string[];
  initialValue?: number;
}

export interface UpdateCoefficientMetaRequest {
  displayName: string;
  mapKeyLabel?: string;
  mapValueLabels?: string[];
}

export interface PeriodChangeRequest {
  validFrom: string;
  validTo?: string;
  value: number;
}

export interface EditPeriodBoundaryRequest {
  newValidFrom: string;
}

export interface EditPeriodValueRequest {
  newValue: number;
}

export interface MapPasteRequest {
  tsvData: string;
  appliedFrom: string;
  deactivateMissing: boolean;
}

export interface MapPasteApplyRequest {
  tsvData: string;
  appliedFrom: string;
  deactivateMissing: boolean;
}

export interface EditMapPeriodValuesRequest {
  values: Record<string, number>;
}

export const coefficientsApi = {
  getByPackage: (packageCode: string) =>
    api.get<CoefficientDefinitionDto[]>('/coefficients', { params: { packageCode } }).then(r => r.data),

  create: (req: CreateCoefficientRequest) =>
    api.post<CoefficientDefinitionDto>('/coefficients', req).then(r => r.data),

  updateMeta: (id: string, req: UpdateCoefficientMetaRequest) =>
    api.put<CoefficientDefinitionDto>(`/coefficients/${id}`, req).then(r => r.data),

  deactivate: (id: string, deletedFrom: string) =>
    api.post(`/coefficients/${id}/deactivate`, { deletedFrom }),

  activate: (id: string) =>
    api.post(`/coefficients/${id}/activate`),

  hardDelete: (id: string) =>
    api.delete(`/coefficients/${id}`),

  getScalarPeriods: (id: string) =>
    api.get<ScalarPeriodDto[]>(`/coefficients/${id}/periods`).then(r => r.data),

  changeScalarValue: (id: string, req: PeriodChangeRequest) =>
    api.post(`/coefficients/${id}/periods`, req),

  editPeriodBoundary: (id: string, periodId: string, req: EditPeriodBoundaryRequest) =>
    api.put(`/coefficients/${id}/periods/${periodId}/boundary`, req),

  editPeriodValue: (id: string, periodId: string, req: EditPeriodValueRequest) =>
    api.put(`/coefficients/${id}/periods/${periodId}/value`, req),

  getMapEntries: (id: string) =>
    api.get<MapEntryDto[]>(`/coefficients/${id}/map`).then(r => r.data),

  previewPaste: (id: string, req: MapPasteRequest) =>
    api.post<MapPasteDiffResponse>(`/coefficients/${id}/map/paste/preview`, req).then(r => r.data),

  applyPaste: (id: string, req: MapPasteApplyRequest) =>
    api.post(`/coefficients/${id}/map/paste/apply`, req),

  deleteMapEntry: (coeffId: string, entryId: string) =>
    api.delete(`/coefficients/${coeffId}/map/${entryId}`),

  deleteMapPeriod: (coeffId: string, entryId: string, periodId: string) =>
    api.delete(`/coefficients/${coeffId}/map/${entryId}/periods/${periodId}`),

  editMapPeriodBoundary: (coeffId: string, entryId: string, periodId: string, req: EditPeriodBoundaryRequest) =>
    api.put(`/coefficients/${coeffId}/map/${entryId}/periods/${periodId}/boundary`, req),

  editMapPeriodValues: (coeffId: string, entryId: string, periodId: string, req: EditMapPeriodValuesRequest) =>
    api.put(`/coefficients/${coeffId}/map/${entryId}/periods/${periodId}/values`, req),

  shareToPackage: (id: string, targetPackageCode: string) =>
    api.post<CoefficientDefinitionDto>(`/coefficients/${id}/share`, { targetPackageCode }).then(r => r.data),
};
