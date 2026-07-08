package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface RemarkPackageConditionRepository extends JpaRepository<RemarkPackageCondition, UUID> {

    List<RemarkPackageCondition> findByRemarkId(UUID remarkId);

    Optional<RemarkPackageCondition> findByRemarkIdAndPackageCode(UUID remarkId, String packageCode);
}
