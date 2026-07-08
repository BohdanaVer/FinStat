package com.finstat.backend.packages;

import java.util.List;
import java.util.UUID;

public interface PackageService {
    List<PackageDto> getAll();
    PackageDto create(CreatePackageRequest req);
    void delete(UUID id);
}
