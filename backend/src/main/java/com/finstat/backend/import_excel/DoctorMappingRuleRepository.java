package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface DoctorMappingRuleRepository extends JpaRepository<DoctorMappingRule, UUID> {

    Optional<DoctorMappingRule> findByRawName(String rawName);

    List<DoctorMappingRule> findByRawNameIn(List<String> rawNames);
}
