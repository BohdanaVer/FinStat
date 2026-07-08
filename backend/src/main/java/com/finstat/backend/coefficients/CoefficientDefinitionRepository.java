package com.finstat.backend.coefficients;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CoefficientDefinitionRepository extends JpaRepository<CoefficientDefinition, UUID> {

    List<CoefficientDefinition> findByPackageCode(String packageCode);

    List<CoefficientDefinition> findByEntryGroupId(UUID entryGroupId);

    boolean existsByEntryGroupIdAndIdNot(UUID entryGroupId, UUID id);

    Optional<CoefficientDefinition> findByPackageCodeAndInternalKey(String packageCode, String internalKey);
}
