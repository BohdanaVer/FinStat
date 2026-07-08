import api from './auth';

export interface PackageDto {
  id: string;
  code: string;
  name: string | null;
}

export const getPackages = () => api.get<PackageDto[]>('/packages');

export const createPackage = (code: string) =>
  api.post<PackageDto>('/packages', { code });

export const deletePackage = (id: string) =>
  api.delete(`/packages/${id}`);
