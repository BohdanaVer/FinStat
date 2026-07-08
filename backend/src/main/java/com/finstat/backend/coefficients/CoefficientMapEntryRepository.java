package com.finstat.backend.coefficients;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface CoefficientMapEntryRepository extends JpaRepository<CoefficientMapEntry, UUID> {

    List<CoefficientMapEntry> findByEntryGroupId(UUID entryGroupId);

    Optional<CoefficientMapEntry> findByEntryGroupIdAndMapKey(UUID entryGroupId, String mapKey);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("DELETE FROM CoefficientMapEntry e WHERE e.entryGroupId = :entryGroupId")
    void deleteByEntryGroupId(@org.springframework.data.repository.query.Param("entryGroupId") UUID entryGroupId);
}
