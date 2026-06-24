package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface MappingRuleRepository extends JpaRepository<MappingRule, UUID> {

    Optional<MappingRule> findByTableTypeSettings_TableTypeIdAndRawExcelHeader(Integer tableTypeId, String rawExcelHeader);

    List<MappingRule> findAllByTableTypeSettings_TableTypeId(Integer tableTypeId);

    @Modifying
    @Query("DELETE FROM MappingRule m WHERE m.id = :id")
    void deleteById(@Param("id") UUID id);
}
