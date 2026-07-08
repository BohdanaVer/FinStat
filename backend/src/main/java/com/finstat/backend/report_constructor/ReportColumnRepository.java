package com.finstat.backend.report_constructor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

interface ReportColumnRepository extends JpaRepository<ReportColumn, UUID> {

    List<ReportColumn> findByTemplateIdOrderByColumnOrder(UUID templateId);

    @Query("SELECT COALESCE(MAX(c.columnOrder), -1) FROM ReportColumn c WHERE c.templateId = :templateId")
    int findMaxColumnOrder(@Param("templateId") UUID templateId);
}
