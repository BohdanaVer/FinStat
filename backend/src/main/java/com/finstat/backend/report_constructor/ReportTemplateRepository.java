package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

interface ReportTemplateRepository extends JpaRepository<ReportTemplate, UUID> {

    Optional<ReportTemplate> findByIsMainTrue();

    @Modifying
    @Query("UPDATE ReportTemplate t SET t.isMain = false")
    void clearAllMain();
}
